import ScheduleFields from './schedule-fields';
import { useState } from 'react';
import { request } from './client';
import { manualTelegram, type CredentialInfo } from '@workflow/contracts';
export default function TelegramSend({
  run,
  node,
  text,
  credential,
}: {
  run: string;
  node: string;
  text: string;
  credential: string;
}) {
  const [bot, select] = useState<CredentialInfo>();
  const [chat, change] = useState('');
  const [feedback, tell] = useState('');
  const [busy, set] = useState(false);
  const [done, finish] = useState(false);
  const [code, newCode] = useState('');
  const [automatic, toggle] = useState(false);
  async function enable(form: HTMLFormElement) {
    if (!validChat || !bot || busy) return;
    const values = new FormData(form);
    set(true);
    try {
      await request({
        action: 'scheduleTelegram',
        confirm: true,
        requestId: run,
        node,
        text,
        chat,
        credential,
        revision: bot.revision,
        cron: values.get('cron'),
        zone: values.get('zone'),
      });
      finish(true);
      tell(
        'Automatic Telegram sends enabled. See Executions → Active schedules to check the next run or stop.',
      );
    } catch (e) {
      tell(e instanceof Error ? e.message : 'Check Active schedules before trying again.');
    } finally {
      set(false);
    }
  }
  async function find() {
    if (!bot) return;
    set(true);
    change('');
    tell('Checking Telegram…');
    try {
      const result = await request<{ chat: string }>({
        action: 'findTelegramChat',
        id: bot.id,
        revision: bot.revision,
        code,
      });
      change(result.chat);
      tell('Private chat found. Review the message before sending.');
    } catch (e) {
      tell(e instanceof Error ? e.message : 'Lookup failed.');
    } finally {
      set(false);
    }
  }
  async function review() {
    set(true);
    try {
      const rows = await request<CredentialInfo[]>({ action: 'credentials' });
      const selected = rows.find(
        (r) => r.id === credential && r.provider === 'telegram' && !r.revoked,
      );
      if (!selected) throw Error('Choose an active Telegram credential.');
      change('');
      newCode('relay-' + crypto.randomUUID().replaceAll('-', '').slice(0, 12));
      toggle(false);
      select(selected);
      tell('');
    } catch (e) {
      tell(e instanceof Error ? e.message : 'Cannot load bot.');
    } finally {
      set(false);
    }
  }
  const validChat = manualTelegram.shape.chat.safeParse(chat).success;
  async function send() {
    if (!validChat) return;
    set(true);
    try {
      await request({
        action: 'sendTelegram',
        confirm: true,
        requestId: run,
        node,
        text,
        chat,
        credential,
        revision: bot?.revision,
      });
      tell('Queued once. Check Run history for the live result.');
    } catch {
      tell(
        'Submission could not be confirmed. Check Run history before taking any further action.',
      );
    } finally {
      finish(true);
      set(false);
    }
  }
  return (
    <section>
      {!done &&
        (!bot ? (
          <button type="button" disabled={busy} onClick={() => void review()}>
            Review a real Telegram send
          </button>
        ) : (
          <>
            <h3>Telegram delivery with {bot.label}</h3>
            <p>
              Only send to a private chat you control. You have five minutes after the test.
              Telegram will receive this exact text.
            </p>
            <pre>{text}</pre>
            <p>
              Send this code to your bot in a private Telegram chat, then click Find my chat. Relay
              checks pending updates for the code.
            </p>
            <pre>{code}</pre>
            <button type="button" disabled={busy} onClick={() => void find()}>
              Find my chat
            </button>
            <p>
              Find my chat fills in the number below. Leave it blank unless you already know your
              numeric chat ID.
            </p>
            <label>
              Private chat ID
              <input
                inputMode="numeric"
                placeholder="Numeric ID only"
                aria-invalid={!!chat && !validChat}
                autoComplete="off"
                disabled={busy}
                value={chat}
                maxLength={16}
                onChange={(e) => {
                  tell('');
                  change(e.target.value.trim());
                }}
              />
            </label>
            {chat && !validChat && (
              <p className="bad" role="alert">
                A bot username cannot receive this message. Send the code above to your bot in
                Telegram, then click Find my chat here.
              </p>
            )}
            <button
              type="button"
              aria-pressed={automatic}
              disabled={busy}
              onClick={() => toggle(!automatic)}
            >
              {automatic ? 'Back to one-time send' : 'Schedule automatic sends'}
            </button>
            {automatic ? (
              <form
                className="telegram-schedule"
                onSubmit={(e) => {
                  e.preventDefault();
                  void enable(e.currentTarget);
                }}
              >
                <fieldset disabled={busy}>
                  <legend>Automatic delivery</legend>
                  <p>
                    Send this exact text to chat {validChat ? chat : '(choose a chat above)'} using{' '}
                    {bot.label}. Later edits to the draft will not change these messages.
                  </p>
                  <pre>{text}</pre>
                  <ScheduleFields telegram blocked={busy || !validChat} />
                </fieldset>
              </form>
            ) : (
              <button type="button" disabled={busy || !validChat} onClick={() => void send()}>
                {validChat ? 'Send real message to ' + chat : 'Send real message'}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                select(undefined);
                tell('');
                change('');
              }}
            >
              Cancel
            </button>
          </>
        ))}
      <p role="status">{feedback}</p>
    </section>
  );
}
