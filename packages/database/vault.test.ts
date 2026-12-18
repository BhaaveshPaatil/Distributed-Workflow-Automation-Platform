import { test, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import {
  claim,
  tick,
  disable,
  dispatchTelegram,
  history,
  guardTelegram,
  complete,
  enqueue,
  progress,
  authenticate,
  logout,
  pool,
  session,
} from './index.ts';
import { withCredential } from './vault.ts';
import { workspaceCommand } from '../../apps/api/workspace.ts';
import { schema, type CredentialInfo } from '@workflow/contracts';
import { drainStep } from '../../apps/worker/cloud.ts';
import { cloudScopes, type Delivery } from './index.ts';

test.runIf(process.env.RELAY_DB_TEST === '1')(
  'credential API isolates workspaces, encrypts, rejects concurrent edits and revokes',
  async () => {
    loadEnvFile('apps/web/.env.local');
    const login = async () =>
      (await authenticate('register', randomUUID() + '@example.invalid', randomUUID(), ''))!;
    const a = await login(),
      b = await login();
    const owner = (await session(a))!.workspace,
      other = (await session(b))!.workspace;
    const call = (body: unknown, token = a, scope = owner) => workspaceCommand(body, token, scope);
    const secret = randomUUID();
    const create = { action: 'createCredential', label: 'Demo', provider: 'telegram', secret };
    try {
      expect((await call(create, '', 'local-preview')).status).toBe(403);
      expect((await call(create, b)).status).toBe(409);
      expect((await call({ ...create, label: secret })).status).toBe(400);
      expect((await call(create)).status).toBe(200);
      expect((await call(create)).status).toBe(409);
      const list = (await (await call({ action: 'credentials' })).json()) as CredentialInfo[];
      expect(list).toHaveLength(1);
      expect(JSON.stringify(list).includes(secret)).toBe(false);
      expect(Object.keys(list[0]!).sort()).toEqual([
        'id',
        'label',
        'provider',
        'revision',
        'revoked',
        'updated',
        'usage',
      ]);
      const { id, revision } = list[0]!;
      const graph = {
        version: 1 as const,
        nodes: [
          {
            id: 'a',
            position: { x: 0, y: 0 },
            data: { step: 'Manual' as const, label: 'Start', trigger: true },
          },
          {
            id: 'b',
            position: { x: 240, y: 0 },
            data: {
              step: 'Telegram' as const,
              label: 'Telegram',
              trigger: false,
              telegram: {
                mode: 'simulation' as const,
                source: 'auto' as const,
                chat: 'Demo chat' as const,
                credentialId: id,
              },
            },
          },
        ],
        edges: [{ id: '1', source: 'a', target: 'b', sourceHandle: null }],
      };
      const draft = {
        id: 'demo',
        name: 'Mock',
        revision: 0,
        graph,
        steps: ['Manual', 'Telegram'],
        time: 1,
        star: false,
        color: 1,
      };
      expect((await call({ action: 'save', draft }, b, other)).status).toBe(400);
      expect((await call({ action: 'save', draft })).status).toBe(200);
      const usage = async () =>
        ((await (await call({ action: 'credentials' })).json()) as CredentialInfo[])[0]!.usage;
      expect(await usage()).toContain('Mock (draft)');
      expect(
        (await call({ ...create, action: 'replaceCredential', id, revision, provider: 'general' }))
          .status,
      ).toBe(409);
      await expect(
        withCredential(pool(), owner, id, 'general', async () => true),
      ).rejects.toThrow();
      async function simulate(mode?: 'race' | 'lost' | 'review', requestId = randomUUID()) {
        await enqueue(
          owner,
          'demo',
          requestId,
          schema.parse(graph),
          '{"message":"hello"}',
          mode === 'review' ? 'telegramLost' : 'normal',
        );
        for (let i = 0; i < 2; i++) {
          const job = await claim(owner);
          expect(job).toBeTruthy();
          if (i === 1 && mode && mode !== 'review') {
            let calls = 0;
            const send = async () => {
              calls++;
              if (mode === 'lost') throw Error('lost acknowledgement');
              return 'confirmed' as const;
            };
            expect(await guardTelegram({ ...job!, token: 999 }, send)).toBe('blocked');
            await Promise.all([guardTelegram(job!, send), guardTelegram(job!, send)]);
            expect(await guardTelegram(job!, send)).toBe(
              mode === 'lost' ? 'uncertain' : 'confirmed',
            );
            expect(calls).toBe(1);
          }
          await complete(job!);
        }
        return (await progress(owner, requestId))?.results.at(-1);
      }
      expect(await simulate()).toMatchObject({
        state: 'Succeeded',
        simulated: true,
        output: { delivered: false },
      });
      const manual = randomUUID();
      await simulate(undefined, manual);
      const approval = {
        action: 'sendTelegram',
        requestId: manual,
        node: 'b',
        credential: id,
        revision,
        chat: '123',
        confirm: true,
        text: 'hello',
      };
      expect((await call({ ...approval, confirm: false })).status).toBe(400);
      expect((await call({ ...approval, text: 'altered' })).status).toBe(409);
      expect((await call(approval, b, other)).status).toBe(409);
      expect((await call(approval, '', 'local-preview')).status).toBe(403);
      expect(
        (await Promise.all([call(approval), call(approval)])).map((r) => r.status).sort(),
      ).toEqual([202, 409]);
      const calls: string[] = [];
      const deliver = () =>
        dispatchTelegram(async (bytes, chat, text) => {
          calls.push([bytes.equals(Buffer.from(secret)), chat, text].join(':'));
          return 'sent';
        }, owner);
      await Promise.all([deliver(), deliver()]);
      expect(calls).toEqual(['true:123:hello']);
      expect((await history(owner, 'demo', 0))[0]?.steps.at(-1)?.manual).toBe('sent');
      expect((await call(approval)).status).toBe(409);
      const lost = randomUUID();
      await simulate(undefined, lost);
      expect((await call({ ...approval, requestId: lost })).status).toBe(202);
      expect(
        await dispatchTelegram(async () => {
          throw Error('lost');
        }, owner),
      ).toBe('uncertain');
      expect(await deliver()).toBeUndefined();
      expect(calls).toHaveLength(1);
      const auto = {
        ...approval,
        action: 'scheduleTelegram',
        cron: '0 9 * * *',
        zone: 'Asia/Kolkata',
      };
      expect((await call({ ...auto, text: 'changed' })).status).toBe(409);
      expect((await call(auto, b, other)).status).toBe(409);
      expect((await call(auto)).status).toBe(200);
      expect((await call(auto)).status).toBe(409);
      try {
        async function dueRun(seconds: number) {
          await pool().query(
            "UPDATE schedules SET next_at=clock_timestamp()-$2*interval '1 second' WHERE workspace=$1",
            [owner, seconds],
          );
          const ticks = await Promise.all([tick(owner), tick(owner)]);
          expect(ticks.filter(Boolean)).toHaveLength(1);
          expect(await cloudScopes()).toContain(owner);
          const pending: Delivery[] = [];
          const queue = {
            async push(item: Delivery) {
              pending.push(item, item);
            },
            async pop() {
              return pending.shift() ?? null;
            },
          };
          // Duplicate each transport message, including the final Telegram step.
          for (let i = 0; i < 4; i++) expect(await drainStep(owner, queue)).toBe(true);
          expect(await drainStep(owner, queue)).toBe(false);
        }
        await dueRun(10);
        expect(await deliver()).toBe('sent');
        expect(await deliver()).toBeUndefined();
        expect(calls).toEqual(['true:123:hello', 'true:123:hello']);
        await dueRun(20);
        await disable(owner, 'demo');
        expect(await deliver()).toBeUndefined();
        expect(calls).toHaveLength(2);
      } finally {
        await disable(owner, 'demo');
      }
      const destination = {
        action: 'saveTelegramDestination',
        id: 'demo',
        node: 'b',
        credential: id,
        revision,
        chat: '123',
      };
      const direct = {
        ...approval,
        action: 'runTelegram',
        id: 'demo',
        workflowRevision: 1,
        requestId: randomUUID(),
      };
      expect((await call(direct)).status).toBe(409);
      expect((await call(destination, b, other)).status).toBe(409);
      expect((await call(destination)).status).toBe(200);
      expect((await call({ ...direct, chat: '124' })).status).toBe(409);
      expect((await call({ ...direct, workflowRevision: 2 })).status).toBe(409);
      expect((await call(direct)).status).toBe(200);
      expect((await call(direct)).status).toBe(200);
      for (let i = 0; i < 2; i++) expect(await complete((await claim(owner))!)).toBe(true);
      expect(await deliver()).toBe('sent');
      expect(await deliver()).toBeUndefined();
      expect((await progress(owner, direct.requestId))?.receipt).toBe('sent');
      expect(
        (
          await call({
            ...direct,
            requestId: randomUUID(),
            text: 'Reminder {{date}} {{time}}',
            schedule: { cron: auto.cron, zone: auto.zone, calendar: true },
          })
        ).status,
      ).toBe(200);
      try {
        await pool().query(
          "UPDATE schedules SET next_at=clock_timestamp()-interval '1 second' WHERE workspace=$1",
          [owner],
        );
        expect(await tick(owner)).toBeTruthy();
        for (let i = 0; i < 2; i++) expect(await complete((await claim(owner))!)).toBe(true);
        expect(await deliver()).toBe('sent');
        expect(calls.at(-1)).toMatch(/^true:123:Reminder [0-9-]{10} [0-9:]{5}$/);
      } finally {
        await disable(owner, 'demo');
      }
      expect((await call({ ...destination, chat: null })).status).toBe(200);
      expect((await call({ ...direct, requestId: randomUUID() })).status).toBe(409);
      await simulate('race');
      await simulate('lost');
      expect(await usage()).toContain('Mock (saved version)');
      const requestId = randomUUID();
      expect(await simulate('review', requestId)).toMatchObject({ state: 'Failed' });
      const review = { action: 'resolveTelegram', requestId, node: 'b', decision: 'retry' };
      expect((await call(review, b, other)).status).toBe(409);
      expect((await call(review, '', 'local-preview')).status).toBe(403);
      const delivery = async () => (await history(owner, 'demo', 0))[0]!.steps.at(-1)!.delivery;
      expect(await delivery()).toMatchObject({ decision: null, canRetry: true });
      expect((await Promise.all([call(review), call(review)])).map((r) => r.status).sort()).toEqual(
        [200, 409],
      );
      expect(await delivery()).toMatchObject({ decision: 'retry' });
      const second = randomUUID();
      await simulate('review', second);
      const db = pool();
      const stored = async () =>
        (await db.query('SELECT sealed FROM credentials WHERE workspace=$1 AND id=$2', [owner, id]))
          .rows[0].sealed as Buffer;
      const before = await stored();
      expect(before.includes(secret)).toBe(false);
      const matches = (ws: string, value: string) =>
        withCredential(db, ws, id, 'telegram', async (bytes) => bytes.equals(Buffer.from(value)));
      expect(await matches(owner, secret)).toBe(true);
      await expect(matches(other, secret)).rejects.toThrow('unavailable');
      const revoke = { action: 'revokeCredential', id, revision };
      expect((await call(revoke, b, other)).status).toBe(409);
      const next = randomUUID();
      const replace = { ...create, action: 'replaceCredential', id, revision, secret: next };
      const attempts = await Promise.all([call(replace), call(replace)]);
      expect(attempts.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await matches(owner, next)).toBe(true);
      expect((await stored()).subarray(0, 12).equals(before.subarray(0, 12))).toBe(false);
      expect((await call(revoke)).status).toBe(409);
      await db.query('UPDATE credentials SET sealed=$3 WHERE workspace=$1 AND id=$2', [
        owner,
        id,
        before,
      ]);
      await expect(matches(owner, secret)).rejects.toThrow();
      expect((await call({ ...revoke, revision: 2 })).status).toBe(200);
      expect(await stored()).toBeNull();
      expect((await call({ ...review, requestId: second })).status).toBe(409);
      expect((await call({ ...review, requestId: second, decision: 'confirm' })).status).toBe(200);
      expect(await delivery()).toMatchObject({ decision: 'confirm' });
      expect(await simulate()).toMatchObject({
        state: 'Failed',
        note: 'Telegram credential unavailable or revoked',
      });
      await expect(matches(owner, next)).rejects.toThrow('unavailable');
      expect((await call({ ...replace, revision: 3 })).status).toBe(409);
    } finally {
      await logout(a);
      await logout(b);
    }
  },
  30000,
);
