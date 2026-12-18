import ScheduleFields from './schedule-fields';
import { TelegramReview, AttemptList, advice, elapsed, localBoundary } from './run-details';
import { useState, useEffect, useRef } from 'react';
import { CalendarClock, X, RefreshCw, ChevronRight } from 'lucide-react';
import type { Draft, Monitor } from '@workflow/contracts';
import { request } from './client';
import { linear } from './graph';
import './monitor.css';
const filters = ['All', 'Active', 'Failed', 'Dead letters'];
const date = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
export default function MonitorPage({ drafts }: { drafts: Draft[] }) {
  const [open, show] = useState(false);
  const [data, set] = useState<Monitor>(),
    [filter, select] = useState('All'),
    [offset, page] = useState(0),
    [refresh, reload] = useState(0),
    [error, warn] = useState(''),
    [formError, alert] = useState(''),
    [busy, pending] = useState(false);
  const [query, search] = useState(''),
    [workflow, choose] = useState(''),
    [status, restrict] = useState(''),
    [from, start] = useState(''),
    [to, end] = useState('');
  const invalid = !!(from && to && from > to);
  function reset() {
    search('');
    choose('');
    restrict('');
    start('');
    end('');
    select('All');
    page(0);
  }
  const key = JSON.stringify([filter, offset, query, workflow, status, from, to]);
  const [loaded, mark] = useState('');
  const current = key === loaded && !invalid;
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (invalid) return;
    let active = true,
      loading = false;
    async function load() {
      if (loading) return;
      loading = true;
      try {
        const next = await request<Monitor>({
          action: 'monitor',
          filter,
          offset,
          query,
          workflow: workflow || undefined,
          status: status || undefined,
          from: from ? localBoundary(from) : undefined,
          until: to ? localBoundary(to, true) : undefined,
        });
        if (active) {
          set(next);
          mark(key);
          warn('');
        }
      } catch (e) {
        if (active)
          warn(e instanceof Error ? e.message : 'Could not load executions. Check PostgreSQL.');
      } finally {
        loading = false;
      }
    }
    const initial = setTimeout(load, query ? 240 : 0);
    const timer = setInterval(load, 3000);
    return () => {
      active = false;
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [filter, offset, refresh, key, query, workflow, status, from, to, invalid]);
  async function send(body: unknown) {
    pending(true);
    try {
      await request(body);
      dialog.current?.close();
      reload((x) => x + 1);
    } catch (e) {
      (dialog.current?.open ? alert : warn)(e instanceof Error ? e.message : 'Request failed');
    } finally {
      pending(false);
    }
  }
  const saved = drafts.filter((d) => !d.trash);
  return (
    <div className="monitor">
      <div className="heading">
        <h1>Executions</h1>
        <button
          className="primary"
          disabled={!saved.length}
          onClick={() => {
            alert('');
            show(true);
            dialog.current?.showModal();
          }}
        >
          <CalendarClock />
          Schedule
        </button>
      </div>
      <div className="stats">
        {filters.map((f, i) => (
          <button
            key={f}
            className={f === filter ? 'chosen' : ''}
            onClick={() => {
              restrict('');
              select(f);
              page(0);
            }}
          >
            <span>{i === 3 ? 'Dead letters' : f === 'All' ? 'Total runs' : f}</span>
            <strong>
              {data ? [data.total, data.active, data.failed, data.unreviewed][i] : '–'}
            </strong>
            {i === 3 && <em>Unreviewed</em>}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {data && data.schedules.length > 0 && (
        <>
          <h3>Active schedules</h3>
          {data.schedules.map((s) => (
            <div className="scheduleLine" key={s.workflow}>
              <CalendarClock />
              <div>
                <strong>
                  {s.name}
                  {s.automatic ? ' · Telegram auto-send' : ''}
                </strong>
                <p>
                  {s.cron} · {s.zone} · Next {date(s.next_at)} local
                </p>
              </div>
              <button disabled={busy} onClick={() => send({ action: 'disable', id: s.workflow })}>
                {s.automatic ? 'Stop automatic sends' : 'Disable'}
              </button>
            </div>
          ))}
        </>
      )}
      <div className="runFilters">
        <label>
          Search
          <input
            type="search"
            placeholder="Run ID or workflow name"
            maxLength={160}
            value={query}
            onChange={(e) => {
              search(e.target.value);
              page(0);
            }}
          />
        </label>
        <label>
          Workflow
          <select
            value={workflow}
            onChange={(e) => {
              choose(e.target.value);
              page(0);
            }}
          >
            <option value="">All workflows</option>
            {drafts.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
                {d.trash ? ' (Trash)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            value={status}
            onChange={(e) => {
              restrict(e.target.value);
              select('All');
              page(0);
            }}
          >
            <option value="">All statuses</option>
            {['Created', 'Running', 'Succeeded', 'Failed', 'TimedOut', 'Cancelled'].map((x) => (
              <option key={x} value={x}>
                {x === 'Created' ? 'Queued' : x === 'TimedOut' ? 'Timed out' : x}
              </option>
            ))}
          </select>
        </label>
        <label>
          From
          <input
            type="date"
            value={from}
            onChange={(e) => {
              start(e.target.value);
              page(0);
            }}
          />
        </label>
        <label>
          Through
          <input
            type="date"
            value={to}
            onChange={(e) => {
              end(e.target.value);
              page(0);
            }}
          />
        </label>
        <button onClick={reset}>Clear filters</button>
      </div>
      {invalid ? (
        <p role="alert" className="failure">
          Choose an end date on or after the start date.
        </p>
      ) : (
        <p>Dates use local time. Summary cards show the entire workspace.</p>
      )}
      <div className="row">
        <h3>
          {filter === 'All'
            ? 'Recent runs'
            : filter === 'Failed'
              ? 'Failures and timeouts'
              : filter}
        </h3>
        <button onClick={() => reload((x) => x + 1)} title="Refresh">
          <RefreshCw />
          Every 3s
        </button>
      </div>
      {!current && !invalid && !error && <p role="status">Loading executions...</p>}
      {current && data && !data.rows.length && <p>No runs in this view.</p>}
      {current &&
        data?.rows.slice(0, 10).map((r) => (
          <details key={r.id}>
            <summary>
              <ChevronRight />
              <strong>
                {r.name}
                {r.publication ? ' v' + r.publication : ''}
              </strong>
              <span className="duration">{elapsed(r.duration)}</span>
              <span className={'state ' + r.state}>
                {r.state}
                {r.steps.some((s) => s.delivery && !s.delivery.decision) && ' · Review Telegram'}
              </span>
              <time>{date(r.created)}</time>
            </summary>
            <div className="runInfo">
              <p>
                {r.origin} · Deadline {date(r.deadline)} · Run {r.id}
              </p>
              {r.reason && (
                <p className={r.state === 'Cancelled' ? '' : 'failure'}>
                  {r.reason}. {advice(r.reason)}
                </p>
              )}
              {r.steps.map((step) => (
                <div key={step.node} className="stepRecord">
                  <div className="stepLine">
                    <strong>{step.label || step.node}</strong>
                    <span>
                      {step.state} {step.retry_at && 'until ' + date(step.retry_at)}
                    </span>
                    <span>
                      {step.token} {step.token === 1 ? 'attempt' : 'attempts'}
                    </span>
                  </div>
                  {step.branch && <p>Selected {step.branch} branch</p>}
                  {step.simulated && <p>Simulated action</p>}
                  {step.state === 'Skipped' && <p>No incoming branch was active.</p>}
                  {step.state === 'Blocked' && <p>An upstream step failed or was blocked.</p>}
                  {step.manual && (
                    <p>
                      <strong>Live Telegram · {step.manual}</strong>
                      {step.manual === 'uncertain'
                        ? ' — Check the chat. Do not resend.'
                        : step.manual === 'limited'
                          ? ' — Bot rate limit reached.'
                          : ''}
                    </p>
                  )}
                  <TelegramReview
                    delivery={step.delivery}
                    run={r.id}
                    node={step.node}
                    refresh={() => reload((x) => x + 1)}
                  />
                  <AttemptList log={step.log} />
                </div>
              ))}
              {['Created', 'Running'].includes(r.state) && (
                <button
                  className="failure"
                  disabled={busy}
                  onClick={() => send({ action: 'cancel', requestId: r.id })}
                >
                  Cancel run
                </button>
              )}
              {r.dead &&
                (r.reviewed ? (
                  <p>Reviewed {date(r.reviewed)}</p>
                ) : (
                  <button
                    disabled={busy}
                    onClick={() => send({ action: 'review', requestId: r.id })}
                  >
                    Mark reviewed
                  </button>
                ))}
            </div>
          </details>
        ))}
      <div className="row">
        {offset > 0 && <button onClick={() => page(offset - 10)}>Newer</button>}
        {current && data && data.rows.length > 10 && (
          <button onClick={() => page(offset + 10)}>Older</button>
        )}
      </div>
      <p>Up to {data?.limit ?? 2} runs execute at once. Active includes waiting runs.</p>
      <dialog ref={dialog} onClose={() => show(false)}>
        <button
          className="close"
          aria-label="Close schedule"
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <h2>Schedule a test</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const row = saved.find((d) => d.id === f.get('workflow'));
            if (row)
              void send({
                action: 'schedule',
                id: row.id,
                revision: row.revision,
                graph: row.graph ?? linear(row.steps),
                cron: f.get('cron'),
                zone: f.get('zone'),
              });
          }}
        >
          <label>
            Workflow
            <select name="workflow">
              {saved.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          {formError && (
            <p role="alert" className="failure">
              {formError}
            </p>
          )}
          {open && <ScheduleFields blocked={busy} />}
        </form>
      </dialog>
    </div>
  );
}
