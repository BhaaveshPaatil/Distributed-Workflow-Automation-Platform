import { begin, edit, signature, travel } from './edits';
import { template } from './portable';
import { expect, test } from 'vitest';
import { run } from '@workflow/engine';
import { orderExample, linear, problem, check } from './graph';
test('preserves existing drafts as a path', () => {
  const g = linear(['Manual', 'HTTP', 'Map']);
  expect(check(g)).toBe('');
  expect(g.edges).toHaveLength(2);
  expect(check(JSON.parse(JSON.stringify(g)))).toBe('');
});
test('blocks duplicate, reverse, missing and trigger connections', () => {
  const g = linear(['Manual', 'HTTP', 'Map']);
  const e = g.edges[1]!;
  expect(problem(g, e)).toMatch(/Already/);
  expect(problem(g, { ...e, source: '2', target: '1' })).toMatch(/cycle/);
  expect(problem(g, { ...e, target: '9' })).toMatch(/Unknown/);
  expect(problem(g, { ...e, target: '0' })).toMatch(/Triggers/);
  g.edges.pop();
  expect(check(g)).toMatch(/Connect Map/);
});
test('requires both branch outputs and allows a join', () => {
  const g = linear(['Webhook', 'Condition', 'Slack']);
  expect(check(g)).toMatch(/both/);
  g.edges.push({ ...g.edges[1]!, id: 'alt', sourceHandle: 'false' });
  expect(check(g)).toBe('');
});

test('portable template excludes custom content, validates structure and preserves branches', () => {
  const graph = linear(['Manual', 'Condition', 'Map']);
  graph.edges.push({ ...graph.edges[1]!, id: 'secret', sourceHandle: 'false' });
  graph.nodes[2]!.data.path = 'secret';
  graph.nodes[1]!.data.label = 'secret';
  const clean = template({ ...graph, credentials: 'secret' });
  expect(JSON.stringify(clean)).not.toContain('secret');
  expect(template(clean)).toEqual(clean);
  expect(check(clean)).toBe('');
  expect(() => template({ ...graph, version: 2 })).toThrow();
  expect(() => template({ ...graph, edges: [] })).toThrow();
  graph.nodes[0]!.data.step = 'HTTP';
  expect(() => template(graph)).toThrow(/trigger/);
});

test('editor undo groups a drag, ignores selection, preserves redo and clears it on a new edit', () => {
  const graph = linear(['Manual']);
  const start = begin({ graph, name: 'A' });
  let h = start;
  for (const x of [2, 5, 20])
    h = edit(
      h,
      { nodes: [{ ...graph.nodes[0]!, position: { x, y: 0 } }] },
      'A',
      'drag:1',
      x * 1000,
    );
  expect(h.past).toHaveLength(1);
  h = travel(h, true);
  expect(signature(h.now)).toBe(signature(start.now));
  const picked = { ...graph.nodes[0]!, selected: true };
  h = edit(h, { nodes: [picked] });
  expect(h.future).toHaveLength(1);
  expect(travel(h, false).now.graph.nodes[0]?.position.x).toBe(20);
  h = edit(h, {}, 'B');
  expect(h.future).toHaveLength(0);
  for (let i = 0; i < 70; i++) h = edit(h, {}, String(i));
  expect(h.past).toHaveLength(50);
});

test('order routing template takes one branch and skips the other at the threshold', () => {
  for (const total of [50, 75]) {
    const result = run(orderExample, JSON.stringify({ message: 'sample', order: { total } }));
    expect(result.find((n) => n.label === 'Priority')?.state).toBe(
      total > 50 ? 'Succeeded' : 'Skipped',
    );
    expect(result.find((n) => n.label === 'Standard')?.state).toBe(
      total > 50 ? 'Skipped' : 'Succeeded',
    );
  }
});

test('templates preserve handler versions and reject unknown revisions before execution', () => {
  const graph = template(linear(['Manual', 'Map']));
  expect(graph.nodes.map((n) => n.data.handlerVersion)).toEqual([1, 1]);
  graph.nodes[1]!.data.handlerVersion = 2;
  expect(() => template(graph)).toThrow(/handler version/);
  expect(() => run(graph, '{}')).toThrow(/handler version/);
});

test('existing demo events remain simulated and cannot send HTTP requests', () => {
  for (const step of ['HTTP', 'Gmail', 'Stripe'] as const) {
    const graph = linear([step, 'Map']);
    expect(run(graph, '{"message":"test"}')[0]?.simulated).toBe(true);
    expect(() => template(graph)).toThrow(/trigger/);
  }
});
