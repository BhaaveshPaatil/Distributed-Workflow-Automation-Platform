import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { afterAll, test, expect } from 'vitest';
import {
  dashboard,
  statuses,
  publishDraft,
  publications,
  version,
  pool,
  enqueue,
  claim,
  complete,
  save,
  progress,
  monitor,
  history,
  review,
  schedule,
  disable,
  tick,
  tickDue,
  expire,
  cancel,
  nextInstant,
} from './index.js';
import type { Graph } from '@workflow/contracts';
const graph: Graph = {
  version: 1,
  nodes: [
    { id: 'a', position: { x: 0, y: 0 }, data: { step: 'Manual', label: 'Start', trigger: true } },
  ],
  edges: [],
};
test('cron respects local dates and time zones', () => {
  const now = new Date('2026-03-07T15:00:00Z');
  expect(nextInstant('0 9 * * *', 'America/New_York', now).toISOString()).toBe(
    '2026-03-08T13:00:00.000Z',
  );
  expect(nextInstant('0 9 * * *', 'Asia/Kolkata', now).toISOString()).toBe(
    '2026-03-08T03:30:00.000Z',
  );
  expect(() => nextInstant('* * * * * *', 'UTC', now)).toThrow();
});
test.runIf(process.env.RELAY_DB_TEST === '1')(
  'atomic capacity, cancellation, timeout, backoff, dead letters and schedule races',
  async () => {
    loadEnvFile('apps/web/.env.local');
    const ws = 'test-' + randomUUID();
    await save(ws, {
      id: 'demo',
      name: 'Controls',
      revision: 0,
      color: 1,
      steps: ['Manual'],
      time: 0,
      star: false,
      graph,
    });
    const submit = (scenario: 'normal' | 'recover' | 'exhaust' = 'normal') =>
      enqueue(ws, 'demo', randomUUID(), graph, '{}', scenario);
    await Promise.all([submit(), submit(), submit()]);
    const jobs = (await Promise.all([claim(ws), claim(ws), claim(ws)])).filter(Boolean);
    expect(jobs).toHaveLength(2);
    const j = jobs[0]!;
    expect(await cancel(ws, j.id)).toBe(true);
    expect(await complete(j)).toBe(false);
    expect((await progress(ws, j.id))?.state).toBe('Cancelled');
    const k = (await claim(ws))!;
    await complete(k);
    await complete(jobs[1]!);
    const timeout = await enqueue(ws, 'demo', randomUUID(), graph, '{}', 'slow', 1);
    const slow = (await claim(ws))!;
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await expire(ws);
    expect(await complete(slow)).toBe(false);
    expect((await progress(ws, timeout))?.state).toBe('TimedOut');
    for (const scenario of ['recover', 'exhaust'] as const) {
      const id = await submit(scenario);
      for (let i = 1; i <= (scenario === 'recover' ? 2 : 3); i++) {
        const job = (await claim(ws))!;
        expect(job.token).toBe(i);
        await complete(job);
        if (!(await progress(ws, id))?.done) {
          expect(await claim(ws)).toBeNull();
          await pool().query(
            "UPDATE steps SET retry_at=now() WHERE workspace=$1 AND state='RetryWait'",
            [ws],
          );
        }
      }
      expect((await progress(ws, id))?.state).toBe(scenario === 'recover' ? 'Succeeded' : 'Failed');
    }
    const summary = await dashboard(ws, 7);
    expect(summary.days).toHaveLength(7);
    expect(summary.days.reduce((n, d) => n + d.total, 0)).toBe(6);
    expect(summary.days.reduce((n, d) => n + d.ok, 0)).toBe(3);
    expect(summary.days.reduce((n, d) => n + d.failed, 0)).toBe(2);
    expect(summary.days.reduce((n, d) => n + d.cancelled, 0)).toBe(1);
    expect(summary.recent).toHaveLength(5);
    const empty = await dashboard(randomUUID(), 30);
    expect(empty.days).toHaveLength(30);
    expect(empty.days.every((d) => d.total === 0)).toBe(true);
    expect(empty.recent).toEqual([]);
    const failedOnly = await monitor(ws, 'All', 0, {
      query: 'conTRols',
      workflow: 'demo',
      status: 'Failed',
    });
    expect(failedOnly.rows).toHaveLength(1);
    const row = failedOnly.rows[0]!;
    expect(row.duration).toBeGreaterThanOrEqual(0);
    expect(row.steps[0]?.log.map((a) => a.state)).toEqual(['Transient', 'Transient', 'Failed']);
    expect((await monitor(ws, 'All', 0, { query: row.id })).rows).toHaveLength(1);
    expect((await monitor(randomUUID(), 'All', 0, { query: row.id })).rows).toEqual([]);
    expect((await monitor(ws, 'All', 0, { workflow: 'other' })).rows).toEqual([]);
    expect((await monitor(ws, 'All', 0, { query: '%' })).rows).toEqual([]);
    expect((await monitor(ws, 'All', 0, { until: '2000-01-01T00:00:00Z' })).rows).toEqual([]);
    expect((await monitor(ws, 'All', 0, { from: '2099-01-01T00:00:00Z' })).rows).toEqual([]);
    expect(
      (await monitor(ws, 'All', 0, { status: 'TimedOut' })).rows[0]?.duration,
    ).toBeGreaterThanOrEqual(1000);
    expect((await history(ws, 'demo', 0)).find((r) => r.id === row.id)?.duration).toBe(
      row.duration,
    );
    const failed = await monitor(ws, 'Dead letters', 0);
    expect(failed.unreviewed).toBe(2);
    expect(failed.rows.length).toBe(2);
    expect(await review(ws, failed.rows[0]!.id)).toBe(1);
    await schedule(ws, 'demo', graph, '* * * * *', 'UTC', 1);
    await pool().query(
      "UPDATE schedules SET next_at=date_trunc('minute',now()) WHERE workspace=$1",
      [ws],
    );
    expect(await tickDue(new Date(0))).toBe(0);
    const wake = { workflow: 'demo', issued: new Date() };
    expect(await tick(ws, { ...wake, issued: new Date(0) })).toBeUndefined();
    expect((await Promise.all([tick(ws, wake), tick(ws)])).filter(Boolean)).toHaveLength(1);
    expect(await tick(ws, wake)).toBeUndefined();
    expect((await statuses(ws))[0]?.scheduled).toBe(true);
    await disable(ws, 'demo');
    expect((await statuses(ws))[0]?.scheduled).toBe(false);
    expect((await monitor(ws, 'All', 0)).schedules).toHaveLength(0);
  },
  20000,
);

test.runIf(process.env.RELAY_DB_TEST === '1')(
  'publication is immutable, isolated and idempotent under concurrent requests',
  async () => {
    loadEnvFile('apps/web/.env.local');
    const ws = randomUUID(),
      id = 'example';
    const draft = {
      id,
      name: 'Original',
      graph,
      revision: 0,
      color: 1,
      steps: ['Manual' as const],
      time: 0,
      star: false,
    };
    await save(ws, draft);
    const [first, duplicate] = await Promise.all([
      publishDraft(ws, id, 1),
      publishDraft(ws, id, 1),
    ]);
    expect(first).toEqual(duplicate);
    expect(first.publication).toBe(1);
    expect((await statuses(ws))[0]?.publication).toBe(1);
    expect(await statuses(randomUUID())).toEqual([]);
    await save(ws, { ...draft, revision: 1, name: 'Updated' });
    expect(await publishDraft(ws, id, 1)).toBeNull();
    expect((await publishDraft(ws, id, 2)).publication).toBe(2);
    expect(await version(ws, id, first.id)).toEqual({ name: 'Original', graph });
    expect(await version(randomUUID(), id, first.id)).toBeUndefined();
    const run = randomUUID();
    await enqueue(ws, id, run, graph, '{}', 'normal', 60, undefined, first.id);
    expect(
      (await pool().query('SELECT version FROM runs WHERE id=$1', [run])).rows[0].version,
    ).toBe(first.id);
    expect(await publications(ws, id, 0)).toHaveLength(2);
    await save(ws, { ...draft, revision: 2, trash: true });
    expect(await publishDraft(ws, id, 3)).toBeNull();
    await expect(
      enqueue(ws, id, randomUUID(), graph, '{}', 'normal', 60, undefined, first.id),
    ).rejects.toThrow();
  },
);

afterAll(async () => {
  if (process.env.RELAY_DB_TEST === '1') await pool().end();
});

test('monthly schedules skip short months and weekly Sunday starts at midnight', () => {
  const date = new Date('2026-01-31T10:00:00Z');
  expect(nextInstant('0 9 31 * *', 'UTC', date).toISOString()).toBe('2026-03-31T09:00:00.000Z');
  expect(nextInstant('0 0 * * 0', 'UTC', date).toISOString()).toBe('2026-02-01T00:00:00.000Z');
});
test.runIf(process.env.RELAY_DB_TEST === '1')(
  'one cloud wake finishes a delayed retry with no second submission',
  async () => {
    loadEnvFile('apps/web/.env.local');
    const { drainBatch } = await import('../../apps/worker/cloud.ts');
    const ws = 'test-' + randomUUID();
    await save(ws, {
      id: 'demo',
      name: 'Cloud',
      revision: 0,
      color: 1,
      steps: ['Manual'],
      time: 0,
      star: false,
      graph,
    });
    const id = await enqueue(ws, 'demo', randomUUID(), graph, '{}', 'recover');
    const messages: import('./index.ts').Delivery[] = [];
    await drainBatch([ws], () => ({
      async push(item) {
        messages.push(item);
      },
      async pop() {
        return messages.shift() ?? null;
      },
    }));
    expect((await progress(ws, id))?.state).toBe('Succeeded');
    expect(
      (await pool().query('SELECT token FROM steps WHERE workspace=$1 AND run=$2', [ws, id]))
        .rows[0].token,
    ).toBe(2);
  },
  15000,
);
