import { useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import type { Graph, Publication } from '@workflow/contracts';
import { request } from './client';
type Snapshot = { name: string; graph: Graph };
export default function Versions({
  id,
  revision,
  dirty,
  restore,
}: {
  id: string;
  revision: number;
  dirty: boolean;
  restore: (s: Snapshot) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, list] = useState<Publication[]>([]),
    [offset, page] = useState(0),
    [message, tell] = useState(''),
    [busy, wait] = useState(false),
    [raw, input] = useState('{}');
  async function submit(work: () => Promise<void>) {
    wait(true);
    tell('');
    try {
      await work();
    } catch (e) {
      tell(e instanceof Error ? e.message : 'Try again');
    } finally {
      wait(false);
    }
  }
  async function load(start: number) {
    const data = await request<Publication[]>({ action: 'versions', id, offset: start });
    list(data);
    page(start);
  }
  return (
    <>
      <button
        title="Published versions"
        className="versionsToggle"
        onClick={() => {
          dialog.current?.showModal();
          void submit(() => load(0));
        }}
      >
        <Layers />
        <span>Versions</span>
      </button>
      <dialog className="versionsPanel" ref={dialog}>
        <header>
          <h2>Published versions</h2>
          <button onClick={() => dialog.current?.close()}>Close</button>
        </header>
        <p>
          Publishing freezes the saved draft for local tests. Existing schedules stay unchanged.
        </p>
        <button
          className="primary"
          disabled={busy || dirty || !revision || rows.some((r) => r.revision === revision)}
          onClick={() =>
            void submit(async () => {
              const result = await request<Publication>({ action: 'publish', id, revision });
              await load(0);
              tell('Published v' + result.publication);
            })
          }
        >
          {dirty || !revision
            ? 'Save your draft first'
            : rows.some((r) => r.revision === revision)
              ? 'Already published'
              : 'Publish saved draft'}
        </button>
        {rows.length > 0 && (
          <label>
            Sample JSON for tests
            <textarea value={raw} maxLength={16000} onChange={(e) => input(e.target.value)} />
          </label>
        )}
        <div role="status">{busy ? 'Working…' : message}</div>
        {!busy && !message && !rows.length && <p>No versions published yet.</p>}
        {rows.slice(0, 10).map((r) => (
          <article key={r.id}>
            <strong>
              v{r.publication} · {r.name}
            </strong>
            <p>
              {r.count} steps · {new Date(r.published).toLocaleString()}
            </p>
            <footer>
              <button
                disabled={busy}
                onClick={() =>
                  void submit(async () => {
                    await request({
                      action: 'testVersion',
                      id,
                      version: r.id,
                      requestId: crypto.randomUUID(),
                      raw,
                    });
                    tell('Queued v' + r.publication + '. See Run history for results.');
                  })
                }
              >
                Test v{r.publication}
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  void submit(async () => {
                    if (dirty && !confirm('Replace unsaved edits with this version?')) return;
                    const item = await request<Snapshot>({ action: 'version', id, version: r.id });
                    restore(item);
                    dialog.current?.close();
                  })
                }
              >
                Restore to editor
              </button>
            </footer>
          </article>
        ))}
        {offset > 0 && (
          <button disabled={busy} onClick={() => void submit(() => load(offset - 10))}>
            Newer
          </button>
        )}
        {rows.length > 10 && (
          <button disabled={busy} onClick={() => void submit(() => load(offset + 10))}>
            Older
          </button>
        )}
      </dialog>
    </>
  );
}
