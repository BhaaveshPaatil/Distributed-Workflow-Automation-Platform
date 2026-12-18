import Credentials from './credentials';
import { useEffect, useState } from 'react';
import { defaultTelegram, type TelegramSettings, type CredentialInfo } from '@workflow/contracts';
import { request } from './client';
export default function TelegramFields({
  privateWorkspace,
  settings = defaultTelegram,
  saved,
  saveDraft,
  change,
}: {
  privateWorkspace: boolean;
  saved: boolean;
  saveDraft: () => void;
  settings: TelegramSettings | undefined;
  change: (s: TelegramSettings) => void;
}) {
  const [rows, set] = useState<CredentialInfo[]>([]);
  const [ready, loaded] = useState(false);
  const keys = rows.filter((r) => !r.revoked && r.provider === 'telegram');
  const current = rows.find((r) => r.id === settings.credentialId);
  const linked = keys.find((r) => r.id === settings.credentialId);
  const [error, warn] = useState('');
  useEffect(() => {
    if (!privateWorkspace) return;
    let active = true;
    request<CredentialInfo[]>({ action: 'credentials' })
      .then((rows) => {
        if (active) {
          set(rows);
          loaded(true);
        }
      })
      .catch(() => {
        if (active) warn('Could not load credentials. Reopen the step to retry.');
      });
    return () => {
      active = false;
    };
  }, [privateWorkspace]);
  return (
    <>
      <p>
        <strong>Telegram</strong>
        <br />
        Use Run &amp; send or Schedule below the canvas. Test only simulates delivery.
      </p>
      <label>
        Bot credential
        <select
          value={settings.credentialId ?? ''}
          onChange={(e) => change({ ...settings, credentialId: e.target.value || undefined })}
        >
          <option value="">Demo bot · No key needed</option>
          {settings.credentialId && !keys.some((k) => k.id === settings.credentialId) && (
            <option disabled value={settings.credentialId}>
              {current?.revoked ? current.label + ' · Removed' : 'Credential unavailable'}
            </option>
          )}
          {keys.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </select>
      </label>
      {error && <p role="alert">{error}</p>}
      {privateWorkspace && ready && (
        <div className="bot-link">
          {linked ? (
            <>
              <strong>Key saved · {linked.label}</strong>
              <p>
                {saved ? 'Connected to this draft.' : 'Save the draft to keep this connection.'}
              </p>
              {!saved && (
                <button type="button" onClick={saveDraft}>
                  Save draft with this bot
                </button>
              )}
            </>
          ) : settings.credentialId ? (
            <p role="alert">
              This key is unavailable.{' '}
              {keys.length
                ? 'Choose a saved bot above or add a new one.'
                : 'Add your current bot token below.'}
            </p>
          ) : (
            <p>Demo mode. Choose a saved bot or add one.</p>
          )}
          <Credentials
            initialName={current?.revoked ? current.label : undefined}
            onBot={(row) => {
              set((old) => [row, ...old.filter((k) => k.id !== row.id)]);
              change({ ...settings, credentialId: row.id });
            }}
          />
        </div>
      )}
      <a href="/#credentials" target="_blank" rel="noopener noreferrer">
        {privateWorkspace ? 'Manage credentials' : 'Sign in to access saved bots'} ↗
      </a>
      {!privateWorkspace && <p>Shared demo · Saved bots are private.</p>}
      <label>
        Simulation preview chat
        <select
          value={settings.chat}
          onChange={(e) =>
            change({ ...settings, chat: e.target.value as TelegramSettings['chat'] })
          }
        >
          <option>Demo chat</option>
          <option>Team updates</option>
        </select>
      </label>
      <label>
        Message source
        <select
          value={settings.source}
          onChange={(e) =>
            change({ ...settings, source: e.target.value as TelegramSettings['source'] })
          }
        >
          <option value="auto">Text or message field</option>
          <option value="text">Previous step as text</option>
          <option value="message">Input message field</option>
        </select>
      </label>
      <p>Use Map before this step to select a different text field.</p>
    </>
  );
}
