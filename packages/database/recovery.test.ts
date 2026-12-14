import { test, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { loadEnvFile } from 'node:process';
import { spawnSync } from 'node:child_process';
import { claim, complete, enqueue, pool, progress, save, history, sweep } from './index.js';
import type { Graph, Step } from '@workflow/contracts';
test.runIf(process.env.RELAY_DB_TEST === '1')(
  'recovers abandoned work without replaying a committed predecessor',
  async () => {
    loadEnvFile('apps/web/.env.local');
    const ws = 'test-' + randomUUID(),
      id = randomUUID();
    const steps: Step[] = ['Manual', 'Condition', 'Map', 'HTTP', 'Slack'];
    const graph: Graph = {
      version: 1,
      nodes: steps.map((step, i) => ({
        id: String(i),
        data: { trigger: i === 0, step, label: step },
        position: { x: 0, y: i },
      })),
      edges: [
        [0, 1],
        [1, 2],
        [1, 3],
        [2, 4],
        [3, 4],
      ].map(([a, b], i) => ({
        id: String(i),
        source: String(a),
        target: String(b),
        sourceHandle: a === 1 ? String(b === 2) : null,
      })),
    };
    await save(ws, {
      name: 'Recovery',
      id: 'demo',
      steps,
      graph,
      color: 1,
      time: 1,
      revision: 0,
      star: false,
    });
    const submit = () => enqueue(ws, 'demo', id, graph, '{"message":"test value","approved":true}');
    await Promise.all([submit(), submit()]);
    expect((await progress(ws, id))?.state).toBe('Created');
    const jobs = (await Promise.all([claim(ws), claim(ws)])).filter(Boolean);
    expect(jobs).toHaveLength(1);
    await complete(jobs[0]!);
    // A real separate process exits after its claim transaction commits.
    const child = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import {claim} from './packages/database/index.ts'; const j=await claim(process.env.TEST_SCOPE);process.exit(j?.node==='1'?0:2)`,
      ],
      { env: { ...process.env, TEST_SCOPE: ws }, encoding: 'utf8', timeout: 8000 },
    );
    expect(child.status, child.stderr).toBe(0);
    expect(await claim(ws)).toBeNull();
    const expire = () =>
      pool().query(
        "UPDATE steps SET lease_until=now()-interval '1 second' WHERE workspace=$1 AND state='Running'",
        [ws],
      );
    await expire();
    const stale = (await claim(ws))!;
    expect(stale.token).toBe(2);
    await expire();
    const recovered = (await claim(ws))!;
    expect(await complete(stale)).toBe(false);
    expect(await complete(recovered)).toBe(true);
    for (let i = 0; i < 2; i++) expect(await complete((await claim(ws))!)).toBe(true);
    expect(await claim(ws)).toBeNull();
    const status = await progress(ws, id);
    expect(status?.state).toBe('Succeeded');
    expect(status?.results.at(-1)?.output).toBe('test value');
    expect((await history(ws, 'demo', 0))[0]?.steps.map((s) => s.attempts)).toEqual([
      1, 3, 1, 0, 1,
    ]);
    expect(
      (
        await pool().query(
          "SELECT count(*) FROM edge_states WHERE workspace=$1 AND state='Inactive'",
          [ws],
        )
      ).rows[0].count,
    ).toBe('2');
    expect(
      (
        await pool().query('SELECT checkpoint FROM runs WHERE workspace=$1', [ws])
      ).rows[0].checkpoint.includes('test value'),
    ).toBe(false);
    await pool().query("UPDATE runs SET finished=now()-interval '6 minutes' WHERE workspace=$1", [
      ws,
    ]);
    await sweep(ws);
    expect((await progress(ws, id))?.results).toEqual([]);
    expect((await history(ws, 'demo', 0))[0]?.steps[1]?.log.map((a) => a.state)).toEqual([
      'Expired',
      'Expired',
      'Succeeded',
    ]);
    const failure = randomUUID();
    await enqueue(ws, 'demo', failure, graph, '{}');
    await complete((await claim(ws))!);
    await complete((await claim(ws))!);
    expect((await progress(ws, failure))?.results.map((r) => r.state)).toEqual([
      'Succeeded',
      'Failed',
      'Blocked',
      'Blocked',
      'Blocked',
    ]);
    await pool().end();
  },
  20000,
);
