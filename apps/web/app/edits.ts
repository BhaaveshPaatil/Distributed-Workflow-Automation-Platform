import type { Graph } from './graph';
export type DocumentState = { name: string; graph: Graph };
export function signature(doc: DocumentState) {
  return JSON.stringify([
    doc.name,
    doc.graph.nodes.map((n) => [n.id, n.position.x, n.position.y, n.data]),
    doc.graph.edges.map((e) => [e.id, e.source, e.target, e.sourceHandle]),
  ]);
}
export function begin(now: DocumentState) {
  return { now, past: [] as DocumentState[], future: [] as DocumentState[], group: '', at: 0 };
}
type History = ReturnType<typeof begin>;
export function edit(h: History, patch: Partial<Graph>, name = h.now.name, group = '', at = 0) {
  const now = { name, graph: { ...h.now.graph, ...patch } };
  if (signature(now) === signature(h.now)) return { ...h, now };
  const merge = group && group === h.group && (group.startsWith('drag:') || at - h.at < 650);
  return { now, past: merge ? h.past : [...h.past.slice(-49), h.now], future: [], group, at };
}
export function travel(h: History, back: boolean): History {
  const source = back ? h.past : h.future;
  const now = source.at(-1);
  if (!now) return h;
  return {
    ...begin(now),
    past: back ? source.slice(0, -1) : [...h.past, h.now],
    future: back ? [...h.future, h.now] : source.slice(0, -1),
  };
}
