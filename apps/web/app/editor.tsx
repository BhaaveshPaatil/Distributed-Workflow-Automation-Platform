import Runner from './runner';
import { useState, useRef } from 'react';
import {
  ReactFlow,
  Handle,
  Position,
  Background,
  Controls,
  MarkerType,
  type ReactFlowInstance,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/style.css';
import './editor.css';
import { ArrowLeft, Plus, Trash2, GripVertical, CheckCircle2, X, Save, Search } from 'lucide-react';
import { icons, choices, type Step, type Draft } from './flow';
import { linear, check, problem, type Block, type Graph, type Link } from './graph';

function Tile({ data, selected }: Pick<NodeProps, 'selected'> & { data: Block['data'] }) {
  return (
    <div className={'tile ' + (selected ? 'picked' : '')}>
      {!data.trigger && <Handle type="target" position={Position.Left} />}
      <div className="appicon">{icons[data.step]}</div>
      <div>
        <small>{data.trigger ? 'Trigger' : data.step === 'Condition' ? 'Logic' : 'Action'}</small>
        <strong>{data.label}</strong>
      </div>
      {data.step === 'Condition' ? (
        ['true', 'false'].map((port, i) => (
          <Handle
            key={port}
            id={port}
            type="source"
            position={Position.Right}
            style={{ top: i ? '75%' : '25%', background: i ? '#e55672' : '#11a879' }}
            title={port}
          />
        ))
      ) : (
        <Handle type="source" position={Position.Right} />
      )}
    </div>
  );
}
const nodeTypes = { relay: Tile };
const triggers: Step[] = ['Manual', 'Schedule', 'Webhook'];
const uid = () => crypto.randomUUID();
export default function Editor({
  draft,
  save,
  close,
}: {
  draft: Draft;
  save: (d: Draft) => Promise<string>;
  close: () => void;
}) {
  const [graph, set] = useState<Graph>(() => draft.graph ?? linear(draft.steps)),
    [name, rename] = useState(draft.name),
    [query, search] = useState(''),
    [notice, tell] = useState(''),
    [panel, palette] = useState(true),
    [dirty, mark] = useState(false);
  const api = useRef<ReactFlowInstance<Block, Link> | null>(null);
  const { nodes, edges } = graph;
  const selected = nodes.find((n) => 'selected' in n && n.selected);
  const link = edges.find((e) => 'selected' in e && e.selected);
  function change(patch: Partial<Graph>, edited = true) {
    set((old) => ({ ...old, ...patch }));
    if (edited) {
      mark(true);
      tell('');
    }
  }
  function add(step: Step, point?: { x: number; y: number }) {
    if (triggers.includes(step)) {
      tell('Select the trigger on the canvas to change its type.');
      return;
    }
    const last = nodes[nodes.length - 1];
    const position = point ?? { x: (last?.position.x ?? 0) + 255, y: last?.position.y ?? 0 };
    const node = { id: uid(), position, data: { step, label: step, trigger: false } };
    change({ nodes: [...nodes, node] });
    if (!point)
      requestAnimationFrame(() =>
        api.current?.fitView({ padding: 0.2, duration: 300, maxZoom: 1.1 }),
      );
    tell('Connect the new step using the dots on its sides.');
  }
  async function commit() {
    if (!name.trim()) {
      tell('Name your workflow before saving.');
      return;
    }
    const clean: Graph = {
      version: 1,
      nodes: nodes.map(({ id, data, position }) => ({ id, data, position })),
      edges: edges.map(({ source, target, id, sourceHandle }) => ({
        source,
        target,
        id,
        sourceHandle,
      })),
    };
    const error = await save({
      ...draft,
      name: name.trim(),
      time: Date.now(),
      steps: nodes.map((n) => n.data.step),
      graph: clean,
    });
    if (error) tell(error);
    else {
      mark(false);
      tell('Draft saved to PostgreSQL');
    }
  }
  function update(step: Step, label: string) {
    if (!selected) return;
    change({
      nodes: nodes.map((n) =>
        n.id !== selected.id
          ? n
          : {
              ...n,
              data:
                step === n.data.step
                  ? { ...n.data, label }
                  : { step, label, trigger: n.data.trigger },
            },
      ),
      edges:
        step === selected.data.step
          ? edges
          : edges.filter(
              (e) => e.source !== selected.id || ![step, selected.data.step].includes('Condition'),
            ),
    });
  }
  return (
    <div className="studio">
      <div className="bar">
        <button
          aria-label="Back to workflows"
          onClick={() => {
            if (!dirty || confirm('Discard unsaved changes?')) close();
          }}
        >
          <ArrowLeft />
        </button>
        <input
          aria-label="Workflow name"
          placeholder="Untitled workflow"
          maxLength={80}
          value={name}
          onChange={(e) => {
            rename(e.target.value);
            mark(true);
            tell('');
          }}
        />
        <span className="badge">{dirty ? 'Unsaved' : 'Draft'}</span>
        <button
          className="validate"
          title="Check connections"
          onClick={() => tell(check(graph) || 'Graph valid · All steps connected')}
        >
          <CheckCircle2 />
          <span>Validate</span>
        </button>
        <button className="primary" onClick={commit}>
          <Save />
          Save draft
        </button>
        <Runner graph={graph} id={draft.id} saved={draft.revision > 0 && !dirty} />{' '}
      </div>
      <div
        className="canvas"
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDrop={(e) => {
          e.preventDefault();
          const s = e.dataTransfer.getData('application/relay') as Step;
          if (choices.includes(s))
            add(s, api.current?.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
        }}
      >
        <ReactFlow<Block, Link>
          nodes={nodes.map((n) => ({ ...n, type: 'relay', deletable: !n.data.trigger }))}
          edges={edges.map((e) => ({ ...e, label: e.sourceHandle ?? '' }))}
          forceColorMode="light"
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ maxZoom: 1.1, padding: 0.2 }}
          onInit={(r) => {
            api.current = r;
          }}
          onNodesChange={(changes) => {
            change(
              { nodes: changes.applyTo(nodes) },
              changes.toArray().some((c) => c.type === 'remove' || c.type === 'position'),
            );
          }}
          onEdgesChange={(changes) =>
            change(
              { edges: changes.applyTo(edges) },
              changes.toArray().some((c) => c.type === 'remove'),
            )
          }
          onConnect={(c) => {
            const e = { ...c, id: uid(), sourceHandle: c.sourceHandle ?? null };
            const issue = problem(graph, e);
            if (issue) tell(issue);
            else change({ edges: [...edges, e] });
          }}
          defaultEdgeOptions={{
            style: { stroke: '#896bea', strokeWidth: 2 },
            markerEnd: { type: MarkerType.ArrowClosed, color: '#896bea' },
          }}
          deleteKeyCode={['Backspace', 'Delete']}
        >
          <Background gap={18} size={1.2} color="#d8d7e6" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      {panel ? (
        <section className="library">
          <div className="row">
            <strong>Steps</strong>
            <button title="Hide steps" onClick={() => palette(false)}>
              <X />
            </button>
          </div>
          <label>
            <Search />
            <input
              placeholder="Search steps"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {choices
            .filter((s) => !triggers.includes(s) && s.toLowerCase().includes(query.toLowerCase()))
            .map((s) => (
              <button
                key={s}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/relay', s);
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => add(s)}
              >
                <GripVertical />
                <span className="appicon">{icons[s]}</span>
                {s}
              </button>
            ))}
          <p>Drag a step onto the canvas or click to add. Select a step to edit it.</p>
        </section>
      ) : (
        <button className="showSteps" onClick={() => palette(true)}>
          <Plus />
          Steps
        </button>
      )}
      {(selected || link) && (
        <section className="properties">
          <div className="row">
            <strong>{selected ? 'Step settings' : 'Connection'}</strong>
            <button
              title="Close settings"
              onClick={() =>
                change(
                  {
                    nodes: nodes.map((n) => ({ ...n, selected: false })),
                    edges: edges.map((e) => ({ ...e, selected: false })),
                  },
                  false,
                )
              }
            >
              <X />
            </button>
          </div>
          {selected && (
            <>
              <label>
                Label
                <input
                  maxLength={48}
                  value={selected.data.label}
                  onChange={(e) => update(selected.data.step, e.target.value)}
                />
              </label>
              <label>
                {selected.data.trigger ? 'Trigger' : 'Step type'}
                <select
                  value={selected.data.step}
                  onChange={(e) => update(e.target.value as Step, e.target.value)}
                >
                  {choices
                    .filter(
                      (s) =>
                        s === selected.data.step || triggers.includes(s) === selected.data.trigger,
                    )
                    .map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                </select>
              </label>
              {['Map', 'Condition'].includes(selected.data.step) && (
                <label>
                  {selected.data.step === 'Map' ? 'Extract field' : 'Boolean field'}
                  <input
                    maxLength={128}
                    value={
                      selected.data.path ?? (selected.data.step === 'Map' ? 'message' : 'approved')
                    }
                    onChange={(e) =>
                      change({
                        nodes: nodes.map((n) =>
                          n === selected ? { ...n, data: { ...n.data, path: e.target.value } } : n,
                        ),
                      })
                    }
                  />
                  <p>Use a dotted input path such as order.paid.</p>
                </label>
              )}
              {selected.data.step === 'Condition' && <p>Green is true. Pink is false.</p>}
            </>
          )}
          {!selected?.data.trigger && (
            <button
              className="remove"
              onClick={() =>
                change({
                  nodes: nodes.filter((n) => n !== selected),
                  edges: edges.filter((e) =>
                    selected ? e.source !== selected.id && e.target !== selected.id : e !== link,
                  ),
                })
              }
            >
              <Trash2 />
              Remove {selected ? 'step' : 'connection'}
            </button>
          )}
        </section>
      )}
      <div role="status" className="notice">
        {notice || 'Local draft · Test mode'}
      </div>
    </div>
  );
}
