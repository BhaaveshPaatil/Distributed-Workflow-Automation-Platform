import { schema, type Graph, type Link } from '@workflow/contracts';
function reach(start: string, edges: Link[]) {
  const seen = new Set([start]);
  for (const id of seen) for (const edge of edges) if (edge.source === id) seen.add(edge.target);
  return seen;
}
export function problem(g: Graph, e: Link) {
  const from = g.nodes.find((n) => n.id === e.source),
    to = g.nodes.find((n) => n.id === e.target);
  if (!from || !to) return 'Unknown step';
  if (to.data.trigger) return 'Triggers cannot have incoming connections';
  if (
    from.data.step === 'Condition'
      ? !['true', 'false'].includes(e.sourceHandle ?? '')
      : e.sourceHandle !== null
  )
    return 'Invalid output';
  if (
    g.edges.some(
      (a) => a.source === e.source && a.target === e.target && a.sourceHandle === e.sourceHandle,
    )
  )
    return 'Already connected';
  if (reach(e.target, g.edges).has(e.source)) return 'This connection would create a cycle';
  return '';
}
export function check(g: Graph) {
  const parsed = schema.safeParse(g);
  if (!parsed.success) return 'Invalid workflow: ' + parsed.error.issues[0]?.message;
  if (new Set(g.edges.map((e) => e.id)).size !== g.edges.length) return 'Duplicate edge ID';
  const triggers = g.nodes.filter((n) => n.data.trigger);
  if (triggers.length !== 1) return 'Use exactly one trigger';
  if (new Set(g.nodes.map((n) => n.id)).size !== g.nodes.length) return 'Duplicate step ID';
  const prior: Graph = { ...g, edges: [] };
  for (const e of g.edges) {
    const issue = problem(prior, e);
    if (issue) return issue;
    prior.edges.push(e);
  }
  const seen = reach(triggers[0]!.id, g.edges);
  const missing = g.nodes.find((n) => !seen.has(n.id));
  if (missing) return 'Connect ' + missing.data.label + ' to the trigger path';
  for (const n of g.nodes)
    if (
      n.data.step === 'Condition' &&
      ['true', 'false'].some((p) => !g.edges.some((e) => e.source === n.id && e.sourceHandle === p))
    )
      return 'Connect both condition outputs';
  return '';
}

export type Result = {
  id: string;
  label: string;
  state: 'Succeeded' | 'Failed' | 'Skipped' | 'Blocked';
  input?: unknown;
  output?: unknown;
  note?: string;
  branch?: string;
  simulated?: boolean;
};
function lookup(value: unknown, path: string) {
  for (const key of path.split('.')) {
    if (!key || ['constructor', 'prototype', '__proto__'].includes(key))
      throw Error('Unsafe or empty field path');
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, key))
      throw Error('Missing field: ' + path);
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}
function depth(value: unknown, level = 0) {
  if (level > 32) throw Error('Maximum JSON depth is 32');
  if (typeof value === 'number' && !Number.isFinite(value)) throw Error('Use finite numbers');
  if (value && typeof value === 'object')
    for (const child of Object.values(value)) depth(child, level + 1);
}
export function run(graph: Graph, raw: string): Result[] {
  const issue = check(graph);
  if (issue) throw Error(issue);
  if (raw.length > 16000) throw Error('Limit sample input to 16,000 characters');
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw Error('Enter valid JSON for the trigger input');
  }
  depth(payload);
  const done = new Map<string, Result>();
  let budget = 500000;
  while (done.size < graph.nodes.length) {
    const before = done.size;
    for (const { id, data } of graph.nodes) {
      if (done.has(id)) continue;
      const incoming = graph.edges.filter((e) => e.target === id);
      if (incoming.some((e) => !done.has(e.source))) continue;
      const active = incoming
        .filter((e) => {
          const parent = done.get(e.source)!;
          return parent.state !== 'Skipped' && (!parent.branch || parent.branch === e.sourceHandle);
        })
        .map((e) => done.get(e.source)!);
      const base = { id, label: data.label };
      if (!data.trigger && !active.length) {
        done.set(id, { ...base, state: 'Skipped', note: 'Inactive branch' });
        continue;
      }
      if (active.some((p) => p.state !== 'Succeeded')) {
        done.set(id, { ...base, state: 'Blocked', note: 'An upstream step failed' });
        continue;
      }
      const input = data.trigger
        ? payload
        : active.length === 1
          ? active[0]!.output
          : active.map((p) => p.output);
      try {
        budget -= JSON.stringify(input).length;
        if (budget < 0) throw Error('Combined preview size exceeded');
        const result: Result = { ...base, input, output: input, state: 'Succeeded' };
        if (data.step === 'Condition') {
          const condition = lookup(input, data.path ?? 'approved');
          if (typeof condition !== 'boolean') throw Error('Condition requires a boolean');
          result.branch = String(condition);
          result.note = 'Selected ' + result.branch + ' branch';
        } else if (data.step === 'Map') {
          result.output = lookup(input, data.path ?? 'message');
        } else if (data.step !== 'Manual') {
          result.simulated = true;
          result.note = 'Simulated ' + data.step + ' · Input passed through unchanged';
        }
        done.set(id, result);
      } catch (error) {
        done.set(id, {
          ...base,
          state: 'Failed',
          ...(budget >= 0 ? { input } : {}),
          note: error instanceof Error ? error.message : 'Step failed',
        });
      }
    }
    if (done.size === before) throw Error('Cannot resolve dependencies');
  }
  return [...done.values()];
}
