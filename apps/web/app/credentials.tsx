import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { KeyRound } from 'lucide-react';
import {
  normalizeTelegramToken,
  telegramTokenPattern,
  credentialSecret,
  type CredentialInfo,
} from '@workflow/contracts';
import { request } from './client';

export default function Credentials({
  onBot,
  initialName,
}: { onBot?: (row: CredentialInfo) => void; initialName?: string | undefined } = {}) {
  const [adding, add] = useState(false);
  const [loaded, ready] = useState(false);

  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, set] = useState<CredentialInfo[]>([]);
  const [editing, edit] = useState<CredentialInfo>();
  const [removing, remove] = useState<CredentialInfo>();
  const [busy, pending] = useState(false);
  const [active, show] = useState(false);
  const [message, tell] = useState('');
  async function refresh(command?: { action: string; label?: string; [key: string]: unknown }) {
    pending(true);
    let changed = false;
    tell('');
    try {
      if (command) {
        await request(command);
        changed = true;
        search('');
        add(false);
        edit(undefined);
        remove(undefined);
        tell(
          removing
            ? 'Key removed from Relay. Workflows using it need a new key.'
            : editing
              ? 'Changes saved. Existing connections kept.'
              : 'Key saved in Relay.',
        );
      }
      const next = await request<CredentialInfo[]>({ action: 'credentials' });
      set(next);
      ready(true);
      if (changed && onBot && command?.label) {
        const saved = next.find(
          (r) => !r.revoked && r.provider === 'telegram' && r.label === command.label,
        );
        if (saved) {
          onBot(saved);
          dialog.current?.close();
        }
      }
    } catch (e) {
      if (changed) {
        set([]);
        ready(false);
        tell('Saved. Reopen Credentials to refresh the list.');
        return;
      }
      tell(e instanceof Error ? e.message : 'Unable to access credentials.');
    } finally {
      pending(false);
    }
  }
  const [query, search] = useState('');
  useEffect(() => {
    if (onBot) return;
    let current = true;
    request<CredentialInfo[]>({ action: 'credentials' })
      .then((data) => {
        if (current) {
          set(data);
          ready(true);
        }
      })
      .catch(() => {
        if (current) tell('Unable to load keys. Refresh the page to check your session.');
      });
    return () => {
      current = false;
    };
  }, [onBot]);
  const matches = rows.filter(
    (row) =>
      !row.revoked &&
      [row.label, row.provider, ...row.usage]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const content = (active || !onBot) && (
    <>
      <div role="status">{busy ? 'Working…' : message}</div>
      {!adding && !editing && !removing && loaded && (
        <>
          <h3>Saved keys ({rows.filter((r) => !r.revoked).length})</h3>
          {!rows.some((r) => !r.revoked) && (
            <p>No active keys. Add a new key to connect a workflow.</p>
          )}
          {query && !matches.length && <p>No matching saved keys.</p>}
          {matches.map((row) => (
            <article key={row.id}>
              <strong>{row.label}</strong>
              <p className="saved-key">
                Saved · {row.provider === 'telegram' ? 'Telegram bot' : 'General'}
              </p>
              <small>Updated {new Date(row.updated).toLocaleString()}</small>
              <p>
                {row.usage.length
                  ? 'Used by ' + row.usage.join(', ')
                  : 'No workflow connected yet.'}
              </p>
              <small>
                The key is hidden. Updating it keeps the connection but requires reconnecting saved
                Telegram chats.
              </small>
              <div className="member">
                <button
                  disabled={busy}
                  onClick={() => {
                    edit(row);
                    tell('');
                  }}
                >
                  Update key
                </button>
                <button
                  disabled={busy}
                  className="danger"
                  onClick={() => {
                    remove(row);
                    tell('');
                  }}
                >
                  Remove from Relay…
                </button>
              </div>
            </article>
          ))}
          {rows.some((r) => r.revoked) && (
            <details>
              <summary>Removed keys ({rows.filter((r) => r.revoked).length})</summary>
              {rows
                .filter((r) => r.revoked)
                .map((r) => (
                  <p key={r.id}>
                    {r.label} · Removed {new Date(r.updated).toLocaleString()} ·{' '}
                    {r.usage.join(', ') || 'No references'}
                  </p>
                ))}
            </details>
          )}
        </>
      )}
      {removing ? (
        <div>
          <h3>Remove {removing.label} from Relay?</h3>
          <p>{removing.usage?.join(', ')}</p>
          <p>
            This permanently erases the saved key. Connected steps will fail. To change a token,
            cancel and choose Update key. It stays valid with the provider until you revoke it
            there.
          </p>
          <div className="member">
            <button disabled={busy} onClick={() => remove(undefined)}>
              Cancel
            </button>
            <button
              disabled={busy}
              className="danger"
              onClick={() =>
                void refresh({
                  action: 'revokeCredential',
                  id: removing.id,
                  revision: removing.revision,
                })
              }
            >
              Yes, remove key
            </button>
          </div>
        </div>
      ) : (
        (adding || editing) && (
          <form
            key={editing?.id ?? 'new'}
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const values = new FormData(form);
              const provider = editing?.provider ?? (onBot ? 'telegram' : values.get('provider'));
              const label = String(values.get('label')).trim(),
                raw = String(values.get('secret'));
              const field = form.elements.namedItem('secret') as HTMLInputElement;
              const parsed = credentialSecret.safeParse(
                provider === 'telegram' ? normalizeTelegramToken(raw) : raw,
              );
              if (
                provider === 'telegram' &&
                (!parsed.success || !telegramTokenPattern.test(parsed.data))
              ) {
                tell(
                  'Paste the BotFather token only. It starts with numbers, followed by a colon and a long code. Leave out the bot name and any links.',
                );
                field.focus();
                field.select();
                return;
              }
              if (!parsed.success) {
                tell(parsed.error.issues[0]!.message);
                field.focus();
                field.select();
                return;
              }
              const secret = parsed.data;
              if (label.includes(secret)) {
                tell('Choose a public name that does not include the key.');
                return;
              }
              field.value = '';
              void refresh(
                editing
                  ? {
                      action: 'replaceCredential',
                      provider,
                      id: editing.id,
                      revision: editing.revision,
                      label,
                      secret,
                    }
                  : { action: 'createCredential', provider, label, secret },
              );
            }}
          >
            <p>
              {editing
                ? 'Paste the new value to keep existing workflow connections.'
                : 'Relay encrypts the key locally. You can update it later.'}
            </p>
            <label>
              Service
              <select
                name="provider"
                disabled={!!editing || !!onBot}
                defaultValue={editing?.provider ?? (onBot ? 'telegram' : 'general')}
              >
                <option value="general">General</option>
                <option value="telegram">Telegram bot</option>
              </select>
            </label>
            <label>
              Key name
              <input
                name="label"
                required
                pattern="[A-Za-z0-9 _.\-]+"
                maxLength={60}
                placeholder="Example service"
                defaultValue={editing?.label ?? initialName ?? ''}
              />
            </label>
            <label>
              {editing ? 'New API key' : 'API key'}
              <input
                name="secret"
                required
                type="password"
                autoComplete="new-password"
                maxLength={4096}
                spellCheck={false}
                placeholder="Paste your key here"
              />
            </label>
            <button type="submit" disabled={busy}>
              {editing ? 'Save changes' : onBot ? 'Save and select bot' : 'Save new key'}
            </button>
            <button
              disabled={busy}
              type="button"
              onClick={() => {
                if (onBot) dialog.current?.close();
                edit(undefined);
                add(false);
                tell('');
              }}
            >
              Cancel
            </button>
          </form>
        )
      )}
    </>
  );
  if (!onBot)
    return (
      <div className="identity preferences vault credential-page">
        <div className="heading">
          <h1>
            {editing
              ? 'Update saved key'
              : adding
                ? 'Add a key'
                : removing
                  ? 'Remove a key'
                  : 'Credentials'}
          </h1>
          {!adding && !editing && !removing && loaded && (
            <button
              className="vault-primary"
              onClick={() => {
                add(true);
                tell('');
              }}
            >
              + Add new key
            </button>
          )}
        </div>
        {!adding && !editing && !removing && (
          <>
            <p>
              Manage private keys for this workspace. Updating a key keeps its workflow connections.
            </p>
            {!loaded && !message && <p>Loading saved keys…</p>}
            {loaded && rows.some((r) => !r.revoked) && (
              <input
                type="search"
                aria-label="Search credentials"
                placeholder="Search by key, service or workflow"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            )}
          </>
        )}
        {content}
      </div>
    );
  return (
    <>
      <button
        disabled={busy}
        title="Add Telegram bot"
        onClick={() => {
          set([]);
          ready(false);
          add(true);
          show(true);
          dialog.current?.showModal();
          void refresh();
        }}
      >
        <KeyRound />
        <span>Add Telegram bot</span>
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          className="identity preferences vault"
          aria-label="Credentials"
          onClose={() => {
            show(false);
            edit(undefined);
            remove(undefined);
            set([]);
            tell('');
          }}
        >
          <header>
            <h2>{editing ? 'Update saved key' : adding ? 'Add a key' : 'Credentials'}</h2>
            <button onClick={() => dialog.current?.close()}>Close</button>
          </header>
          {content}
        </dialog>,
        document.body,
      )}
    </>
  );
}
