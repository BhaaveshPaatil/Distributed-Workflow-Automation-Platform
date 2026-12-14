import { useRef, useState } from 'react';
import { History as Clock, X } from 'lucide-react';
import type { HistoryItem } from '@workflow/contracts';
import { request } from './client';
export default function History({ id }: { id: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, set] = useState<HistoryItem[]>([]),
    [offset, page] = useState(0),
    [message, tell] = useState('');
  async function load(start: number) {
    tell('Loading history…');
    try {
      set(await request<HistoryItem[]>({ action: 'history', id, offset: start }));
      page(start);
      tell('');
    } catch (e) {
      tell(e instanceof Error ? e.message : 'Unable to load history');
    }
  }
  return (
    <>
      <button
        aria-label="Run history"
        title="Run history"
        onClick={() => {
          dialog.current?.showModal();
          void load(0);
        }}
      >
        <Clock />
      </button>
      <dialog className="runner" ref={dialog} aria-label="Run history">
        <div className="row">
          <h2>Run history</h2>
          <button aria-label="Close history" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <p>Local PostgreSQL · Test runs only · Input and output values excluded</p>
        {message ? (
          <p>{message}</p>
        ) : items.length === 0 ? (
          <p>No tests yet. Save this draft and run a test to see its history.</p>
        ) : (
          items.slice(0, 10).map((item) => (
            <details key={item.id}>
              <summary>
                <strong className={item.state === 'Succeeded' ? 'good' : 'bad'}>
                  {item.state}
                </strong>
                {new Date(item.created).toLocaleString()}
                <span>{item.steps.length} steps</span>
              </summary>
              <p>
                {item.name} · Run {item.id}
              </p>
              {item.steps.map((s) => (
                <p className="row" key={s.node}>
                  <strong>{item.graph.nodes.find((n) => n.id === s.node)?.data.label}</strong>
                  <span>
                    {s.state}
                    {s.simulated ? ' · Simulated' : ''}
                    {s.branch ? ' · ' + s.branch : ''}
                  </span>
                </p>
              ))}
              <details>
                <summary>Workflow snapshot</summary>
                <pre>{JSON.stringify(item.graph, null, 2)}</pre>
              </details>
            </details>
          ))
        )}
        <div className="row">
          {offset > 0 && (
            <button disabled={!!message} onClick={() => load(offset - 10)}>
              Newer
            </button>
          )}
          {items.length > 10 && (
            <button disabled={!!message} onClick={() => load(offset + 10)}>
              Older
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}
