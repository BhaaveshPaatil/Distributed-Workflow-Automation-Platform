import { schema, type Graph } from '@workflow/contracts';
import { check } from './graph';
export function template(input: unknown): Graph {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw Error('Choose a valid Relay graph in JSON format.');
  const graph = parsed.data;
  const issue = check(graph);
  if (issue) throw Error(issue);
  const ids = new Map(graph.nodes.map((n, i) => [n.id, 'node-' + i]));
  return {
    version: 1,
    nodes: graph.nodes.map(({ id, position, data }) => {
      if (Math.abs(position.x) > 100000 || Math.abs(position.y) > 100000)
        throw Error('Move the steps closer to the canvas origin.');
      if (['Manual', 'Schedule', 'Webhook'].includes(data.step) !== data.trigger)
        throw Error('Invalid trigger type.');
      return {
        id: ids.get(id)!,
        position: { x: Math.round(position.x), y: Math.round(position.y) },
        data: { step: data.step, label: data.step, trigger: data.trigger },
      };
    }),
    edges: graph.edges.map(({ source, target, sourceHandle }, i) => ({
      id: 'edge-' + i,
      source: ids.get(source)!,
      target: ids.get(target)!,
      sourceHandle,
    })),
  };
}
export function downloadTemplate(graph: Graph) {
  const file = new Blob([JSON.stringify(template(graph), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = 'relay-template.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
