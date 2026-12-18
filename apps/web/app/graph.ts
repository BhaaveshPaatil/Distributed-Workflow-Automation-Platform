import { defaultHttp } from '@workflow/contracts';
import type { Step, Graph } from '@workflow/contracts';
export type { Block, Graph, Link } from '@workflow/contracts';
export { check, problem } from '@workflow/engine';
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

export const orderExample: Graph = {
  version: 1,
  nodes: [
    { id: 'n0', position: { x: 0, y: 0 }, data: { step: 'Manual', trigger: true, label: 'Start' } },
    {
      id: 'n1',
      position: { x: 270, y: 0 },
      data: {
        step: 'Condition',
        trigger: false,
        label: 'Order over 50',
        path: 'order.total',
        operator: 'greater',
        compare: '50',
      },
    },
    {
      id: 'n2',
      position: { x: 540, y: -105 },
      data: { step: 'Map', trigger: false, label: 'Priority', path: 'message' },
    },
    {
      id: 'n3',
      position: { x: 540, y: 105 },
      data: { step: 'Map', trigger: false, label: 'Standard', path: 'message' },
    },
  ],
  edges: [
    { id: 'e0', source: 'n0', target: 'n1', sourceHandle: null },
    { id: 'e1', source: 'n1', target: 'n2', sourceHandle: 'true' },
    { id: 'e2', source: 'n1', target: 'n3', sourceHandle: 'false' },
  ],
};

export function httpExample() {
  const g = linear(['Manual', 'HTTP', 'Map']);
  g.nodes[1]!.data.http = defaultHttp;
  g.nodes[1]!.data.label = 'Fetch sample order';
  g.nodes[2]!.data.path = 'body.order.total';
  g.nodes[2]!.data.label = 'Order total';
  return g;
}

export function summaryExample() {
  const g = httpExample();
  g.nodes[2]!.data = {
    step: 'Map',
    trigger: false,
    label: 'Order summary',
    fields: [
      { key: 'message', sourceId: '0', path: 'message' },
      { key: 'total', sourceId: '1', path: 'body.order.total' },
    ],
  };
  return g;
}

export function parallelExample(): Graph {
  const graph = linear(['Manual', 'Map', 'Map', 'Map', 'Map', 'Map']);
  const settings = [
    ['Read message', 'message'],
    ['Read total', 'order.total'],
    ['Message output', ''],
    ['Total output', ''],
    ['Combine results', ''],
  ] as const;
  settings.forEach(([label, path], i) => {
    const n = graph.nodes[i + 1]!;
    n.data = { ...n.data, label, path };
    n.position = {
      x: i === 4 ? 780 : i < 2 ? 260 : 520,
      y: i === 4 ? 0 : i % 2 === 0 ? -105 : 105,
    };
  });
  graph.edges = ['01', '02', '13', '24', '35', '45'].map((pair) => ({
    id: 'e' + pair,
    source: pair[0]!,
    target: pair[1]!,
    sourceHandle: null,
  }));
  return graph;
}
