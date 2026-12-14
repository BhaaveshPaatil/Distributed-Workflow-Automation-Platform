import { expect, test } from 'vitest';
import { linear, problem, check } from './graph';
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
