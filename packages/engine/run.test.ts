import { test, expect } from 'vitest';
import type { Graph, Step } from '@workflow/contracts';
import { run } from './index.js';
function fixture(): Graph {
  const steps: Step[] = ['Manual', 'Condition', 'Map', 'HTTP', 'Slack'];
  return {
    version: 1,
    nodes: steps
      .map((step, i) => ({
        id: String(i),
        data: { step, label: step, trigger: i === 0 },
        position: { x: 0, y: 0 },
      }))
      .reverse(),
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
}
test('true branch maps data, skips sibling and resolves join', () => {
  const r = run(fixture(), '{"approved":true,"message":false}');
  expect(r.find((s) => s.label === 'HTTP')?.state).toBe('Skipped');
  expect(r.at(-1)).toMatchObject({ output: false, simulated: true, state: 'Succeeded' });
});
test('false path and simulated services', () => {
  const r = run(fixture(), '{"approved":false}');
  expect(r.find((s) => s.label === 'Map')?.state).toBe('Skipped');
  expect(r.at(-1)?.output).toEqual({ approved: false });
});
test('missing data blocks active descendants', () => {
  const r = run(fixture(), '{"approved":true}');
  expect(r.find((s) => s.label === 'Map')?.state).toBe('Failed');
  expect(r.at(-1)?.state).toBe('Blocked');
});
test('invalid inputs and duplicate edges stop execution', () => {
  const g = fixture();
  expect(() => run(g, '{')).toThrow(/JSON/);
  expect(() => run(g, ' '.repeat(16001))).toThrow(/Limit/);
  g.edges.push(g.edges[0]!);
  expect(() => run(g, '{}')).toThrow(/Duplicate/);
});
test('rejects unsafe lookups and nonboolean conditions', () => {
  const g = fixture();
  expect(run(g, '{"approved":"false"}')[1]?.state).toBe('Failed');
  g.nodes.find((n) => n.data.step === 'Map')!.data.path = 'constructor';
  expect(() => run(g, '{"approved":true}')).toThrow(/Unsafe/);
});

test('conditions compare nested fields without coercing strings to numbers', () => {
  const g = fixture();
  const data = g.nodes.find((n) => n.data.step === 'Condition')!.data;
  data.path = 'order.total';
  data.operator = 'greater';
  data.compare = '50';
  const branch = (total: unknown) => run(g, JSON.stringify({ order: { total }, message: 'ok' }))[1];
  expect(branch(60)?.branch).toBe('true');
  expect(branch(50)?.branch).toBe('false');
  expect(branch('60')?.state).toBe('Failed');
  data.operator = 'less';
  expect(branch(49)?.branch).toBe('true');
  data.compare = 'bad';
  expect(() => branch(49)).toThrow(/finite number/);
  data.operator = 'equals';
  expect(branch('bad')?.branch).toBe('true');
  expect(branch('Bad')?.branch).toBe('false');
});
