import { Undo2, Redo2 } from 'lucide-react';
import { configurationIssue } from '@workflow/engine';
import { begin, signature, edit, travel } from './edits';
import Versions from './versions';
import Runner from './runner';
import { useState, useRef, useEffect } from 'react';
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
  const [history, record] = useState(() =>
    begin({ graph: draft.graph ?? linear(draft.steps), name: draft.name }),
  );
  const { graph, name } = history.now;
  const [saved, baseline] = useState(() => signature(history.now));
  const dirty = signature(history.now) !== saved;
  const drag = useRef('');
  const [query, search] = useState(''),
    [notice, tell] = useState(''),
    [panel, palette] = useState(() => !window.matchMedia('(max-width: 759px)').matches),
    [saving, pending] = useState(false);
  const api = useRef<ReactFlowInstance<Block, Link> | null>(null);
  useEffect(() => {
    if (!dirty) return;
    const leave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', leave);
    return () => window.removeEventListener('beforeunload', leave);
  }, [dirty]);
  const { nodes, edges } = graph;
  const selected = nodes.find((n) => 'selected' in n && n.selected);
  const link = edges.find((e) => 'selected' in e && e.selected);
  function change(patch: Partial<Graph>, edited = true, group = '', title?: string) {
    const at = Date.now();
    record((h) => edit(h, patch, title, group, at));
    if (edited) tell('');
  }
  function move(back: boolean) {
    record((h) => travel(h, back));
    tell('');
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        document.querySelector('dialog[open]') ||
        (e.target instanceof HTMLElement &&
          e.target.closest('input,textarea,select,[contenteditable]'))
      )
        return;
      const key = e.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      e.preventDefault();
      move(key === 'z' && !e.shiftKey);
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, []);
  function configure(values: Partial<Block['data']>, field: string) {
    if (selected)
      change(
        {
          nodes: nodes.map((n) => (n === selected ? { ...n, data: { ...n.data, ...values } } : n)),
        },
        true,
        'field:' + selected.id + ':' + field,
      );
  }
  function validate() {
    const issue = check(graph);
    tell(issue || 'Graph valid - All steps connected');
    if (!issue) return;
    const target =
      nodes.find((n) => configurationIssue(n.data)) ??
      nodes.find((n) => !n.data.trigger && !edges.some((e) => e.target === n.id)) ??
      nodes.find(
        (n) =>
          n.data.step === 'Condition' &&
          ['true', 'false'].some(
            (p) => !edges.some((e) => e.source === n.id && e.sourceHandle === p),
          ),
      );
    if (target) {
      change(
        {
          nodes: nodes.map((n) => ({ ...n, selected: n === target })),
          edges: edges.map((e) => ({ ...e, selected: false })),
        },
        false,
      );
      void api.current?.setCenter(target.position.x + 80, target.position.y + 30, {
        zoom: 1,
        duration: 220,
      });
    }
  }
  function add(step: Step, point?: { x: number; y: number }) {
    if (nodes.length >= 50) {
      tell('Workflow limit reached (50 steps).');
      return;
    }
    if (triggers.includes(step)) {
      tell('Select the trigger on the canvas to change its type.');
      return;
    }
    const last = nodes[nodes.length - 1];
    const position = point ?? { x: (last?.position.x ?? 0) + 255, y: last?.position.y ?? 0 };
    const node = { id: uid(), position, data: { step, label: step, trigger: false } };
    if (window.matchMedia('(max-width: 759px)').matches) palette(false);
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
    if (nodes.some((n) => !n.data.label.trim())) {
      validate();
      return;
    }
    record((h) => ({ ...h, group: '' }));
    pending(true);
    const error = await save({
      ...draft,
      name: name.trim(),
      time: Date.now(),
      steps: nodes.map((n) => n.data.step),
      graph: clean,
    });
    pending(false);
    if (error) tell(error);
    else {
      baseline(signature(history.now));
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
            change({}, true, 'name', e.target.value);
          }}
        />
        <div className="editActions">
          <button
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            disabled={!history.past.length}
            onClick={() => move(true)}
          >
            <Undo2 />
          </button>
          <button
            aria-label="Redo"
            title="Redo (Ctrl+Y)"
            disabled={!history.future.length}
            onClick={() => move(false)}
          >
            <Redo2 />
          </button>
        </div>
        <span className="badge">{dirty ? 'Unsaved' : 'Draft'}</span>
        <button className="validate" title="Check connections" onClick={validate}>
          <CheckCircle2 />
          <span>Validate</span>
        </button>
        <button className="primary" disabled={saving} onClick={commit}>
          <Save />
          Save draft
        </button>
        <Versions
          id={draft.id}
          revision={draft.revision}
          dirty={dirty}
          restore={(item) => {
            change(item.graph, true, '', item.name);
            tell('Restored to editor. Save to keep these changes.');
            requestAnimationFrame(() => api.current?.fitView({ padding: 0.2 }));
          }}
        />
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
          minZoom={0.12}
          fitView
          fitViewOptions={{ maxZoom: 1.1, padding: 0.2 }}
          onInit={(r) => {
            api.current = r;
          }}
          onNodeDragStart={() => {
            drag.current = 'drag:' + uid();
          }}
          onNodeDragStop={() => {
            drag.current = '';
          }}
          onNodesChange={(changes) => {
            change(
              { nodes: changes.applyTo(nodes) },
              changes.toArray().some((c) => c.type === 'remove' || c.type === 'position'),
              changes.toArray().some((c) => c.type === 'remove')
                ? 'remove'
                : drag.current || 'position',
            );
          }}
          onEdgesChange={(changes) =>
            change(
              { edges: changes.applyTo(edges) },
              changes.toArray().some((c) => c.type === 'remove'),
              'remove',
            )
          }
          onConnect={(c) => {
            if (edges.length >= 200) {
              tell('Workflow limit reached (200 connections).');
              return;
            }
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
                  onChange={(e) => configure({ label: e.target.value }, 'label')}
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
                  {selected.data.step === 'Map' ? 'Extract field' : 'Input field'}
                  <input
                    maxLength={128}
                    value={
                      selected.data.path ?? (selected.data.step === 'Map' ? 'message' : 'approved')
                    }
                    onChange={(e) => configure({ path: e.target.value }, 'path')}
                  />
                  <p>Use a dotted input path such as order.paid.</p>
                </label>
              )}
              {selected.data.step === 'Condition' && (
                <>
                  <label>
                    Comparison
                    <select
                      value={selected.data.operator ?? 'boolean'}
                      onChange={(e) =>
                        configure(
                          {
                            operator: e.target.value as NonNullable<Block['data']['operator']>,
                            compare: '',
                          },
                          'operator',
                        )
                      }
                    >
                      <option value="boolean">Is true</option>
                      <option value="equals">Text equals</option>
                      <option value="greater">Number greater than</option>
                      <option value="less">Number less than</option>
                    </select>
                  </label>
                  {selected.data.operator && selected.data.operator !== 'boolean' && (
                    <label>
                      Compare with
                      <input
                        maxLength={128}
                        value={selected.data.compare ?? ''}
                        onChange={(e) => configure({ compare: e.target.value }, 'compare')}
                      />
                    </label>
                  )}
                  <p>Green is true. Pink is false. Connect both outputs.</p>
                </>
              )}
              {configurationIssue(selected.data) && (
                <p role="alert">{configurationIssue(selected.data)}</p>
              )}
              {!['Condition', 'Manual', 'Map'].includes(selected.data.step) && (
                <p>Simulation only. This step passes input through unchanged.</p>
              )}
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
