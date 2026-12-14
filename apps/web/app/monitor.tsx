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
  const [data, set] = useState<Monitor>(),
    [filter, select] = useState('All'),
    [offset, page] = useState(0),
    [refresh, reload] = useState(0),
    [error, warn] = useState(''),
    [formError, alert] = useState(''),
    [busy, pending] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let active = true,
      loading = false;
    async function load() {
      if (loading) return;
      loading = true;
      try {
        const next = await request<Monitor>({ action: 'monitor', filter, offset });
        if (active) {
          set(next);
          warn('');
        }
      } catch {
        if (active) warn('Could not load executions. Check PostgreSQL.');
      } finally {
        loading = false;
      }
    }
    void load();
    const timer = setInterval(load, 3000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [filter, offset, refresh]);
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
                <strong>{s.name}</strong>
                <p>
                  {s.cron} · {s.zone} · Next {date(s.next_at)} local
                </p>
              </div>
              <button disabled={busy} onClick={() => send({ action: 'disable', id: s.workflow })}>
                Disable
              </button>
            </div>
          ))}
        </>
      )}
      <div className="row">
        <h3>{filter === 'All' ? 'Recent runs' : filter}</h3>
        <button onClick={() => reload((x) => x + 1)} title="Refresh">
          <RefreshCw />
          Every 3s
        </button>
      </div>
      {!data && !error && <p role="status">Loading executions...</p>}
      {data && !data.rows.length && <p>No runs in this view.</p>}
      {data?.rows.slice(0, 10).map((r) => (
        <details key={r.id}>
          <summary>
            <ChevronRight />
            <strong>{r.name}</strong>
            <span className={'state ' + r.state}>{r.state}</span>
            <time>{date(r.created)}</time>
          </summary>
          <div className="runInfo">
            <p>
              {r.origin} · Deadline {date(r.deadline)} · Run {r.id}
            </p>
            {r.reason && <p className="failure">{r.reason}</p>}
            {r.steps.map((step) => (
              <div className="stepLine" key={step.node}>
                <strong>{step.label || step.node}</strong>
                <span>
                  {step.state} {step.retry_at && 'until ' + date(step.retry_at)}
                </span>
                <span>{step.token} attempts</span>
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
                <button disabled={busy} onClick={() => send({ action: 'review', requestId: r.id })}>
                  Mark reviewed
                </button>
              ))}
          </div>
        </details>
      ))}
      <div className="row">
        {offset > 0 && <button onClick={() => page(offset - 10)}>Newer</button>}
        {data && data.rows.length > 10 && <button onClick={() => page(offset + 10)}>Older</button>}
      </div>
      <p>Up to {data?.limit ?? 2} runs execute at once. Active includes waiting runs.</p>
      <dialog ref={dialog}>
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
          <label>
            Five-field cron
            <input required name="cron" defaultValue="0 9 * * *" />
          </label>
          <label>
            Time zone
            <select name="zone">
              {['Asia/Kolkata', 'UTC', 'America/New_York', 'Europe/London'].map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
          </label>
          <p>
            Default is daily at 9 AM. Use <code>*/5 * * * *</code> for every five minutes. This
            replaces the workflow’s schedule using its saved snapshot and sample input. Missed
            minutes are skipped.
          </p>
          {formError && (
            <p role="alert" className="failure">
              {formError}
            </p>
          )}
          <button className="primary" disabled={busy}>
            Enable schedule
          </button>
        </form>
      </dialog>
    </div>
  );
}
