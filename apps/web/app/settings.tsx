import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Settings2 } from 'lucide-react';
import type { Settings, SettingsCommand } from '@workflow/contracts';
import { account } from './client';
export default function Preferences({
  workspace,
  email,
  rename,
}: {
  workspace: string;
  email: string;
  rename: (name: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [info, set] = useState<Settings>(),
    [busy, wait] = useState(false),
    [message, tell] = useState('');
  async function send(body: SettingsCommand) {
    wait(true);
    tell('');
    try {
      const next = await account<Settings>(body);
      set(next);
      rename(next.name);
      tell(
        {
          profile: 'Changes saved.',
          settings: '',
          grant: 'Member added.',
          revoke: 'Access removed.',
        }[body.action],
      );
    } catch (e) {
      tell(e instanceof Error ? e.message : 'Try again');
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button
        title="Account settings"
        onClick={() => {
          set(undefined);
          dialog.current?.showModal();
          void send({ action: 'settings', workspace });
        }}
      >
        <Settings2 />
        <span>Account settings</span>
      </button>
      {createPortal(
        <dialog ref={dialog} className="identity preferences">
          <header>
            <h2>Account settings</h2>
            <button onClick={() => dialog.current?.close()}>Close</button>
          </header>
          <p>{email}</p>
          {info && (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void send({
                    action: 'profile',
                    workspace,
                    display: String(f.get('display')),
                    name: String(f.get('name')),
                  });
                }}
              >
                <label>
                  Display name
                  <input name="display" required maxLength={60} defaultValue={info.display} />
                </label>
                <label>
                  Workspace name · Owner
                  <input name="name" required maxLength={60} defaultValue={info.name} />
                </label>
                <button type="submit" disabled={busy}>
                  Save changes
                </button>
              </form>
              <h3>Workspace members</h3>
              <p>
                Members can see workflow names and step types only. Share your own ID to join
                another workspace.
              </p>
              <label>
                Your account ID
                <input readOnly value={info.id} onFocus={(e) => e.target.select()} />
              </label>
              {info.members.map((m) => (
                <div className="member" key={m.id}>
                  <span>
                    {m.display || 'Member'}
                    <br />
                    <small>{m.id}</small>
                  </span>
                  <button
                    disabled={busy}
                    onClick={() => void send({ action: 'revoke', member: m.id, workspace })}
                  >
                    Remove
                  </button>
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void send({ action: 'grant', member: String(f.get('member')).trim(), workspace });
                  e.currentTarget.reset();
                }}
              >
                <label>
                  Member account ID
                  <input
                    required
                    name="member"
                    placeholder="Paste a Relay account ID"
                    pattern="[0-9a-fA-F-]{36}"
                  />
                </label>
                <button disabled={busy} type="submit">
                  Add read-only member
                </button>
              </form>
              <h3>Shared with me</h3>
              {!info.shared.length && <p>No shared workspaces yet.</p>}
              {info.shared.map((s) => (
                <details key={s.workspace}>
                  <summary>{s.name} · Member</summary>
                  {!s.workflows.length && <p>No workflows yet.</p>}
                  {s.workflows.map((w, i) => (
                    <p key={i}>
                      <strong>{w.name}</strong>
                      <br />
                      {w.steps.join(' → ')}
                    </p>
                  ))}
                </details>
              ))}
            </>
          )}
          <div role="status">{busy ? 'Working…' : message}</div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
