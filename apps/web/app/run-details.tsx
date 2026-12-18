import { useState } from 'react';
import { request } from './client';
import type { DeliveryReview } from '@workflow/contracts';
import type { Attempt } from '@workflow/contracts';
export function elapsed(ms: number | null) {
  if (ms === null) return 'Unavailable';
  if (ms < 1000) return Math.max(0, ms) + ' ms';
  if (ms < 60000) return (ms / 1000).toFixed(1) + ' s';
  return Math.floor(ms / 60000) + 'm ' + Math.floor((ms % 60000) / 1000) + 's';
}
export function advice(reason: string) {
  if (reason.startsWith('Telegram reply lost')) return '';
  if (reason.startsWith('Telegram credential'))
    return 'Open the Telegram step, select or add a bot, save the draft and run a new test.';
  if (reason.startsWith('Telegram'))
    return 'Map a non-empty string of up to 4096 characters, or provide a message field.';
  if (reason.startsWith('Missing field'))
    return 'Check the selected source and field spelling. If the source is the trigger, add the missing field under Run workflow and test again.';
  if (reason.startsWith('Source ') && reason.endsWith('Skipped'))
    return 'Choose an output available on this branch or move the mapping before the condition.';
  if (reason.startsWith('HTTP status 5'))
    return 'Check service availability. For the local test server, switch the response to the successful order example.';
  if (reason.startsWith('HTTP status '))
    return 'Check the endpoint and the response expected by the HTTP step.';
  if (reason.includes('redirects are disabled'))
    return 'Use an approved final HTTPS destination without redirects.';
  if (reason.includes('HTTP destination blocked'))
    return 'Choose an approved public endpoint or the local test server.';
  if (reason.includes('HTTP input exceeds'))
    return 'Map fewer fields before sending the local POST request.';
  if (reason.includes('JSON response') || reason.includes('uncompressed JSON'))
    return 'Choose a source that returns complete uncompressed JSON.';
  if (reason.includes('not approved'))
    return 'Use the local test server or ask the operator to approve a read-only endpoint.';
  if (reason.includes('HTTP response exceeds')) return 'Choose a smaller JSON response.';
  if (reason.includes('HTTP deadline')) return 'Check the endpoint and timeout in the HTTP step.';
  if (reason.includes('requires a number'))
    return 'Use a JSON number such as 75 instead of the string "75".';
  if (reason.includes('requires a boolean')) return 'Use true or false without quotation marks.';
  if (reason.includes('requires text')) return 'Use a quoted string or change the comparison type.';
  if (reason.includes('deadline'))
    return 'The run reached its time limit. Check queue delays and slow steps before increasing the deadline.';
  if (reason.includes('exhausted'))
    return 'The retry limit was reached. Review the attempts before starting another test.';
  if (reason.includes('recovery limit'))
    return 'Check worker availability and expired attempts before trying again.';
  if (reason.includes('size')) return 'Reduce the trigger input or map only the fields you need.';
  return '';
}
export function AttemptList({ log }: { log: Attempt[] }) {
  return (
    <>
      {log.map((a) => (
        <div className="attempt" key={a.number}>
          <span>
            Attempt {a.number}
            {a.worker ? ' · ' + a.worker : ''}
          </span>
          <time dateTime={a.started}>{new Date(a.started).toLocaleTimeString()}</time>
          <span>
            {a.ended ? elapsed(Date.parse(a.ended) - Date.parse(a.started)) : 'In progress'}
          </span>
          <strong className={a.state === 'Succeeded' ? 'good' : a.state === 'Running' ? '' : 'bad'}>
            {a.state}
          </strong>
        </div>
      ))}
    </>
  );
}
export function localBoundary(day: string, next = false) {
  const date = new Date(day + 'T00:00:00');
  if (next) date.setDate(date.getDate() + 1);
  return date.toISOString();
}

export function TelegramReview({
  delivery,
  run,
  node,
  refresh,
}: {
  delivery?: DeliveryReview | null | undefined;
  run: string;
  node: string;
  refresh: () => void;
}) {
  const [busy, set] = useState(false),
    [error, tell] = useState('');
  if (!delivery) return null;
  if (delivery.decision)
    return (
      <p className="good">
        {delivery.decision === 'confirm'
          ? 'Marked delivered in simulation'
          : 'Telegram simulation retried successfully'}{' '}
        · {new Date(delivery.recorded!).toLocaleString()}
      </p>
    );
  async function resolve(decision: 'confirm' | 'retry') {
    set(true);
    tell('');
    try {
      await request({ action: 'resolveTelegram', requestId: run, node, decision });
      refresh();
    } catch (e) {
      tell(e instanceof Error ? e.message : 'Review failed');
      set(false);
    }
  }
  return (
    <section>
      <strong>Telegram · Delivery uncertain</strong>
      <p>Simulation only. No message was sent. Choose once. The original run stays unchanged.</p>
      <button disabled={busy} onClick={() => void resolve('confirm')}>
        Mark delivered in simulation
      </button>
      {delivery.canRetry ? (
        <button disabled={busy} onClick={() => void resolve('retry')}>
          Retry Telegram simulation
        </button>
      ) : (
        <p>The five-minute retry window has closed.</p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
