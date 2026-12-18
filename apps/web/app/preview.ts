import { advance, prepare, ready, upstream, type Result } from '@workflow/engine';
import { orderFixture, type Graph, type HttpOutcome } from '@workflow/contracts';

// Only evaluate the selected step and its ancestors. There is no worker or transport in this path.
export function previewStep(graph: Graph, id: string, raw: string): Result {
  const target = graph.nodes.find((n) => n.id === id);
  const label = target?.data.label ?? 'Map';
  try {
    if (
      target?.data.step !== 'Map' &&
      target?.data.step !== 'Condition' &&
      target?.data.step !== 'Telegram'
    )
      throw Error('Select a Map, Condition or Telegram step');
    const required = new Set(upstream(graph, id).map((n) => n.id));
    required.add(id);
    let state = prepare(graph, raw);
    while (state.results.length < required.size) {
      const next = ready(graph, state.results).find((r) => required.has(r.node.id));
      if (!next) break;
      const { node, parents } = next;
      const config = node.data.http;
      let outcome: HttpOutcome | undefined;
      if (next.state === 'Queued' && config && config.mode !== 'preview') {
        if (config.mode === 'public')
          throw Error(
            node.data.label + ' requires a live request. Use a local example to preview.',
          );
        if (config.fixture !== 'order')
          throw Error(
            node.data.label + ' uses a failure example. Select the order response to preview.',
          );
        const received =
          config.method === 'POST'
            ? parents.length === 1
              ? parents[0]!.output
              : parents.map((p) => p.output)
            : null;
        if (new TextEncoder().encode(JSON.stringify(received)).length > 16000)
          throw Error('Local POST input exceeds 16,000 bytes');
        outcome = {
          ok: true,
          status: 200,
          body: orderFixture(config.method, config.language, received),
        };
      }
      // Local previews model the message only. The worker checks any private reference at execution.
      state = advance(graph, state, node.id, false, outcome, true);
      const result = state.results.at(-1)!;
      if (node.id === id) return result;
      if (result.state === 'Failed') throw Error(result.label + ' - ' + result.note);
    }
    throw Error('Connect this step to a trigger');
  } catch (error) {
    return {
      id,
      label,
      state: 'Failed',
      note: error instanceof Error ? error.message : 'Preview unavailable',
    };
  }
}
export function displayJson(value: unknown) {
  const text = JSON.stringify(value, null, 2) ?? '';
  return text.length > 4000 ? text.slice(0, 4000) + '… (preview shortened)' : text;
}

export function branchRoute(graph: Graph, result?: Result) {
  if (result?.state !== 'Succeeded' || !result.branch) return;
  const edges = graph.edges.filter(
    (e) => e.source === result.id && e.sourceHandle === result.branch,
  );
  const targets = edges
    .map((e) => graph.nodes.find((n) => n.id === e.target)?.data.label)
    .join(', ');
  return {
    source: result.id,
    branch: result.branch,
    targets,
    color: result.branch === 'true' ? '#087755' : '#be3156',
  };
}
