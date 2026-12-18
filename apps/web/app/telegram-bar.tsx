import { useEffect, useRef, useState } from 'react';
import { CalendarClock, Send } from 'lucide-react';
import {
  telegramAt,
  telegramTemplate,
  manualTelegram,
  type TelegramStatus,
} from '@workflow/contracts';
import { request } from './client';
import ScheduleFields from './schedule-fields';
type Destination = {
  label: string;
  chat: string | null;
  revision: number;
  next: string | null;
  zone: string | null;
  automatic: boolean;
};
type Props = { id: string; node: string; credential: string; revision: number; saved: boolean };
export default function TelegramBar({ id, node, credential, revision, saved }: Props) {
  const [destination, setDestination] = useState<Destination>();
  const [chat, setChat] = useState('');
  const [code, setCode] = useState('');
  const [source, setText] = useState('Hello from Relay');
  const [fields, setFields] = useState(new Map<string, string>());
  const [expanded, expand] = useState(false);
  const template = telegramTemplate(source, fields);
  const text = template.text;
  const localText = () =>
    template.dynamic
      ? telegramAt(text, new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone)
      : text;

  const [panel, show] = useState<'chat' | 'schedule'>('chat');
  const [busy, setBusy] = useState(false);
  const [notice, tell] = useState('');
  const [error, warn] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const base = { id, node, credential };
  async function load() {
    const result = await request<Destination>({ action: 'telegramDestination', ...base });
    setDestination(result);
    return result;
  }
  useEffect(() => {
    let active = true;
    setDestination(undefined);
    tell('');
    warn('');
    if (saved)
      request<Destination>({ action: 'telegramDestination', id, node, credential })
        .then((d) => {
          if (active) setDestination(d);
        })
        .catch(() => {
          if (active) tell('Select an active Telegram bot and save the draft.');
        });
    return () => {
      active = false;
    };
  }, [saved, id, node, credential, revision]);
  async function perform(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    warn('');
    tell('');
    try {
      await work();
    } catch (e) {
      const why = e instanceof Error ? e.message : 'Check run history before retrying.';
      if (dialog.current?.open) warn(why);
      else tell(why);
    } finally {
      setBusy(false);
    }
  }
  function open(kind: 'chat' | 'schedule') {
    show(kind);
    warn('');
    setChat(destination?.chat ?? '');
    setCode('relay-' + crypto.randomUUID().replaceAll('-', '').slice(0, 12));
    dialog.current?.showModal();
  }
  async function connect(value: string | null) {
    const updated = await request<Destination>({
      action: 'saveTelegramDestination',
      ...base,
      revision: destination?.revision,
      chat: value,
    });
    setDestination(updated);
    if (panel === 'schedule' && value) return;
    dialog.current?.close();
    tell(value ? 'Chat saved. Run & send delivers immediately.' : 'Chat removed.');
  }
  async function run(form?: HTMLFormElement) {
    if (!destination?.chat || !saved || template.error || !text.trim()) return;
    const requestId = crypto.randomUUID();
    const values = form ? new FormData(form) : null;
    await request({
      action: 'runTelegram',
      ...base,
      workflowRevision: revision,
      revision: destination.revision,
      chat: destination.chat,
      requestId,
      confirm: true,
      text: values ? text : localText(),
      schedule: values
        ? {
            calendar: template.dynamic ? true : undefined,
            cron: values.get('cron'),
            zone: values.get('zone'),
          }
        : undefined,
    });
    if (values) {
      await load();
      dialog.current?.close();
      tell('Schedule enabled.');
      return;
    }
    tell('Sending…');
    for (let i = 0; i < 40; i++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      const status = await request<{ state: string; receipt?: TelegramStatus; reason?: string }>({
        action: 'progress',
        requestId,
      });
      if (status.receipt === 'sent') {
        tell('Sent to Telegram.');
        return;
      }
      if (status.receipt && !['queued', 'uncertain'].includes(status.receipt)) {
        tell('Delivery ' + status.receipt + '. Check run history.');
        return;
      }
      if (['Failed', 'Cancelled', 'TimedOut'].includes(status.state)) {
        tell(status.reason || status.state);
        return;
      }
    }
    tell('Delivery unconfirmed. Check Telegram and history before retrying.');
  }
  const connected = !!destination?.chat;
  return (
    <div className="telegram-bar">
      <div className="telegram-controls">
        <button disabled={busy || !destination} onClick={() => open('chat')}>
          {connected ? destination.label + ' · ' + destination.chat : 'Connect chat'}
        </button>
        <input
          aria-label="Telegram message"
          placeholder="Message to send"
          maxLength={4096}
          disabled={busy}
          value={source}
          onChange={(e) => {
            setText(e.target.value);
            tell('');
          }}
        />
        <button disabled={busy} aria-expanded={expanded} onClick={() => expand(!expanded)}>
          Fields
        </button>
        <button
          disabled={busy || !destination || (!destination.next && !!template.error)}
          onClick={() => open('schedule')}
        >
          <CalendarClock size={16} />
          {destination?.next ? 'Scheduled' : 'Schedule'}
        </button>
        <button
          className="primary"
          disabled={busy || !connected || !saved || !!template.error}
          onClick={() => void perform(() => run())}
        >
          <Send size={16} />
          Run &amp; send
        </button>
      </div>
      {(expanded || template.fields.length > 0 || template.dynamic) && (
        <div className="message-fields">
          {expanded && (
            <div>
              Insert{' '}
              {['name', 'date', 'time', 'weekday'].map((k) => (
                <button
                  key={k}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setText(source + ' {{' + k + '}}');
                    tell('');
                  }}
                >
                  {k}
                </button>
              ))}{' '}
              or type your own field like {'{{order}}'}.
            </div>
          )}
          {template.fields.map((name) => (
            <label key={name}>
              {name}
              <input
                disabled={busy}
                value={fields.get(name) ?? ''}
                onChange={(e) => {
                  setFields(new Map(fields).set(name, e.target.value));
                  tell('');
                }}
              />
            </label>
          ))}
          {!template.error && (
            <div>
              <strong>Preview </strong>
              {localText()}
            </div>
          )}
        </div>
      )}
      {template.error && <small role="alert">{template.error}</small>}
      <small role="status">
        {!saved
          ? 'Save draft to enable Telegram.'
          : notice ||
            (!connected
              ? 'Connect your private chat once to enable sending.'
              : 'Run & send immediately sends the message above.')}
      </small>
      <dialog
        ref={dialog}
        className="runner"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className="row">
          <h2>{panel === 'chat' ? 'Connect Telegram' : 'Schedule'}</h2>
          <button disabled={busy} onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        {panel === 'schedule' && destination?.next ? (
          <>
            <p>
              {destination.automatic ? 'Automatic Telegram delivery' : 'Workflow schedule'} · Next{' '}
              {new Date(destination.next).toLocaleString()} local time.
            </p>
            <p>
              Changing the message or chat does not change this schedule. Stop it before replacing
              it.
            </p>
            <button
              disabled={busy}
              onClick={() =>
                void perform(async () => {
                  await request({ action: 'disable', id });
                  await load();
                  dialog.current?.close();
                  tell('Schedule stopped.');
                })
              }
            >
              Stop schedule
            </button>
          </>
        ) : panel === 'chat' || !connected ? (
          <>
            <p>Send this code to your bot in Telegram, then click Find and save my chat.</p>
            <pre>{code}</pre>
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                void perform(async () => {
                  const r = await request<{ chat: string }>({
                    action: 'findTelegramChat',
                    id: credential,
                    revision: destination?.revision,
                    code,
                  });
                  await connect(r.chat);
                })
              }
            >
              Find and save my chat
            </button>
            <p>Or enter your private numeric chat ID.</p>
            <input
              aria-label="Private chat ID"
              placeholder="Numeric ID"
              value={chat}
              onChange={(e) => setChat(e.target.value.trim())}
            />
            <button
              disabled={busy || !manualTelegram.shape.chat.safeParse(chat).success}
              onClick={() => void perform(() => connect(chat))}
            >
              Save chat
            </button>
            {connected && (
              <button disabled={busy} onClick={() => void perform(() => connect(null))}>
                Forget chat
              </button>
            )}
            {destination?.next && <p>Existing schedules keep their destination until stopped.</p>}
          </>
        ) : (
          <form
            className="telegram-schedule"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              void perform(() => run(form));
            }}
          >
            <fieldset disabled={busy}>
              <legend>
                {destination?.label} · {destination?.chat}
              </legend>
              {!template.dynamic && <pre>{text}</pre>}
              <ScheduleFields
                telegram
                calendarText={template.dynamic ? text : undefined}
                blocked={busy || !!template.error}
              />
            </fieldset>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </div>
  );
}
