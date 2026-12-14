import type { Step } from './flow';
export type Block = {
  id: string;
  position: { x: number; y: number };
  data: { step: Step; label: string; trigger: boolean };
};
export type Link = { id: string; source: string; target: string; sourceHandle: string | null };
export type Graph = { version: 1; nodes: Block[]; edges: Link[] };
export function linear(steps: Step[]): Graph {
  const nodes = steps.map((step, i) => ({
    id: String(i),
    position: { x: i * 255, y: 0 },
    data: { step, label: step, trigger: i === 0 },
  }));
  return {
    version: 1,
    nodes,
    edges: nodes.slice(1).map((n, i) => ({
      id: 'e' + i,
      source: String(i),
      target: n.id,
      sourceHandle: nodes[i]?.data.step === 'Condition' ? 'true' : null,
    })),
  };
}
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
