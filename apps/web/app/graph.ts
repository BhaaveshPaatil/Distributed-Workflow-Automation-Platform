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
