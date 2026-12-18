import { safeKey, upstream, mappingIssue } from '@workflow/engine';
import type { Graph, Block, Mapping } from '@workflow/contracts';
export function paths(value: unknown) {
  const fields: string[] = [];
  function walk(v: unknown, prefix: string, level: number) {
    if (!v || typeof v !== 'object' || level > 32) return;
    for (const [key, child] of Object.entries(v)) {
      if (fields.length >= 100) return;
      const path = prefix + key;
      if (!safeKey(key) || path.length > 128) continue;
      fields.push(path);
      walk(child, path + '.', level + 1);
    }
  }
  walk(value, '', 1);
  return fields;
}
export default function MapFields({
  graph,
  node,
  sample,
  observed,
  change,
}: {
  graph: Graph;
  node: Block;
  sample: string;
  observed: Map<string, string[]>;
  change: (data: Partial<Block['data']>, field: string) => void;
}) {
  const { fields, path, sourceId } = node.data;
  const rows = fields ?? [{ key: 'value', sourceId, path: path ?? 'message' }];
  const sources = upstream(graph, node.id);
  const parents = graph.edges.filter((e) => e.target === node.id);
  const issue = mappingIssue(graph, node.id);
  function suggestions(source?: Block): string[] {
    if (!source) return [];
    if (source.data.trigger) {
      try {
        return sample.length <= 16000 ? paths(JSON.parse(sample)) : [];
      } catch {
        return [];
      }
    }
    if (source.data.fields) return source.data.fields.map((f) => f.key).filter(safeKey);
    if (source.data.http?.mode === 'fixture')
      return [
        'status',
        'body',
        'body.order',
        'body.order.total',
        'body.message',
        'body.method',
        'body.language',
        'body.received',
      ];
    return observed.get(source.id) ?? [];
  }
  return (
    <>
      <label>
        Map output
        <select
          value={fields ? 'object' : 'single'}
          onChange={(e) =>
            change(
              e.target.value === 'object'
                ? { fields: rows, path: undefined, sourceId: undefined }
                : { fields: undefined, path: rows[0]!.path, sourceId: rows[0]!.sourceId },
              'mode',
            )
          }
        >
          <option value="single">Single value</option>
          <option value="object">Named fields</option>
        </select>
      </label>
      {fields && fields.length > 1 && (
        <p>Switching to a single value keeps the first field. Undo restores the rest.</p>
      )}
      {rows.map((row, i) => {
        const update = (patch: Partial<Mapping>, field: string) =>
          change(
            fields ? { fields: rows.map((r, j) => (i === j ? { ...r, ...patch } : r)) } : patch,
            'mapping-' + i + '-' + field,
          );
        const missing = row.sourceId !== undefined && !sources.some((n) => n.id === row.sourceId);
        const source = sources.find(
          (n) => n.id === (row.sourceId ?? (parents.length === 1 ? parents[0]?.source : undefined)),
        );
        const options = suggestions(source);
        return (
          <div className="mapping" key={i}>
            {fields && (
              <label>
                Output name
                <input
                  maxLength={48}
                  value={row.key}
                  onChange={(e) => update({ key: e.target.value }, 'name')}
                />
              </label>
            )}
            <label>
              Source step
              <select
                value={row.sourceId ?? ''}
                onChange={(e) =>
                  update({ sourceId: e.target.value || undefined, path: '' }, 'source')
                }
              >
                <option value="">Current input</option>
                {missing && (
                  <option value={row.sourceId} disabled>
                    Disconnected source
                  </option>
                )}
                {sources.map((n) => (
                  <option key={n.id} value={n.id}>
                    {graph.nodes.indexOf(n) + 1}. {n.data.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Choose field
              <select
                value={row.path ? (options.includes(row.path) ? 'p:' + row.path : 'custom') : 'all'}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === 'custom') {
                    document.getElementById('map-path-' + i)?.focus();
                    return;
                  }
                  update({ path: v === 'all' ? '' : v.slice(2) }, 'pick');
                }}
              >
                <option value="all">Entire output</option>
                {options.map((p) => (
                  <option value={'p:' + p} key={p}>
                    {p}
                  </option>
                ))}
                <option value="custom">Custom path</option>
              </select>
            </label>
            <label>
              Field path
              <input
                id={'map-path-' + i}
                placeholder="Entire output"
                value={row.path}
                maxLength={128}
                onChange={(e) => update({ path: e.target.value }, 'path')}
              />
            </label>
            {fields && fields.length > 1 && (
              <button
                type="button"
                onClick={() => change({ fields: fields.filter((_, j) => i !== j) }, 'remove')}
              >
                Remove field
              </button>
            )}
          </div>
        );
      })}
      {fields && fields.length < 12 && (
        <button
          type="button"
          className="add-field"
          onClick={() =>
            change({ fields: [...fields, { key: 'field' + (fields.length + 1), path: '' }] }, 'add')
          }
        >
          + Add field
        </button>
      )}
      <p>
        Suggestions use sample input, local examples or the last test. Clear the path to keep the
        entire output.
      </p>
      {issue && <p role="alert">{issue}</p>}
    </>
  );
}
