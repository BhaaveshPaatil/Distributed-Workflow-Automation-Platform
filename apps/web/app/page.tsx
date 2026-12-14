'use client';
import Editor from './editor';
import { useState, useEffect, useRef } from 'react';
import {
  Workflow,
  LayoutTemplate,
  Trash2,
  Plus,
  Star,
  Search,
  ArrowDownWideNarrow,
  LayoutGrid,
  List,
  Ellipsis,
  CircleHelp,
  X,
  ChevronDown,
  PanelLeft,
  Layers,
  RotateCcw,
  Copy,
  Pencil,
  House,
} from 'lucide-react';
import { Flow, choices, initial, type Draft, type Step } from './flow';
const key = 'relay.drafts.v1';
function age(time: number) {
  const m = Math.floor((Date.now() - time) / 60000);
  return m < 1
    ? 'just now'
    : m < 60
      ? m + 'm ago'
      : m < 1440
        ? Math.floor(m / 60) + 'h ago'
        : Math.floor(m / 1440) + 'd ago';
}
export default function Home() {
  const [items, set] = useState<Draft[]>([]),
    [section, go] = useState('Workflows'),
    [q, search] = useState(''),
    [star, filter] = useState(false),
    [list, view] = useState(false),
    [alpha, sort] = useState(false),
    [draft, edit] = useState<Draft>(),
    [menu, open] = useState(''),
    [collapsed, toggle] = useState(false),
    [error, warn] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    try {
      const data = localStorage.getItem(key);
      const rows = data ? JSON.parse(data) : initial();
      if (
        !Array.isArray(rows) ||
        !rows.every(
          (r) =>
            typeof r?.name === 'string' &&
            Array.isArray(r.steps) &&
            r.steps.every((s: Step) => choices.includes(s)),
        )
      )
        throw Error();
      set(rows);
      if (!data) localStorage.setItem(key, JSON.stringify(rows));
    } catch {
      warn('Browser storage unavailable. Changes may be lost on reload.');
    }
  }, []);
  function save(row: Draft) {
    const next = [row, ...items.filter((x) => x.id !== row.id)];

    try {
      localStorage.setItem(key, JSON.stringify(next));
      set(next);
      return true;
    } catch {
      warn('Unable to save changes on this device.');
      return false;
    }
  }
  function navigate(page: string) {
    go(page);
    filter(false);
    search('');
  }
  function show(row?: Draft) {
    edit(row);
    if (!row) dialog.current?.showModal();
  }
  const trash = section === 'Trash',
    templates = section === 'Templates';
  const rows = templates ? initial() : items.filter((x) => !!x.trash === trash);
  const filtered = rows
    .filter((x) => (!star || x.star) && x.name.toLowerCase().includes(q.toLowerCase().trim()))
    .sort((a, b) => (alpha ? a.name.localeCompare(b.name) : b.time - a.time));
  const fresh = () => ({
    id: crypto.randomUUID(),
    star: false,
    time: Date.now(),
    color: items.length % 6,
  });
  if (draft)
    return (
      <Editor
        draft={draft}
        save={save}
        close={() => {
          edit(undefined);
          navigate('Workflows');
        }}
      />
    );
  return (
    <div
      className={collapsed ? 'shell closed' : 'shell'}
      onClick={() => open('')}
      onKeyDown={(e) => {
        if (e.key === 'Escape') open('');
      }}
    >
      <aside>
        <header>
          <i>
            <Layers />
          </i>
          <strong>Relay</strong>
          <button aria-label="Toggle sidebar" onClick={() => toggle(!collapsed)}>
            <PanelLeft />
          </button>
        </header>
        <div className="workspace">
          <House />
          <span>Personal workspace</span>
        </div>
        <small>WORKSPACE</small>
        {(
          [
            ['Workflows', Workflow],
            ['Templates', LayoutTemplate],
            ['Trash', Trash2],
          ] as const
        ).map(([label, Icon]) => (
          <button
            key={label}
            title={label}
            className={section === label ? 'current' : ''}
            onClick={() => navigate(label)}
          >
            <Icon />
            <span>{label}</span>
          </button>
        ))}
        <div className="bottom">
          <button title="Help" onClick={() => show()}>
            <CircleHelp />
            <span>Help & tips</span>
          </button>
          <footer>
            <i>BP</i>
            <span>
              Bhavesh Patil<em>Local workspace</em>
            </span>
          </footer>
        </div>
      </aside>
      <main>
        <div className="heading">
          <h1>{section}</h1>
          <button
            className="primary"
            onClick={() => show({ ...fresh(), name: '', steps: ['Manual'] })}
          >
            <Plus />
            New workflow
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {!trash && !templates && (
          <nav>
            <button className={!star ? 'active' : ''} onClick={() => filter(false)}>
              All workflows <b>{rows.length}</b>
            </button>
            <button className={star ? 'active' : ''} onClick={() => filter(true)}>
              <Star />
              Starred <b>{rows.filter((x) => x.star).length}</b>
            </button>
          </nav>
        )}
        <div className="tools">
          <label>
            <Search />
            <input
              type="search"
              placeholder={'Search ' + section.toLowerCase() + '...'}
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <div className="sort">
            <ArrowDownWideNarrow />
            {alpha ? 'Name A–Z' : 'Last edited'}
            <ChevronDown />
            <select
              aria-label="Sort workflows"
              value={Number(alpha)}
              onChange={(e) => sort(e.target.value === '1')}
            >
              <option value="0">Last edited</option>
              <option value="1">Name A–Z</option>
            </select>
          </div>
          <div className="views">
            <button
              aria-label="Grid view"
              className={!list ? 'selected' : ''}
              onClick={() => view(false)}
            >
              <LayoutGrid />
            </button>
            <button
              aria-label="List view"
              className={list ? 'selected' : ''}
              onClick={() => view(true)}
            >
              <List />
            </button>
          </div>
        </div>
        <div className={list ? 'cards list' : 'cards'}>
          {filtered.map((row) => {
            const update = (patch: Partial<Draft>) => save({ ...row, ...patch });
            const launch = () => show(templates ? { ...row, ...fresh() } : row);
            return (
              <article key={row.id} className={'tone' + row.color}>
                <button className="card" disabled={trash} onClick={launch}>
                  <span className="preview">
                    <Flow steps={row.steps} />
                  </span>
                  <span className="info">
                    <strong>{row.name}</strong>
                    <span className="meta">
                      <span className="badge">
                        {templates ? 'Template' : trash ? 'Trashed' : 'Draft'}
                      </span>{' '}
                      · {templates ? row.steps.length + ' steps' : 'Edited ' + age(row.time)}
                    </span>
                  </span>
                </button>
                {!templates && !trash && (
                  <>
                    <button
                      className={'favorite ' + (row.star ? 'gold' : '')}
                      aria-label={(row.star ? 'Unstar ' : 'Star ') + row.name}
                      onClick={() => update({ star: !row.star })}
                    >
                      <Star />
                    </button>
                    <button
                      className="more"
                      aria-label={'Options for ' + row.name}
                      onClick={(e) => {
                        e.stopPropagation();
                        open(menu === row.id ? '' : row.id);
                      }}
                    >
                      <Ellipsis />
                    </button>
                    {menu === row.id && (
                      <div className="menu">
                        <button onClick={launch}>
                          <Pencil />
                          Edit
                        </button>
                        <button onClick={() => update({ ...fresh(), name: row.name + ' copy' })}>
                          <Copy />
                          Duplicate
                        </button>
                        <button onClick={() => update({ trash: true })}>
                          <Trash2 />
                          Move to trash
                        </button>
                      </div>
                    )}
                  </>
                )}
                {trash && (
                  <button
                    className="more"
                    aria-label={'Restore ' + row.name}
                    title="Restore"
                    onClick={() => update({ trash: false })}
                  >
                    <RotateCcw />
                  </button>
                )}
              </article>
            );
          })}
        </div>
        {!filtered.length && (
          <p>
            {q
              ? 'No matching workflows.'
              : trash
                ? 'Trash is empty.'
                : star
                  ? 'Star a workflow to find it here.'
                  : 'Create your first workflow to get started.'}
          </p>
        )}
      </main>
      <dialog ref={dialog}>
        <button className="close" aria-label="Close" onClick={() => dialog.current?.close()}>
          <X />
        </button>
        <>
          <h2>Getting started</h2>
          <p>
            Open a sample workflow to change its name or steps. Choose Templates to start a fresh
            copy, or New workflow to start from scratch.
          </p>
          <p>
            Star favorites for quick access. Use the three dots to duplicate or trash a draft.
            Restore it from Trash.
          </p>
          <p>
            Drag nodes onto the canvas. Connect an output dot to an input dot and save your draft.
            No services are connected. Clearing browser data removes your changes.
          </p>
        </>
      </dialog>
    </div>
  );
}
