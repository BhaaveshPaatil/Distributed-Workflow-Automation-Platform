'use client';
import { template, downloadTemplate } from './portable';
import { parallelExample, summaryExample, httpExample, linear, orderExample } from './graph';
import { Download, Upload } from 'lucide-react';
import Credentials from './credentials';
import Preferences from './settings';
import Account from './account';
import { request, account, setScope } from './client';
import Dashboard, { Status } from './dashboard';
import type { WorkflowStatus } from '@workflow/contracts';
import { ChartColumn } from 'lucide-react';
import MonitorPage from './monitor';
import { Activity } from 'lucide-react';
import Editor from './editor';
import { useState, useEffect, useRef } from 'react';
import {
  KeyRound,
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
import { Flow, initial, type Draft } from './flow';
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
  const [scope, scopeId] = useState(''),
    [name, rename] = useState('Personal workspace');
  const [email, identify] = useState<string | null>();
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
  const [loaded, ready] = useState(false);
  const [metadata, statuses] = useState(new Map<string, WorkflowStatus>());
  const [statusError, statusWarn] = useState('');
  useEffect(() => {
    if (!loaded || draft || section !== 'Workflows') return;
    let current = true,
      waiting = false;
    async function refresh() {
      if (waiting) return;
      waiting = true;
      try {
        const data = await request<WorkflowStatus[]>({ action: 'statuses' });
        if (current) {
          statuses(new Map(data.map((row) => [row.id, row])));
          statusWarn('');
        }
      } catch {
        if (current) statusWarn('Workflow status unavailable. Retry by refreshing the page.');
      } finally {
        waiting = false;
      }
    }
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 15000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [loaded, items, section, draft]);
  const picker = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const sync = () => {
      if (window.location.hash === '#credentials') go('Credentials');
      else go((old) => (old === 'Credentials' ? 'Workflows' : old));
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const user = await account<{ workspace: string; name?: string; email: string | null }>({
          action: 'who',
        });
        if (!current) return;
        setScope(user.workspace);
        scopeId(user.workspace);
        rename(user.name ?? 'Personal workspace');
        identify(user.email);
        let seed: Draft[] = user.email ? [] : initial();
        try {
          const old = !user.email && localStorage.getItem(key);
          if (old) seed = JSON.parse(old);
        } catch {
          warn('Browser drafts could not be imported.');
        }
        const rows = await request<Draft[]>({ action: 'load', seed });
        if (current) {
          set(rows);
          ready(true);
        }
      } catch (e) {
        if (current) warn(e instanceof Error ? e.message : 'Unable to load database');
      }
    }
    void load();
    return () => {
      current = false;
    };
  }, []);
  async function save(row: Draft) {
    try {
      const { revision } = await request<{ revision: number }>({
        action: 'save',
        draft: {
          ...row,
          revision: row.revision ?? items.find((x) => x.id === row.id)?.revision ?? 0,
        },
      });
      const saved = { ...row, revision };
      set((old) => [saved, ...old.filter((x) => x.id !== saved.id)]);
      edit((old) => (old?.id === saved.id ? saved : old));
      warn('');
      return '';
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Save failed';
      warn(msg);
      return msg;
    }
  }
  function navigate(page: string) {
    if (page === 'Credentials') window.location.hash = 'credentials';
    else if (window.location.hash === '#credentials')
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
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
  const rows: Draft[] = templates
    ? [
        {
          id: 'order-example',
          name: 'Order routing',
          revision: 0,
          steps: orderExample.nodes.map((n) => n.data.step),
          graph: orderExample,
          star: false,
          color: 1,
          time: 0,
        },
        {
          id: 'telegram-example',
          name: 'Telegram message demo',
          steps: ['Manual', 'Map', 'Telegram'],
          graph: linear(['Manual', 'Map', 'Telegram']),
          revision: 0,
          star: false,
          color: 3,
          time: 0,
        },
        {
          id: 'parallel-example',
          name: 'Parallel order checks',
          steps: ['Manual', 'Map', 'Map', 'Map', 'Map', 'Map'],
          graph: parallelExample(),
          revision: 0,
          star: false,
          color: 4,
          time: 0,
        },
        {
          id: 'summary-example',
          name: 'Order summary',
          steps: ['Manual', 'HTTP', 'Map'],
          graph: summaryExample(),
          revision: 0,
          star: false,
          color: 3,
          time: 0,
        },
        {
          id: 'http-example',
          name: 'HTTP order lookup',
          steps: ['Manual', 'HTTP', 'Map'],
          graph: httpExample(),
          revision: 0,
          star: false,
          color: 2,
          time: 0,
        },
        ...initial(),
      ]
    : items.filter((x) => !!x.trash === trash);
  const filtered = rows
    .filter((x) => (!star || x.star) && x.name.toLowerCase().includes(q.toLowerCase().trim()))
    .sort((a, b) => (alpha ? a.name.localeCompare(b.name) : b.time - a.time));
  const fresh = () => ({
    id: crypto.randomUUID(),
    revision: 0,
    star: false,
    time: Date.now(),
    color: items.length % 6,
  });
  if (!loaded)
    return (
      <div className="welcome" role="status">
        <Layers />
        {error || 'Loading your workspace...'}
        {error && <button onClick={() => window.location.reload()}>Try again</button>}
      </div>
    );
  if (draft)
    return (
      <Editor
        privateWorkspace={!!email}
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
          <span>{email ? name : email === null ? 'Shared demo' : 'Connecting...'}</span>
        </div>
        <small>WORKSPACE</small>
        {(
          [
            ['Workflows', Workflow],
            ['Dashboard', ChartColumn],
            ['Executions', Activity],
            ['Templates', LayoutTemplate],
            ['Credentials', KeyRound],
            ['Trash', Trash2],
          ] as const
        ).map(([label, Icon]) => (
          <button
            key={label}
            aria-label={label}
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

          {email && <Preferences workspace={scope} email={email} rename={rename} />}
          {email !== undefined && <Account email={email} />}
        </div>
      </aside>
      <main>
        {!email && section !== 'Credentials' && (
          <div className="demo-access">
            <span>
              <strong>Shared demo</strong> · Sign in to open your saved workflows and bots.
            </span>
            <Account email={null} />
          </div>
        )}
        {section === 'Credentials' ? (
          email ? (
            <Credentials key={scope} />
          ) : (
            <div className="credentials-locked">
              <KeyRound size={28} />
              <h1>Credentials</h1>
              <h2>Open your private workspace</h2>
              <p>
                Shared demo workflows cannot access saved keys. Sign in with your existing Relay
                account to manage your bots and API keys.
              </p>
              <Account email={null} />
              <p>Relay sessions last 12 hours. Signing out leaves your saved keys in place.</p>
            </div>
          )
        ) : section === 'Dashboard' ? (
          <Dashboard navigate={navigate} />
        ) : section === 'Executions' ? (
          <MonitorPage drafts={items} />
        ) : (
          <>
            <div className="heading">
              <h1>{section}</h1>
              {templates && (
                <>
                  <input
                    ref={picker}
                    type="file"
                    accept=".json,application/json"
                    hidden
                    onChange={async (e) => {
                      const file = e.currentTarget.files?.[0];
                      e.currentTarget.value = '';
                      if (!file) return;
                      try {
                        if (file.size > 256 * 1024) throw Error('Choose a JSON file up to 256 KB.');
                        const graph = template(JSON.parse(await file.text()));
                        warn('');
                        show({
                          ...fresh(),
                          name: 'Imported workflow',
                          graph,
                          steps: graph.nodes.map((n) => n.data.step),
                        });
                      } catch (error) {
                        warn(
                          error instanceof SyntaxError
                            ? 'Unable to read JSON. Check the file format.'
                            : error instanceof Error
                              ? error.message
                              : 'Import failed',
                        );
                      }
                    }}
                  />
                  <button onClick={() => picker.current?.click()}>
                    <Upload />
                    Import JSON
                  </button>
                </>
              )}
              <button
                className="primary"
                onClick={() => show({ ...fresh(), name: '', steps: ['Manual'] })}
              >
                <Plus />
                New workflow
              </button>
            </div>
            {error && <p role="alert">{error}</p>}
            {section === 'Workflows' && statusError && <p role="alert">{statusError}</p>}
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
                          {templates || trash ? (
                            <span className="badge">{templates ? 'Template' : 'Trashed'}</span>
                          ) : (
                            <Status value={metadata.get(row.id)} />
                          )}
                          <span>{templates ? row.steps.length + ' steps' : age(row.time)}</span>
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
                            <button
                              onClick={() => update({ ...fresh(), name: row.name + ' copy' })}
                            >
                              <Copy />
                              Duplicate
                            </button>
                            <button
                              onClick={() => {
                                try {
                                  downloadTemplate(row.graph ?? linear(row.steps));
                                  warn('');
                                } catch (error) {
                                  warn(error instanceof Error ? error.message : 'Export failed');
                                }
                              }}
                            >
                              <Download />
                              Export template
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
              <div className="emptyPanel">
                <Workflow />
                <h3>
                  {q
                    ? 'No matching workflows'
                    : trash
                      ? 'Trash is empty'
                      : star
                        ? 'No starred workflows'
                        : 'Create your first workflow'}
                </h3>
                <p>
                  {q
                    ? 'Try another name or clear your search.'
                    : trash
                      ? 'Workflows you move to trash will appear here.'
                      : star
                        ? 'Use the star on a workflow to save it here.'
                        : 'Build from scratch or try a ready-made example.'}
                </p>
                {q ? (
                  <button onClick={() => search('')}>Clear search</button>
                ) : star ? (
                  <button onClick={() => filter(false)}>All workflows</button>
                ) : (
                  !trash && <button onClick={() => navigate('Templates')}>Browse templates</button>
                )}
              </div>
            )}
          </>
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
            Export template keeps only step types, connections and layout. Use Templates to import
            JSON and reconfigure mappings before saving. Star favorites for quick access. Use the
            three dots to duplicate or trash a draft. Restore it from Trash.
          </p>
          <p>
            Drag nodes onto the canvas. Connect an output dot to an input dot and save your draft.
            Webhook triggers accept signed local requests when enabled. External actions are
            simulated. Saved drafts and test history stay in local PostgreSQL.
          </p>
        </>
      </dialog>
    </div>
  );
}
