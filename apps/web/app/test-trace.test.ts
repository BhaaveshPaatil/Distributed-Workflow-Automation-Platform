import { advice } from './run-details';
import { expect, test } from 'vitest';
import { run } from '@workflow/engine';
import { parallelExample, linear, orderExample } from './graph';
import { testTrace, traceKey } from './test-trace';

test('trace follows IDs and reports skipped and simulated steps without payloads', () => {
  const results = run(orderExample, '{"message":"private example","order":{"total":75}}');
  const trace = testTrace([...results].reverse(), 4);
  expect(trace.steps.get('n1')?.text).toContain('true');
  expect(trace.steps.get('n2')?.state).toBe('Succeeded');
  expect(trace.steps.get('n3')?.state).toBe('Skipped');
  expect(JSON.stringify([...trace.steps])).not.toContain('private example');
  const simulated = run(linear(['Manual', 'Slack']), '{}');
  expect(testTrace(simulated, 2).steps.get('1')?.text).toBe('Simulated');
});
test('trace identifies the failure and the blocked action', () => {
  const trace = testTrace(run(linear(['Manual', 'Map', 'Slack']), '{}'), 3);
  expect(trace.summary).toContain('failed at Map');
  expect(trace.steps.get('1')?.note).toContain('Missing field');
  expect(trace.steps.get('2')?.state).toBe('Blocked');
});
test('selection preserves results while edits or revision changes invalidate them', () => {
  const graph = linear(['Manual', 'Map']);
  const key = traceKey(graph, 'Draft', 1);
  Object.assign(graph.nodes[0]!, { selected: true });
  Object.assign(graph.edges[0]!, { selected: true });
  expect(traceKey(graph, 'Draft', 1)).toBe(key);
  expect(traceKey(graph, 'Draft', 2)).not.toBe(key);
  graph.nodes[1]!.data.path = 'new';
  expect(traceKey(graph, 'Draft', 1)).not.toBe(key);
});

test('failure navigation uses the first failed ID even with duplicate labels', () => {
  const trace = testTrace(
    [
      { id: 'x', label: 'Same', state: 'Blocked' },
      { id: 'y', label: 'Same', state: 'Failed' },
      { id: 'z', label: 'Same', state: 'Failed' },
    ],
    3,
  );
  expect(trace.failedId).toBe('y');
  expect(testTrace([{ id: 'x', label: 'Same', state: 'Succeeded' }], 1).failedId).toBeUndefined();
});
test('remedies cover field paths, branches, types and local HTTP failures', () => {
  expect(advice('Missing field: order.total')).toContain('trigger');
  expect(advice('Source Priority is Skipped')).toContain('branch');
  expect(advice('Condition requires a number')).toContain('JSON number');
  expect(advice('HTTP status 503')).toContain('local test server');
  expect(advice('HTTP redirects are disabled')).toContain('without redirects');
});

test('parallel failures stay isolated until the join and follow result order', () => {
  const graph = parallelExample();
  const trace = testTrace(run(graph, '{}').reverse(), 6, graph.edges);
  expect(trace.failures.map((f) => f.id)).toEqual(['2', '1']);
  expect(trace.causes.get('3')).toEqual(['1']);
  expect(trace.causes.get('4')).toEqual(['2']);
  expect(trace.causes.get('5')).toEqual(['2', '1']);
  const partial = testTrace(run(graph, '{"message":"Hi"}'), 6, graph.edges);
  expect(partial.causes.get('5')).toEqual(['2']);
  expect(partial.causes.has('3')).toBe(false);
  expect(run(graph, '{"message":"Hi","order":{"total":75}}').at(-1)?.output).toEqual(['Hi', 75]);
});
test('two blocked paths from one failure yield a single cause', () => {
  const graph = parallelExample();
  graph.edges = graph.edges.map((e) => (e.target === '4' ? { ...e, source: '1' } : e));
  const trace = testTrace(run(graph, '{}'), 6, graph.edges);
  expect(trace.causes.get('5')).toEqual(['1']);
});
