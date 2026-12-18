import TelegramSend from './telegram-send';
import { useRef, useState } from 'react';
import { Play, X, CheckCircle2, AlertCircle, MinusCircle } from 'lucide-react';
import { request } from './client';
import History from './history';
import { type Result } from '@workflow/engine';
import type { Graph } from '@workflow/contracts';
import './runner.css';
import { paths } from './map-fields';
export function sample(graph: Graph) {
  return JSON.stringify(
    {
      message: 'Hello from Relay',
      approved: true,
      ...(graph.nodes.some((n) => n.data.path === 'order.total') ? { order: { total: 75 } } : {}),
    },
    null,
    2,
  );
}
export default function Runner({
  quick,
  privateWorkspace,
  graph,
  id,
  saved,
  raw,
  input,
  observe,
  completed,
  goToFailure,
}: {
  quick: boolean;
  privateWorkspace: boolean;
  graph: Graph;
  id: string;
  saved: boolean;
  raw: string;
  input: (s: string) => void;
  goToFailure: (() => void) | undefined;
  completed: (results?: Result[]) => void;
  observe: (v: Map<string, string[]>) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [results, set] = useState<Result[]>([]),
    [error, warn] = useState('');
  const [testId, remember] = useState('');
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
    completed();
    remember('');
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
        observe(
          new Map(
            status.results
              .filter((r) => r.state === 'Succeeded')
              .map((r) => [r.id, paths(r.output)]),
          ),
        );
        if (status.done) {
          if (status.state === 'Succeeded' && scenario === 'normal') remember(requestId);
          if (['Cancelled', 'TimedOut'].includes(status.state))
            throw Error(status.state === 'Cancelled' ? 'Test cancelled' : 'Run deadline exceeded');
          if (!status.results.length) throw Error('Test finished. Open Run history for outcomes.');
          if (
            ['Succeeded', 'Failed'].includes(status.state) &&
            status.results.length === graph.nodes.length
          )
            completed(status.results);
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
        className={quick ? 'test-only' : 'primary runBtn'}
        aria-label={quick ? 'Test only' : 'Run workflow'}
        title={quick ? 'Simulate without sending' : 'Run workflow'}
        onClick={() => {
          if (!busy) {
            set([]);
            warn('');
          }
          dialog.current?.showModal();
        }}
      >
        <Play />
        <span>{quick ? 'Test only' : 'Run workflow'}</span>
      </button>
      <dialog className="runner" aria-label="Test workflow" ref={dialog}>
        <div className="row">
          <h2>Test workflow</h2>
          <button aria-label="Close test" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <p>
          {graph.nodes.some((n) => n.data.http?.mode === 'public')
            ? 'This run can send real HTTPS requests to approved services.'
            : 'This test stays local.'}{' '}
          Recovery data is encrypted while pending and for five minutes after completion. Use sample
          data.
        </p>
        <label>
          Trigger input · JSON
          <textarea
            disabled={busy}
            spellCheck={false}
            value={raw}
            onChange={(e) => {
              completed();
              input(e.target.value);
              set([]);
              warn('');
            }}
          />
        </label>
        <div className="runChoices">
          <label>
            Test scenario
            <select
              disabled={busy}
              value={scenario}
              onChange={(e) => {
                completed();
                choose(e.target.value);
                set([]);
                warn('');
              }}
            >
              <option value="normal">Normal</option>
              {privateWorkspace && graph.nodes.some((n) => n.data.step === 'Telegram') && (
                <option value="telegramLost">Telegram reply lost (simulation)</option>
              )}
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
              onChange={(e) => {
                completed();
                deadline(Number(e.target.value));
                set([]);
                warn('');
              }}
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
        {!busy && results.length > 0 && (
          <div className="test-links">
            {failed && goToFailure && (
              <button
                type="button"
                className="failure-link"
                onClick={() => {
                  dialog.current?.close();
                  goToFailure();
                }}
              >
                Go to failed step
              </button>
            )}
            <button type="button" onClick={() => dialog.current?.close()}>
              View on canvas
            </button>
          </div>
        )}
        {!!results.length && (
          <div className="trace">
            <h3 role="status" className={failed ? 'bad' : 'good'}>
              {busy ? 'In progress' : failed ? 'Test failed' : 'Test passed'} · {results.length}{' '}
              steps
            </h3>
            {!quick &&
              !busy &&
              results.map((r) => {
                const step = graph.nodes.find((n) => n.id === r.id)?.data;
                if (step?.step !== 'Telegram' || r.state !== 'Succeeded' || !r.simulated)
                  return null;
                const credential = step.telegram?.credentialId;
                const text = (r.output as { text?: unknown })?.text;
                const reason = !privateWorkspace
                  ? 'You’re in the shared demo. Your saved bot is in your private Relay workspace.'
                  : !credential
                    ? 'Select your saved bot under Bot credential, save the draft and run a new test.'
                    : !testId
                      ? 'Run a successful Normal test to review a real send.'
                      : typeof text !== 'string'
                        ? 'No message text available.'
                        : '';
                return (
                  <div className="telegram-review" key={r.id}>
                    <strong>{r.label} · Simulation only</strong>
                    {reason || !credential || typeof text !== 'string' ? (
                      <p>
                        {reason}{' '}
                        {!privateWorkspace && (
                          <a href="/#credentials" target="_blank" rel="noopener noreferrer">
                            Sign in to Relay and open Credentials ↗
                          </a>
                        )}
                      </p>
                    ) : (
                      <TelegramSend
                        key={testId}
                        run={testId}
                        node={r.id}
                        credential={credential}
                        text={text}
                      />
                    )}
                  </div>
                );
              })}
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
