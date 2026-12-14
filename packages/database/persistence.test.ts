import { test, expect } from 'vitest';
import { loadEnvFile } from 'node:process';
import { randomUUID } from 'node:crypto';
import { history, save, record, pool, load } from './index.js';
import type { Graph, Draft } from '@workflow/contracts';
test.runIf(process.env.RELAY_DB_TEST === '1')(
  'postgres revisions, isolation, immutable snapshots and atomic failure',
  async () => {
    loadEnvFile('apps/web/.env.local');
    const ws = 'test-' + randomUUID();
    const graph: Graph = {
      version: 1,
      nodes: [
        {
          id: '1',
          position: { x: 0, y: 0 },
          data: { step: 'Manual', trigger: true, label: 'Start' },
        },
      ],
      edges: [],
    };
    const draft: Draft = {
      id: 'one',
      name: 'First',
      steps: ['Manual'],
      star: false,
      time: 1,
      color: 0,
      revision: 0,
      graph,
    };
    const row = { id: '1', state: 'Succeeded' };
    expect(await save(ws, draft)).toBe(1);
    const first = randomUUID();
    await record(ws, draft.id, first, graph, [row]);
    const changed = { ...draft, revision: 1, name: 'Second' };
    expect((await Promise.all([save(ws, changed), save(ws, changed)])).sort()).toEqual([
      2,
      undefined,
    ]);
    expect((await load(ws, [draft]))[0]?.name).toBe('Second');
    expect((await history(ws, 'one', 0))[0]?.name).toBe('First');
    expect(await history(ws + 'other', 'one', 0)).toEqual([]);
    await expect(record(ws, draft.id, randomUUID(), graph, [row, row])).rejects.toMatchObject({
      code: '23505',
    });
    for (const table of ['versions', 'runs', 'steps', 'outbox']) {
      const count = await pool().query('SELECT count(*) FROM ' + table + ' WHERE workspace=$1', [
        ws,
      ]);
      expect(count.rows[0].count).toBe('1');
    }
    await expect(
      pool().query('UPDATE versions SET name=$1 WHERE workspace=$2', ['changed', ws]),
    ).rejects.toMatchObject({ code: '42501' });
    await pool().end();
  },
);
