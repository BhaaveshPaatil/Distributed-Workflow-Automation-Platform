import { useRef, useState } from 'react';
import { Play, X, CheckCircle2, AlertCircle, MinusCircle } from 'lucide-react';
import { request } from './client';
import History from './history';
import { type Result } from '@workflow/engine';
import type { Graph } from '@workflow/contracts';
import './runner.css';
export default function Runner({ graph, id, saved }: { graph: Graph; id: string; saved: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [raw, input] = useState(
      JSON.stringify(
        {
          message: 'Hello from Relay',
          approved: true,
          ...(graph.nodes.some((n) => n.data.path === 'order.total')
            ? { order: { total: 75 } }
            : {}),
        },
        null,
        2,
      ),
    ),
    [results, set] = useState<Result[]>([]),
    [error, warn] = useState('');
  const failed = results.some((r) => r.state === 'Failed');
  const [busy, pending] = useState(false);
  const [phase, report] = useState('');
  const [scenario, choose] = useState('normal'),
    [timeout, deadline] = useState(60),
    [running, track] = useState('');
  async function stop() {
    try {
      await request({ action: 'cancel', requestId: running });
    } catch {
      warn('Could not cancel this run');
    }
  }
  async function start() {
    pending(true);
    set([]);
    warn('');
    report('Submitting test...');
    const requestId = crypto.randomUUID();
    try {
      await request({ action: 'run', id, requestId, graph, raw, scenario, timeout });
      track(requestId);
      for (let i = 0; i < (timeout + 5) * 2.5; i++) {
        const status = await request<{
          state: string;
          done: boolean;
          results: Result[];
          error?: string;
        }>({ action: 'progress', requestId });
        if (status.error) throw Error(status.error);
        set(status.results);
        if (status.done) {
          if (['Cancelled', 'TimedOut'].includes(status.state))
            throw Error(status.state === 'Cancelled' ? 'Test cancelled' : 'Run deadline exceeded');
          if (!status.results.length) throw Error('Test finished. Open Run history for outcomes.');
          return;
        }
        report(
          (status.state === 'Created' ? 'Waiting for worker' : 'Running') +
            ' - ' +
            status.results.length +
            ' of ' +
            graph.nodes.length +
            ' resolved',
        );
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
      throw Error('Test still pending. Check pnpm worker and refresh Run history.');
    } catch (e) {
      set([]);
      warn(e instanceof Error ? e.message : 'Invalid workflow');
    } finally {
      pending(false);
      track('');
    }
  }
  return (
    <>
      <History id={id} />
      <button
        className="primary runBtn"
        aria-label="Run workflow"
        title="Run workflow"
        onClick={() => {
          if (!busy) {
            set([]);
            warn('');
          }
          dialog.current?.showModal();
        }}
      >
        <Play />
        <span>Run workflow</span>
      </button>
      <dialog className="runner" aria-label="Test workflow" ref={dialog}>
        <div className="row">
          <h2>Test workflow</h2>
          <button aria-label="Close test" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <p>
          External services are simulated. Recovery data is encrypted while pending and for five
          minutes after completion. Use sample data.
        </p>
        <label>
          Trigger input · JSON
          <textarea
            disabled={busy}
            spellCheck={false}
            value={raw}
            onChange={(e) => {
              input(e.target.value);
              set([]);
              warn('');
            }}
          />
        </label>
        <div className="runChoices">
          <label>
            Test scenario
            <select disabled={busy} value={scenario} onChange={(e) => choose(e.target.value)}>
              <option value="normal">Normal</option>
              <option value="slow">Wait 6 seconds</option>
              <option value="recover">Fail once, then recover</option>
              <option value="exhaust">Exhaust retries</option>
            </select>
          </label>
          <label>
            Deadline
            <select
              disabled={busy}
              value={timeout}
              onChange={(e) => deadline(Number(e.target.value))}
            >
              {[2, 10, 30, 60, 300].map((t) => (
                <option key={t} value={t}>
                  {t} seconds
                </option>
              ))}
            </select>
          </label>
        </div>
        {running && (
          <button className="bad" onClick={stop}>
            Cancel run
          </button>
        )}
        {!saved && <p role="alert">Save your draft before running a test.</p>}
        <button className="primary" disabled={!saved || busy} onClick={start}>
          <Play />
          {results.length ? 'Run again' : 'Run test'}
        </button>
        {busy && <p role="status">{phase}</p>}
        {error && (
          <p className="bad" role="alert">
            {error}
          </p>
        )}
        {!!results.length && (
          <div className="trace">
            <h3 role="status" className={failed ? 'bad' : 'good'}>
              {busy ? 'In progress' : failed ? 'Test failed' : 'Test passed'} · {results.length}{' '}
              steps
            </h3>
            {results.map((r, i) => (
              <details key={r.id} open={r.state === 'Failed'}>
                <summary>
                  {r.state === 'Succeeded' ? (
                    <CheckCircle2 className="good" />
                  ) : r.state === 'Failed' ? (
                    <AlertCircle className="bad" />
                  ) : (
                    <MinusCircle />
                  )}
                  <strong>
                    {i + 1}. {r.label}
                  </strong>
                  <span>{r.simulated ? 'Simulated' : r.state}</span>
                </summary>
                {r.note && <p>{r.note}</p>}
                {'input' in r && (
                  <>
                    Input<pre>{JSON.stringify(r.input, null, 2)}</pre>
                  </>
                )}
                {'output' in r && (
                  <>
                    Output<pre>{JSON.stringify(r.output, null, 2)}</pre>
                  </>
                )}
              </details>
            ))}
          </div>
        )}
      </dialog>
    </>
  );
}
