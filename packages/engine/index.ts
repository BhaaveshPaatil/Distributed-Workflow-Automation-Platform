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
export function configurationIssue(data: Graph['nodes'][number]['data']) {
  if (!data.label.trim()) return 'Enter a step label';
  if (data.step !== 'Condition' && data.step !== 'Map') return '';
  if (
    data.path !== undefined &&
    data.path
      .split('.')
      .some((k) => !k.trim() || ['constructor', '__proto__', 'prototype'].includes(k))
  )
    return 'Unsafe or empty field path. Use a path like order.total';
  if (data.step === 'Condition' && data.operator && data.operator !== 'boolean') {
    if (!data.compare?.trim()) return 'Enter a comparison value';
    if (data.operator !== 'equals' && !Number.isFinite(Number(data.compare)))
      return 'Enter a finite number';
  }
  return '';
}
export function check(g: Graph) {
  for (const n of g.nodes) {
    const issue = configurationIssue(n.data);
    if (issue) return (n.data.label || n.data.step) + ': ' + issue;
  }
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
export function prepare(graph: Graph, raw: string) {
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
  return { payload, results: [] as Result[], budget: 500000 };
}
export type Checkpoint = ReturnType<typeof prepare>;
export function activeEdge(parent: Result, edge: Link) {
  return parent.state !== 'Skipped' && (!parent.branch || parent.branch === edge.sourceHandle);
}
export function ready(graph: Graph, results: Result[]) {
  const done = new Map(results.map((r) => [r.id, r]));
  return graph.nodes
    .filter(
      (n) => !done.has(n.id) && graph.edges.every((e) => e.target !== n.id || done.has(e.source)),
    )
    .map((n) => {
      const parents = graph.edges
        .filter((e) => e.target === n.id && activeEdge(done.get(e.source)!, e))
        .map((e) => done.get(e.source)!);
      const state =
        !n.data.trigger && !parents.length
          ? 'Skipped'
          : parents.some((p) => p.state !== 'Succeeded')
            ? 'Blocked'
            : 'Queued';
      return { node: n, parents, state } as const;
    });
}
export function advance(
  graph: Graph,
  prior: Checkpoint,
  id: string,
  exhausted = false,
): Checkpoint {
  const current = ready(graph, prior.results).find((t) => t.node.id === id);
  if (!current) throw Error('Step is not ready');
  const {
    node: { data },
    parents,
    state,
  } = current;
  const base = { id, label: data.label };
  let budget = prior.budget;
  function finish(result: Result) {
    return { ...prior, budget, results: [...prior.results, result] };
  }
  if (state !== 'Queued')
    return finish({
      ...base,
      state,
      note: state === 'Blocked' ? 'An upstream step failed' : 'Inactive branch',
    });
  if (exhausted) return finish({ ...base, state: 'Failed', note: 'Worker recovery limit reached' });
  const input = data.trigger
    ? prior.payload
    : parents.length === 1
      ? parents[0]!.output
      : parents.map((p) => p.output);
  try {
    budget -= JSON.stringify(input).length;
    if (budget < 0) throw Error('Combined preview size exceeded');
    const result: Result = { ...base, input, output: input, state: 'Succeeded' };
    if (data.step === 'Condition') {
      const condition = lookup(input, data.path ?? 'approved');
      let match: boolean;
      switch (data.operator) {
        case 'equals':
          if (typeof condition !== 'string') throw Error('Condition requires text');
          match = condition === data.compare;
          break;
        case 'greater':
        case 'less':
          if (typeof condition !== 'number') throw Error('Condition requires a number');
          match =
            data.operator === 'greater'
              ? condition > Number(data.compare)
              : condition < Number(data.compare);
          break;
        default:
          if (typeof condition !== 'boolean') throw Error('Condition requires a boolean');
          match = condition;
      }
      result.branch = String(match);
      result.note = 'Selected ' + result.branch + ' branch';
    } else if (data.step === 'Map') result.output = lookup(input, data.path ?? 'message');
    else if (data.step !== 'Manual') {
      result.simulated = true;
      result.note = 'Simulated ' + data.step + ' - Input passed through unchanged';
    }
    return finish(result);
  } catch (error) {
    return finish({
      ...base,
      state: 'Failed',
      ...(budget >= 0 ? { input } : {}),
      note: error instanceof Error ? error.message : 'Step failed',
    });
  }
}
export function run(graph: Graph, raw: string): Result[] {
  let prior = prepare(graph, raw);
  while (prior.results.length < graph.nodes.length) {
    const next = ready(graph, prior.results)[0];
    if (!next) throw Error('Cannot resolve dependencies');
    prior = advance(graph, prior, next.node.id);
  }
  return prior.results;
}
