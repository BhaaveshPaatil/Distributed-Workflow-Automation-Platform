import { loadEnvFile } from 'node:process';
import { randomUUID } from 'node:crypto';
import { expect, test } from 'vitest';
import {
  settings,
  authenticate,
  issueRecovery,
  session,
  pool,
  resetPassword,
  logout,
  save,
  load,
} from './index.ts';
test.runIf(process.env.RELAY_DB_TEST === '1')(
  'recovery expires, rotates, consumes once and revokes only the owner sessions',
  async () => {
    loadEnvFile('apps/web/.env.local');
    const email = randomUUID() + '@example.invalid',
      other = randomUUID() + '@example.invalid',
      password = randomUUID().slice(0, 6),
      fresh = randomUUID().slice(0, 6);
    const first = await authenticate('register', email, password, '');
    const second = await authenticate('login', email, password, '');
    const outsider = await authenticate('register', other, password, '');
    expect(first && second && outsider).toBeTruthy();
    const owner = (await session(first!))!.workspace;
    const stranger = (await session(outsider!))!.workspace;
    await save(owner, {
      id: 'demo',
      name: 'Private',
      revision: 0,
      color: 1,
      steps: ['Manual'],
      time: 0,
      star: false,
    });
    expect(await load(stranger, [])).toEqual([]);
    const expired = await issueRecovery(email);
    await pool().query(
      "UPDATE recovery_tokens SET expires=now()-interval '1 second' WHERE account=(SELECT id FROM accounts WHERE email=$1)",
      [email],
    );
    expect(await resetPassword(expired!, fresh)).toBe(false);
    const replaced = await issueRecovery(email);
    const code = await issueRecovery(email);
    expect(await resetPassword(replaced!, fresh)).toBe(false);
    const results = await Promise.all([resetPassword(code!, fresh), resetPassword(code!, fresh)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await resetPassword(code!, fresh)).toBe(false);
    expect(await session(first!)).toBeNull();
    expect(await session(second!)).toBeNull();
    expect((await session(outsider!))?.workspace).toBe(stranger);
    expect(await authenticate('login', email, password, '')).toBeNull();
    const renewed = await authenticate('login', email, fresh, '');
    expect((await session(renewed!))?.workspace).toBe(owner);
    await logout(renewed!);
    await logout(outsider!);
  },
  20000,
);

test.runIf(process.env.RELAY_DB_TEST === '1')(
  'members see only active workflow summaries until revoked',
  async () => {
    loadEnvFile('apps/web/.env.local');
    async function create() {
      const token = (await authenticate(
        'register',
        randomUUID() + '@example.invalid',
        randomUUID(),
        '',
      ))!;
      const workspace = (await session(token))!.workspace;
      const read = () => settings(token, { action: 'settings', workspace });
      return { token, workspace, read, id: (await read())!.id };
    }
    const a = await create(),
      b = await create();
    const workspace = a.workspace;
    const draft = {
      id: 'x',
      name: 'Test',
      revision: 0,
      color: 1,
      steps: ['Manual' as const],
      time: 0,
      star: false,
    };
    await save(workspace, draft);
    await save(workspace, { ...draft, id: 'hidden', trash: true });
    const profile = { action: 'profile' as const, workspace, display: 'Owner', name: 'Studio' };
    expect(await settings('', profile)).toBeNull();
    expect((await settings(a.token, profile))?.display).toBe('Owner');
    expect(await settings(a.token, { action: 'grant', workspace, member: a.id })).toBeNull();
    expect((await b.read())?.shared).toEqual([]);
    await settings(a.token, { action: 'grant', workspace, member: b.id });
    expect(await settings(b.token, profile)).toBeNull();
    expect(await settings(b.token, { action: 'revoke', workspace, member: b.id })).toBeNull();
    expect((await b.read())?.shared).toEqual([
      { workspace, name: 'Studio', workflows: [{ name: 'Test', steps: ['Manual'] }] },
    ]);
    await settings(a.token, { action: 'revoke', workspace, member: b.id });
    expect((await b.read())?.shared).toEqual([]);
    await logout(a.token);
    await logout(b.token);
  },
  15000,
);
