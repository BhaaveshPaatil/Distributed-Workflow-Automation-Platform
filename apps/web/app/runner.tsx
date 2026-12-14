import { useRef, useState } from 'react';
import { Play, X, CheckCircle2, AlertCircle, MinusCircle } from 'lucide-react';
import { run, type Result } from '@workflow/engine';
import type { Graph } from '@workflow/contracts';
import './runner.css';
export default function Runner({ graph }: { graph: Graph }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [raw, input] = useState(
      JSON.stringify({ message: 'Hello from Relay', approved: true }, null, 2),
    ),
    [results, set] = useState<Result[]>([]),
    [error, warn] = useState('');
  const failed = results.some((r) => r.state === 'Failed');
  function start() {
    try {
      set(run(graph, raw));
      warn('');
    } catch (e) {
      set([]);
      warn(e instanceof Error ? e.message : 'Invalid workflow');
    }
  }
  return (
    <>
      <button
        className="primary runBtn"
        aria-label="Run workflow"
        title="Run workflow"
        onClick={() => {
          set([]);
          warn('');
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
          Local test of the current canvas. External services are simulated. Use sample data only.
        </p>
        <label>
          Trigger input · JSON
          <textarea
            spellCheck={false}
            value={raw}
            onChange={(e) => {
              input(e.target.value);
              set([]);
              warn('');
            }}
          />
        </label>
        <button className="primary" onClick={start}>
          <Play />
          {results.length ? 'Run again' : 'Run test'}
        </button>
        {error && (
          <p className="bad" role="alert">
            {error}
          </p>
        )}
        {!!results.length && (
          <div className="trace">
            <h3 role="status" className={failed ? 'bad' : 'good'}>
              {failed ? 'Test failed' : 'Test passed'} · {results.length} steps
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
