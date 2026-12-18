import { createHmac, randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { test, expect, afterAll } from 'vitest';
import {
  claim,
  complete,
  configureHook,
  receiveHook,
  save,
  publishDraft,
  publications,
  monitor,
  pool,
} from './index.ts';
import type { Graph } from '@workflow/contracts';
test.runIf(process.env.RELAY_DB_TEST === '1')(
  'webhook signatures, replay, version isolation, rotation and trash',
  async () => {
    loadEnvFile('apps/web/.env.local');
    const ws = 'test-' + randomUUID(),
      id = 'demo';
    const graph: Graph = {
      version: 1,
      nodes: [
        {
          id: 'a',
          position: { x: 0, y: 0 },
          data: { trigger: true, step: 'Webhook', label: 'Incoming' },
        },
      ],
      edges: [],
    };
    const draft = {
      id,
      graph,
      name: 'Hook',
      revision: 0,
      color: 1,
      steps: ['Webhook' as const],
      star: false,
      time: 0,
    };
    await save(ws, draft);
    const v = (await publishDraft(ws, id, 1)).id;
    expect(await configureHook(randomUUID(), id, v)).toBeNull();
    const first = await configureHook(ws, id, v);
    if (!first?.endpoint) throw Error('Hook missing');
    expect(await configureHook(ws, id, v)).toBeNull();
    const list = await publications(ws, id, 0);
    expect(list[0].webhook).toBe(true);
    expect(list[0].secret).toBeUndefined();
    const t = Math.floor(Date.now() / 1000);
    function deliver(
      h: { endpoint: string; secret: string },
      text = '{}',
      time = t,
      event = 'test-1',
      tamper = false,
    ) {
      const signature = createHmac('sha256', h.secret)
        .update(time + '.' + event + '.' + text)
        .digest('hex');
      return receiveHook(
        h.endpoint,
        String(time),
        event,
        signature,
        Buffer.from(text + (tamper ? ' ' : '')),
      );
    }
    expect((await deliver(first, '{}', t - 305)).status).toBe(401);
    expect((await deliver(first, '{}', t + 305)).status).toBe(401);
    expect((await deliver(first, '{}', t, 'x', true)).status).toBe(401);
    expect((await deliver(first, '{')).status).toBe(400);
    expect((await deliver(first, ' '.repeat(16001))).status).toBe(413);
    const results = await Promise.all([deliver(first), deliver(first)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 202]);
    expect((await deliver(first, '{"changed":true}')).status).toBe(409);
    const job = await claim(ws);
    expect(job?.origin).toBe('Webhook');
    expect(await complete(job!)).toBe(true);
    const runs = await monitor(ws, 'All', 0);
    expect(runs.total).toBe(1);
    expect(runs.rows[0]?.steps[0]?.simulated).toBe(false);
    expect(runs.rows[0]).toMatchObject({ origin: 'Webhook', publication: 1 });
    await configureHook(ws, id, v, first.endpoint);
    expect((await deliver(first)).status).toBe(404);
    const next = await configureHook(ws, id, v);
    if (!next?.endpoint) throw Error('Rotation failed');
    expect((await deliver(next)).status).toBe(200);
    expect((await deliver(first)).status).toBe(404);
    await save(ws, { ...draft, revision: 1, trash: true });
    await save(ws, { ...draft, revision: 2 });
    expect((await deliver(next)).status).toBe(404);
  },
  15000,
);
afterAll(async () => {
  if (process.env.RELAY_DB_TEST === '1') await pool().end();
});
