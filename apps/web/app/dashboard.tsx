import { useEffect, useState } from 'react';
import { Activity, ArrowRight, CheckCircle2, Clock3, RefreshCw, TriangleAlert } from 'lucide-react';
import type { Dashboard as Summary, DailyRuns, WorkflowStatus } from '@workflow/contracts';
import { request } from './client';
import './dashboard.css';
const dayLabel = (day: string) =>
  new Date(day + 'T00:00:00Z').toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
const stateLabel = (state: string) =>
  state === 'TimedOut' ? 'Timed out' : state === 'Created' ? 'Queued' : state;
export function Status({ value }: { value?: WorkflowStatus | undefined }) {
  if (!value) return <span className="badge">Workflow</span>;
  return (
    <>
      <span className={'badge ' + (value.scheduled || value.publication ? 'published' : '')}>
        {value.scheduled
          ? 'Scheduled'
          : value.publication
            ? 'Published v' + value.publication
            : 'Draft'}
      </span>
      {value.state && (
        <span title="Last execution" className={'outcome ' + value.state}>
          {stateLabel(value.state)}
        </span>
      )}
    </>
  );
}
function describe(d: DailyRuns) {
  return (
    dayLabel(d.day) +
    ' · ' +
    d.total +
    ' runs · ' +
    d.ok +
    ' succeeded · ' +
    d.failed +
    ' failed · ' +
    d.cancelled +
    ' cancelled · ' +
    d.active +
    ' active'
  );
}
export default function Dashboard({ navigate }: { navigate: (page: string) => void }) {
  const [days, period] = useState<7 | 30>(7),
    [summary, set] = useState<Summary>(),
    [refresh, reload] = useState(0),
    [error, warn] = useState(''),
    [selected, pick] = useState(''),
    [loading, busy] = useState(true);
  useEffect(() => {
    let current = true,
      waiting = false;
    async function load() {
      if (waiting) return;
      waiting = true;
      try {
        const value = await request<Summary>({ action: 'dashboard', days });
        if (current) {
          set(value);
          warn('');
        }
      } catch (e) {
        if (current) warn(e instanceof Error ? e.message : 'Could not load runs.');
      } finally {
        waiting = false;
        if (current) busy(false);
      }
    }
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 15000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [days, refresh]);
  const rows = summary?.days ?? [];
  const sum = (key: Exclude<keyof DailyRuns, 'day'>) => rows.reduce((n, d) => n + d[key], 0);
  const total = sum('total'),
    ok = sum('ok'),
    failed = sum('failed'),
    active = sum('active'),
    cancelled = sum('cancelled');
  const max = Math.max(1, ...rows.map((d) => d.total));
  const focus = rows.find((d) => d.day === selected) ?? rows.at(-1);
  return (
    <div className="overview">
      <div className="heading">
        <h1>Dashboard</h1>
        <div className="period">
          {([7, 30] as const).map((n) => (
            <button
              key={n}
              aria-pressed={days === n}
              onClick={() => {
                if (n !== days) {
                  period(n);
                  set(undefined);
                  pick('');
                  busy(true);
                  warn('');
                }
              }}
            >
              {n} days
            </button>
          ))}
          <button
            disabled={loading}
            aria-label="Refresh dashboard"
            onClick={() => {
              busy(true);
              reload((v) => v + 1);
            }}
          >
            <RefreshCw />
          </button>
        </div>
      </div>
      {error && (
        <p role="alert">
          {error} {summary ? 'Showing the last available results.' : ''}
        </p>
      )}
      {loading && <p role="status">Loading execution data…</p>}
      {summary && (
        <>
          <div className="totals">
            {(
              [
                [Activity, 'Total runs', total, cancelled + ' cancelled'],
                [
                  CheckCircle2,
                  'Success rate',
                  ok + failed ? ((100 * ok) / (ok + failed)).toFixed(1) + '%' : '—',
                  ok + ' succeeded',
                ],
                [TriangleAlert, 'Failed', failed, 'Includes timeouts'],
                [Clock3, 'Active', active, 'Queued or running'],
              ] as const
            ).map(([Icon, title, value, hint]) => (
              <div key={title}>
                <span>
                  <Icon />
                  {title}
                </span>
                <strong>{value}</strong>
                <p>{hint}</p>
              </div>
            ))}
          </div>
          <div className="summaryBox">
            <div className="heading">
              <h2>Run activity</h2>
              <span>Daily · UTC</span>
            </div>
            <div className="legend">
              {(['ok', 'failed', 'active', 'cancelled'] as const).map((k, i) => (
                <span key={k}>
                  <b className={k} />
                  {['Succeeded', 'Failed', 'Active', 'Cancelled'][i]}
                </span>
              ))}
            </div>
            {total > 0 ? (
              <>
                <div className="bars">
                  {rows.map((d, i) => (
                    <button
                      key={d.day}
                      title={describe(d)}
                      aria-label={describe(d)}
                      aria-pressed={focus === d}
                      onClick={() => pick(d.day)}
                      onFocus={() => pick(d.day)}
                      onMouseEnter={() => pick(d.day)}
                    >
                      <span className="column">
                        {(['ok', 'failed', 'active', 'cancelled'] as const).map((k) => (
                          <b key={k} className={k} style={{ height: (100 * d[k]) / max + '%' }} />
                        ))}
                      </span>
                      <span>
                        {days === 7 || i % 5 === 0 || i === days - 1 ? d.day.slice(-2) : ''}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="readout">{focus && describe(focus)}</p>
              </>
            ) : (
              <div className="emptyPanel">
                <Activity />
                <h3>No runs in this period</h3>
                <p>Open a saved workflow and run a test to see activity here.</p>
                <button onClick={() => navigate('Workflows')}>
                  Open workflows <ArrowRight />
                </button>
              </div>
            )}
          </div>
          <div className="summaryBox">
            <div className="heading">
              <h2>Recent executions</h2>
              <button onClick={() => navigate('Executions')}>
                View all <ArrowRight />
              </button>
            </div>
            {summary.recent.map((r) => (
              <details key={r.id}>
                <summary>
                  <strong>{r.name}</strong>
                  <span className={'outcome ' + r.state}>{stateLabel(r.state)}</span>
                  <time>{new Date(r.created).toLocaleString()}</time>
                </summary>
                <p>
                  {r.origin} · {r.publication ? 'Published v' + r.publication : 'Snapshot'} · Run{' '}
                  {r.id}
                </p>
                {r.reason && <p>{r.reason}</p>}
              </details>
            ))}
            {!total && <p>No executions to display.</p>}
          </div>
          <p>
            Success rate excludes active and cancelled runs. Counts use the start date, including
            today. Updates every 15 seconds.
          </p>
        </>
      )}
    </div>
  );
}
