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
  const [issued, reveal] = useState<{ endpoint: string; secret: string }>();
  const open = useRef(false);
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
          open.current = true;
          reveal(undefined);
          dialog.current?.showModal();
          void submit(() => load(0));
        }}
      >
        <Layers />
        <span>Versions</span>
      </button>
      <dialog
        className="versionsPanel"
        ref={dialog}
        onClose={() => {
          open.current = false;
          reveal(undefined);
        }}
      >
        <header>
          <h2>Published versions</h2>
          <button onClick={() => dialog.current?.close()}>Close</button>
        </header>
        <p>
          Published tests can send approved HTTPS requests. For a Webhook trigger, sign in and
          enable its local URL below.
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
            {r.webhook &&
              typeof window !== 'undefined' &&
              ['localhost', '127.0.0.1'].includes(window.location.hostname) &&
              window.location.port === '3000' && (
                <div className="hookConfig">
                  {r.endpoint ? (
                    <>
                      <label>
                        Local webhook URL
                        <input
                          readOnly
                          onFocus={(e) => e.target.select()}
                          value={'http://127.0.0.1:3100/api/webhooks/' + r.endpoint}
                        />
                      </label>
                      <p>
                        Signed POST requests run this version. Use the PowerShell sender in
                        infrastructure.
                      </p>
                      <button
                        disabled={busy}
                        onClick={() =>
                          void submit(async () => {
                            await request({
                              action: 'disableHook',
                              id,
                              version: r.id,
                              endpoint: r.endpoint,
                            });
                            reveal(undefined);
                            await load(offset);
                            tell('Webhook disabled. Enabling again creates a new address and key.');
                          })
                        }
                      >
                        Disable webhook
                      </button>
                    </>
                  ) : (
                    <button
                      disabled={busy}
                      onClick={() =>
                        void submit(async () => {
                          const key = await request<{ endpoint: string; secret: string }>({
                            action: 'enableHook',
                            id,
                            version: r.id,
                          });
                          if (open.current) reveal(key);
                          await load(offset);
                          tell('Webhook enabled. Copy the signing key now.');
                        })
                      }
                    >
                      Enable local webhook
                    </button>
                  )}
                  {issued && issued.endpoint === r.endpoint && (
                    <>
                      <label>
                        Signing key (shown once)
                        <input
                          type="password"
                          readOnly
                          autoComplete="off"
                          value={issued.secret}
                          onFocus={(e) => e.target.select()}
                        />
                      </label>
                      <button
                        onClick={() =>
                          void submit(async () => {
                            await navigator.clipboard.writeText(issued.secret);
                            tell('Signing key copied. Keep it private.');
                          })
                        }
                      >
                        Copy signing key
                      </button>
                      <p>Copy before closing. If lost, disable and enable again.</p>
                    </>
                  )}
                </div>
              )}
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
