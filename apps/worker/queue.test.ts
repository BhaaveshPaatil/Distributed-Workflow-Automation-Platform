import { spawnSync } from 'node:child_process';
import { test, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { setTimeout as wait } from 'node:timers/promises';
import { pool, enqueue, save, history, progress } from '@workflow/database';
import { producer, consumer, publish } from './queue.ts';

test.runIf(process.env.RELAY_QUEUE_TEST === '1')(
  'Valkey restores lost work, distributes runs and rejects duplicate and stale messages',
  async () => {
    loadEnvFile('apps/web/.env.local');
    const ws = 'queue-test-' + randomUUID();
    const queue = producer(ws);
    const workers: ReturnType<typeof consumer>[] = [];
    try {
      const graph = {
        version: 1,
        nodes: [
          {
            id: 'start',
            position: { x: 0, y: 0 },
            data: { step: 'Manual', trigger: true, label: 'Start' },
          },
        ],
        edges: [],
      } as const;
      await save(ws, {
        id: 'demo',
        name: 'Test',
        steps: ['Manual'],
        color: 0,
        time: 1,
        revision: 0,
        star: false,
      });
      const ids = Array.from({ length: 8 }, () => randomUUID());
      const submit = async (id: string) =>
        enqueue(
          ws,
          'demo',
          id,
          { ...graph, nodes: [...graph.nodes], edges: [] },
          '{"message":"private payload"}',
        );
      await submit(ids[0]!);
      await publish(queue, ws);
      const first = (await queue.getWaiting())[0]!;
      expect(Object.keys(first.data).sort()).toEqual(['id', 'node', 'token']);
      await first.remove();
      expect(await queue.getWaitingCount()).toBe(0);
      await wait(2100);
      expect(await publish(queue, ws)).toBe(1);
      // Exit after BullMQ takes the job but before any PostgreSQL claim.
      const stopped = spawnSync(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `
 import {Worker} from 'bullmq';
 new Worker(process.env.TEST_QUEUE,async()=>process.exit(0),{
 connection:{host:'127.0.0.1',port:16379,password:process.env.RELAY_QUEUE_PASSWORD,maxRetriesPerRequest:null},
 lockDuration:1200,stalledInterval:500
 });
 `,
        ],
        {
          cwd: 'apps/worker',
          env: { ...process.env, TEST_QUEUE: ws },
          timeout: 8000,
          encoding: 'utf8',
        },
      );
      expect(stopped.status, stopped.stderr).toBe(0);
      expect(await queue.getActiveCount()).toBe(1);
      await queue.add('duplicate', first.data);
      await Promise.all(ids.slice(1).map(submit));
      await publish(queue, ws);
      for (const name of ['test-a', 'test-b']) workers.push(consumer(ws, ws, name));
      let completed = 0,
        stalls = 0;
      for (const w of workers) w.on('stalled', () => stalls++);
      for (const w of workers) w.on('completed', () => completed++);
      for (let i = 0; i < 240 && completed < 9; i++) await wait(100);
      expect(completed).toBe(9);
      expect(stalls).toBeGreaterThan(0);
      await queue.add('late', first.data);
      for (let i = 0; i < 40 && completed < 10; i++) await wait(100);
      expect(completed).toBe(10);
      expect((await progress(ws, ids[0]!))?.state).toBe('Succeeded');
      const rows = await history(ws, 'demo', 0);
      expect(rows).toHaveLength(8);
      expect(rows.every((r) => r.state === 'Succeeded' && r.steps[0]?.attempts === 1)).toBe(true);
      expect(new Set(rows.map((r) => r.steps[0]?.log[0]?.worker)).size).toBe(2);
    } finally {
      await Promise.all(workers.map((w) => w.close()));
      await queue.obliterate({ force: true });
      await queue.close();
      await pool().end();
    }
  },
  50000,
);
