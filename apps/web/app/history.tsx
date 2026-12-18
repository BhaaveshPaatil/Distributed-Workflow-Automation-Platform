import { TelegramReview, AttemptList, advice, elapsed } from './run-details';
import { useRef, useState } from 'react';
import { History as Clock, X } from 'lucide-react';
import type { HistoryItem } from '@workflow/contracts';
import { request } from './client';
export default function History({ id }: { id: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, set] = useState<HistoryItem[]>([]),
    [offset, page] = useState(0),
    [message, tell] = useState('');
  const [workers, monitor] = useState<{ worker: string }[]>([]);
  async function load(start: number) {
    tell('Loading history…');
    try {
      monitor(await request<{ worker: string }[]>({ action: 'workers' }));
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
          <button onClick={() => load(offset)}>Refresh</button>
          <button aria-label="Close history" onClick={() => dialog.current?.close()}>
            <X />
          </button>
        </div>
        <div className="workers" role="status">
          {workers.length
            ? workers.map((w) => <span key={w.worker}>{w.worker}</span>)
            : 'No worker heartbeat in the last 12 seconds'}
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
                <strong
                  className={
                    item.state === 'Succeeded' ? 'good' : item.state === 'Failed' ? 'bad' : ''
                  }
                >
                  {item.state}
                  {item.steps.some((s) => s.delivery && !s.delivery.decision) &&
                    ' · Review Telegram'}
                </strong>
                {new Date(item.created).toLocaleString()}
                <span>
                  {item.steps.length} steps / {elapsed(item.duration)}
                </span>
              </summary>
              <p>
                {item.name}
                {item.publication ? ' v' + item.publication : ''} · Run {item.id}
              </p>
              {item.reason && (
                <p>
                  {item.reason} {advice(item.reason)}
                </p>
              )}
              {item.steps.map((s) => (
                <div className="stepHistory" key={s.node}>
                  <p className="row">
                    <strong>{item.graph.nodes.find((n) => n.id === s.node)?.data.label}</strong>
                    <span>
                      {s.state}
                      {s.attempts > 0 ? ' / Attempts ' + s.attempts : ''}
                      {s.simulated ? ' · Simulated' : ''}
                      {s.branch ? ' · ' + s.branch : ''}
                    </span>
                  </p>
                  {s.manual && (
                    <p>
                      <strong>Live Telegram · {s.manual}</strong>
                      {s.manual === 'uncertain'
                        ? ' — Check the chat. Do not resend.'
                        : s.manual === 'limited'
                          ? ' — Bot rate limit reached.'
                          : ''}
                    </p>
                  )}
                  <TelegramReview
                    delivery={s.delivery}
                    run={item.id}
                    node={s.node}
                    refresh={() => void load(offset)}
                  />
                  <AttemptList log={s.log} />
                </div>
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
