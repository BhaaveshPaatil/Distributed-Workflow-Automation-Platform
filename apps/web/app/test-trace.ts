import type { Graph } from '@workflow/contracts';
import { activeEdge, type Result } from '@workflow/engine';
export type Status = { text: string; state: Result['state']; note?: string };
export function testTrace(results: Result[], total: number, edges: Graph['edges'] = []) {
  const steps = new Map<string, Status>();
  for (const { id, state, simulated, note, branch } of results) {
    const text = simulated ? 'Simulated' : branch ? state + ' · ' + branch : state;
    steps.set(id, { state, text, ...(note ? { note } : {}) });
  }
  const failures = results
    .filter((r) => r.state === 'Failed')
    .map((r) => ({ id: r.id, label: r.label }));
  const failed = failures[0];
  const byId = new Map(results.map((r) => [r.id, r]));
  const causes = new Map<string, string[]>();
  for (const result of results) {
    if (result.state !== 'Blocked') continue;
    const pending = new Set([result.id]);
    const roots = new Set<string>();
    for (const id of pending) {
      for (const edge of edges) {
        if (edge.target !== id) continue;
        const parent = byId.get(edge.source);
        if (!parent || !activeEdge(parent, edge)) continue;
        if (parent.state === 'Failed') roots.add(parent.id);
        if (parent.state === 'Blocked') pending.add(parent.id);
      }
    }
    causes.set(
      result.id,
      failures.filter((f) => roots.has(f.id)).map((f) => f.id),
    );
  }
  return {
    steps,
    failures,
    causes,
    failedId: failed?.id,
    summary:
      failures.length > 1
        ? failures.length + ' failed steps'
        : failed
          ? 'Test failed at ' + failed.label
          : 'Test passed · ' +
            results.filter((r) => r.state === 'Succeeded').length +
            ' of ' +
            total +
            ' succeeded',
  };
}
export function traceKey(graph: Graph, name: string, revision: number) {
  return JSON.stringify([
    name,
    revision,
    graph.nodes.map((n) => [n.id, n.data, n.position.x, n.position.y]),
    graph.edges.map((e) => [e.id, e.source, e.target, e.sourceHandle]),
  ]);
}
