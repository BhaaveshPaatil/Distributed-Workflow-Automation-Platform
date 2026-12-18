import TelegramBar from './telegram-bar';
import TelegramFields from './telegram-fields';
import { canAutosave, deferSave } from './autosave';
import { advice } from './run-details';
import { createContext, useContext } from 'react';
import { testTrace, traceKey, type Status } from './test-trace';
import { StepPreview } from './step-preview';
import { previewStep, branchRoute } from './preview';
import { defaultHttp } from '@workflow/contracts';
import HttpFields from './http-fields';
import { Undo2, Redo2 } from 'lucide-react';
import { configurationIssue } from '@workflow/engine';
import { begin, signature, edit, travel } from './edits';
import Versions from './versions';
import MapFields from './map-fields';
import { mappingIssue } from '@workflow/engine';
import Runner, { sample } from './runner';
import { useMemo, useState, useRef, useEffect } from 'react';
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

const TestSteps = createContext<Map<string, Status> | undefined>(undefined);
function Tile({
  id,
  data,
  selected,
}: Pick<NodeProps, 'id' | 'selected'> & { data: Block['data'] }) {
  const result = useContext(TestSteps)?.get(id);
  return (
    <div className={'tile ' + (selected ? 'picked' : '')}>
      {!data.trigger && <Handle type="target" position={Position.Left} />}
      <div className="appicon">{icons[data.step]}</div>
      <div>
        <small>{data.trigger ? 'Trigger' : data.step === 'Condition' ? 'Logic' : 'Action'}</small>
        <strong>{data.label}</strong>
        {result && (
          <span className={'test-tag ' + result.state} title={result.note}>
            {result.text}
          </span>
        )}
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
  privateWorkspace,
  save,
  close,
}: {
  draft: Draft;
  privateWorkspace: boolean;
  save: (d: Draft) => Promise<string>;
  close: () => void;
}) {
  const [history, record] = useState(() =>
    begin({ graph: draft.graph ?? linear(draft.steps), name: draft.name }),
  );
  const { graph, name } = history.now;
  const botNode =
    privateWorkspace &&
    graph.nodes.filter((n) => n.data.step === 'Telegram').length === 1 &&
    graph.nodes.every((n) => ['Manual', 'Schedule', 'Telegram', 'Map'].includes(n.data.step))
      ? graph.nodes.find((n) => n.data.step === 'Telegram')
      : undefined;
  const bot = botNode?.data.telegram?.credentialId;
  const [raw, input] = useState(() => sample(graph));
  const [observed, observe] = useState(new Map<string, string[]>());
  const [saved, baseline] = useState(() => signature(history.now));
  const snapshot = signature(history.now);
  const dirty = snapshot !== saved;
  const [automatic, auto] = useState(false);
  const [saveError, saveIssue] = useState('');
  const inFlight = useRef(false);
  const key = traceKey(graph, name, draft.revision);
  const [view, setView] = useState<{
    key: string;
    generation: number;
    trace?: ReturnType<typeof testTrace> | undefined;
  }>({ key, generation: 0 });
  if (view.key !== key) setView({ key, generation: view.generation + 1 });
  const trace = view.key === key ? view.trace : undefined;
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
  const detail = selected && trace?.steps.get(selected.id);
  const previewId =
    selected &&
    (selected.data.step === 'Map' ||
      selected.data.step === 'Condition' ||
      selected.data.step === 'Telegram')
      ? selected.id
      : undefined;
  const [local, setLocal] = useState<{ id: string; raw: string }>();
  if (local && local.id !== previewId) setLocal(undefined);
  const sampleInput = local?.id === previewId ? (local?.raw ?? raw) : raw;
  const preview = useMemo(
    () => (previewId ? previewStep(graph, previewId, sampleInput) : undefined),
    [graph, previewId, sampleInput],
  );
  const route = branchRoute(graph, preview);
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
  const failurePanel = useRef<HTMLDivElement>(null);
  const failures = trace?.failures ?? [];
  const currentFailure = failures.findIndex((f) => f.id === selected?.id);
  const causes = selected ? trace?.causes.get(selected.id) : undefined;
  function focusStep(target: Block) {
    change(
      {
        nodes: nodes.map((n) => ({ ...n, selected: n === target })),
        edges: edges.map((e) => ({ ...e, selected: false })),
      },
      false,
    );
    void api.current?.setCenter(target.position.x + 95, target.position.y + 40, {
      zoom: 1,
      duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220,
    });
  }
  function visitFailure(id: string) {
    const failure = nodes.find((n) => n.id === id);
    if (!failure || trace?.steps.get(id)?.state !== 'Failed') return;
    tell('');
    focusStep(failure);
    requestAnimationFrame(() => {
      const panel = failurePanel.current;
      if (panel) {
        panel.parentElement?.scrollTo({ top: 0 });
        panel.focus({ preventScroll: true });
      }
    });
  }
  const first = failures[0];
  const goToFailure = first ? () => visitFailure(first.id) : undefined;
  function validate() {
    const issue = check(graph);
    tell(issue || 'Graph valid - All steps connected');
    if (!issue) return;
    const target =
      nodes.find((n) => configurationIssue(n.data) || mappingIssue(graph, n.id)) ??
      nodes.find((n) => !n.data.trigger && !edges.some((e) => e.target === n.id)) ??
      nodes.find(
        (n) =>
          n.data.step === 'Condition' &&
          ['true', 'false'].some(
            (p) => !edges.some((e) => e.source === n.id && e.sourceHandle === p),
          ),
      );
    if (target) focusStep(target);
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
    const node = {
      id: uid(),
      position,
      data: {
        step,
        label: step,
        trigger: false,
        ...(step === 'HTTP' ? { http: defaultHttp } : {}),
      },
    };
    if (window.matchMedia('(max-width: 759px)').matches) palette(false);
    change({ nodes: [...nodes, node] });
    if (!point)
      requestAnimationFrame(() =>
        api.current?.fitView({ padding: 0.2, duration: 300, maxZoom: 1.1 }),
      );
    tell('Connect the new step using the dots on its sides.');
  }
  function rowForSave(): Draft {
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
    return {
      ...draft,
      name: name.trim(),
      time: Date.now(),
      steps: nodes.map((n) => n.data.step),
      graph: clean,
    };
  }
  const eligible = dirty && automatic && !saving && !saveError && canAutosave(rowForSave());
  useEffect(() => {
    if (!eligible) return;
    return deferSave(() => void commit(true));
  }, [snapshot, eligible, draft.revision]);
  async function commit(background = false) {
    if (inFlight.current) return;
    if (!name.trim()) {
      tell('Name your workflow before saving.');
      return;
    }
    if (nodes.some((n) => !n.data.label.trim())) {
      validate();
      return;
    }
    record((h) => ({ ...h, group: '' }));
    inFlight.current = true;
    pending(true);
    const error = await save(rowForSave());
    inFlight.current = false;
    pending(false);
    saveIssue(error);
    if (error) tell(error);
    else {
      baseline(signature(history.now));
      tell(background ? 'Draft autosaved' : 'Draft saved to PostgreSQL');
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
                  : {
                      step,
                      label,
                      trigger: n.data.trigger,
                      ...(step === 'HTTP' ? { http: defaultHttp } : {}),
                    },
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
    <div className={bot ? 'studio has-telegram' : 'studio'}>
      <div className="bar">
        <button
          aria-label="Back to workflows"
          disabled={saving}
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
        <button
          type="button"
          className="autosave-toggle"
          aria-label="Autosave"
          aria-pressed={automatic}
          title="After the first manual save, save edits after 1.5 seconds. Applies while this editor is open."
          onClick={() => auto(!automatic)}
        >
          Autosave {automatic ? 'on' : 'off'}
        </button>
        <button className="validate" title="Check connections" onClick={validate}>
          <CheckCircle2 />
          <span>Validate</span>
        </button>
        <button className="primary" disabled={saving} onClick={() => void commit()}>
          <Save />
          Save draft
        </button>
        <Versions
          id={draft.id}
          revision={draft.revision}
          dirty={dirty || saving}
          restore={(item) => {
            change(item.graph, true, '', item.name);
            tell('Restored to editor. Save to keep these changes.');
            requestAnimationFrame(() => api.current?.fitView({ padding: 0.2 }));
          }}
        />
        <Runner
          quick={!!bot}
          privateWorkspace={privateWorkspace}
          goToFailure={goToFailure}
          raw={raw}
          input={input}
          observe={observe}
          completed={(results) => {
            tell('');
            setView((current) =>
              current.generation === view.generation
                ? {
                    ...current,
                    trace: results ? testTrace(results, nodes.length, edges) : undefined,
                  }
                : current,
            );
          }}
          graph={graph}
          id={draft.id}
          saved={draft.revision > 0 && !dirty && !saving}
        />{' '}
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
        <TestSteps.Provider value={trace?.steps}>
          <ReactFlow<Block, Link>
            nodes={nodes.map((n) => ({ ...n, type: 'relay', deletable: !n.data.trigger }))}
            edges={edges.map((e) => {
              if (!route || route.source !== e.source) return { ...e, label: e.sourceHandle ?? '' };
              const active = e.sourceHandle === route.branch;
              const color = active ? route.color : '#a6a5b5';
              return {
                ...e,
                label: active ? e.sourceHandle + ' • selected' : (e.sourceHandle ?? ''),
                style: {
                  stroke: color,
                  strokeWidth: active ? 4 : 2,
                  strokeDasharray: active ? 'none' : '5 5',
                },
                markerEnd: { type: MarkerType.ArrowClosed, color },
                labelStyle: { fill: active ? color : '#64647a', fontWeight: active ? 700 : 400 },
              };
            })}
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
        </TestSteps.Provider>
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
          {detail && (
            <div className="test-detail" ref={failurePanel} tabIndex={-1}>
              <span className={'test-tag ' + detail.state}>Last test · {detail.text}</span>
              {detail.note && <p>{detail.note}</p>}
              {detail.state === 'Failed' && (
                <div className="fix-hint">
                  <strong>How to fix</strong>
                  <p>
                    {advice(detail.note ?? '') ||
                      'Inspect the input and settings for this step, then run another test.'}
                  </p>
                </div>
              )}
              {causes && causes.length > 0 && (
                <div className="cause-links">
                  <strong>Blocked by</strong>
                  {causes.map((id) => (
                    <button
                      key={id}
                      className="failure-link"
                      type="button"
                      onClick={() => visitFailure(id)}
                    >
                      {nodes.findIndex((n) => n.id === id) + 1}.{' '}
                      {nodes.find((n) => n.id === id)?.data.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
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
              {preview && (
                <StepPreview
                  telegram={selected.data.step === 'Telegram'}
                  key={selected.id}
                  preview={preview}
                  route={route}
                  condition={selected.data.step === 'Condition'}
                  sample={sampleInput}
                  edited={!!local}
                  setOverride={(value) =>
                    setLocal(value === undefined ? undefined : { id: selected.id, raw: value })
                  }
                />
              )}
              {selected.data.step === 'Map' && (
                <MapFields
                  key={selected.id}
                  graph={graph}
                  node={selected}
                  change={configure}
                  sample={sampleInput}
                  observed={observed}
                />
              )}
              {selected.data.step === 'Condition' && (
                <label>
                  Input field
                  <input
                    maxLength={128}
                    value={selected.data.path ?? 'approved'}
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
                  <p>The solid line follows your sample. Connect both outputs.</p>
                </>
              )}
              {configurationIssue(selected.data) && (
                <p role="alert">{configurationIssue(selected.data)}</p>
              )}
              {selected.data.step === 'Webhook' && (
                <p>
                  Save and publish, then open Versions to enable signed requests from this computer.
                </p>
              )}
              {selected.data.step === 'HTTP' && !selected.data.trigger && (
                <HttpFields
                  settings={selected.data.http}
                  change={(http, field) => configure({ http }, field)}
                />
              )}
              {selected.data.step === 'Telegram' && (
                <TelegramFields
                  saved={draft.revision > 0 && !dirty && !saving}
                  saveDraft={() => void commit()}
                  key={selected.id}
                  privateWorkspace={privateWorkspace}
                  settings={selected.data.telegram}
                  change={(telegram) => configure({ telegram }, 'telegram')}
                />
              )}
              {!['Condition', 'Manual', 'Map', 'Webhook', 'HTTP', 'Telegram'].includes(
                selected.data.step,
              ) && <p>Simulation only. This step passes input through unchanged.</p>}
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
        {saving
          ? 'Saving draft…'
          : saveError
            ? 'Save paused. ' + saveError
            : notice ||
              trace?.summary ||
              (dirty
                ? automatic
                  ? draft.revision === 0
                    ? 'Save once to start autosave'
                    : eligible
                      ? 'Unsaved · Autosave pending'
                      : 'Unsaved · Check step settings'
                  : 'Unsaved changes'
                : 'Local draft · Test mode')}
        {failures.length > 1 && currentFailure >= 0 ? (
          <div className="failure-nav">
            <button
              type="button"
              className="failure-link"
              aria-label="Previous failure"
              onClick={() =>
                visitFailure(failures[(currentFailure + failures.length - 1) % failures.length]!.id)
              }
            >
              Previous
            </button>
            <span>
              {currentFailure + 1} of {failures.length}
            </span>
            <button
              type="button"
              className="failure-link"
              aria-label="Next failure"
              onClick={() => visitFailure(failures[(currentFailure + 1) % failures.length]!.id)}
            >
              Next
            </button>
          </div>
        ) : (
          goToFailure && (
            <button type="button" className="failure-link" onClick={goToFailure}>
              Go to failed step
            </button>
          )
        )}
        {trace && (
          <button
            type="button"
            aria-label="Clear test results"
            onClick={() => setView({ ...view, trace: undefined })}
          >
            <X size={14} />
          </button>
        )}
      </div>
      {botNode && bot && (
        <TelegramBar
          key={JSON.stringify([draft.id, botNode.id, bot])}
          id={draft.id}
          node={botNode.id}
          credential={bot}
          revision={draft.revision}
          saved={!saving && !dirty && draft.revision > 0}
        />
      )}
    </div>
  );
}
