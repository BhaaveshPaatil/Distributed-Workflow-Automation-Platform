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
