import { telegramAt } from '@workflow/contracts';
import { useEffect, useState } from 'react';
import { request } from './client';
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function scheduleCron(
  mode: string,
  time: string,
  weekday: string,
  day: string,
  custom: string,
) {
  if (mode === 'Advanced') return custom.trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return '';
  const [h, m] = time.split(':').map(Number);
  return [m, h, mode === 'Monthly' ? day : '*', '*', mode === 'Weekly' ? weekday : '*'].join(' ');
}
export default function ScheduleFields({
  blocked,
  telegram = false,
  calendarText,
}: {
  blocked: boolean;
  telegram?: boolean;
  calendarText?: string | undefined;
}) {
  const [mode, frequency] = useState('Daily'),
    [time, clock] = useState('09:00'),
    [weekday, week] = useState('1'),
    [day, month] = useState('1'),
    [custom, cronText] = useState('0 9 * * *'),
    [zone, timezone] = useState('Asia/Kolkata');
  const cron = scheduleCron(mode, time, weekday, day, custom);
  const key = JSON.stringify([cron, zone]);
  const [preview, set] = useState<{ key: string; times: string[]; error?: string }>();
  const current = preview?.key === key ? preview : undefined;
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const data = await request<{ times: string[] }>({ action: 'previewSchedule', cron, zone });
        if (active) set({ key, times: data.times });
      } catch (e) {
        if (active)
          set({ key, times: [], error: e instanceof Error ? e.message : 'Preview unavailable' });
      }
    }
    const timer = setTimeout(refresh, 250);
    const interval = setInterval(refresh, 60000);
    return () => {
      active = false;
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [key, cron, zone]);
  return (
    <>
      <label>
        Repeat
        <select value={mode} onChange={(e) => frequency(e.target.value)}>
          {['Daily', 'Weekly', 'Monthly', 'Advanced'].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      {mode === 'Weekly' && (
        <label>
          Day of week
          <select value={weekday} onChange={(e) => week(e.target.value)}>
            {days.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
        </label>
      )}
      {mode === 'Monthly' && (
        <>
          <label>
            Day of month
            <select value={day} onChange={(e) => month(e.target.value)}>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
          {Number(day) > 28 && <p>Months without day {day} are skipped.</p>}
        </>
      )}
      {mode === 'Advanced' ? (
        <label>
          Five-field cron
          <input
            required
            maxLength={80}
            value={custom}
            onChange={(e) => cronText(e.target.value)}
          />
        </label>
      ) : (
        <label>
          Time
          <input type="time" required value={time} onChange={(e) => clock(e.target.value)} />
        </label>
      )}
      <input type="hidden" name="cron" value={cron} />
      <label>
        Time zone
        <select name="zone" value={zone} onChange={(e) => timezone(e.target.value)}>
          {Array.from(
            new Set([
              'Asia/Kolkata',
              'UTC',
              'America/New_York',
              'Europe/London',
              ...Intl.supportedValuesOf('timeZone'),
            ]),
          ).map((z) => (
            <option key={z}>{z}</option>
          ))}
        </select>
      </label>
      <div className="upcoming" role="status">
        <strong>Next 3 runs · {zone}</strong>
        {!current ? (
          'Calculating…'
        ) : current.error ? (
          <span className="failure">{current.error}</span>
        ) : (
          current.times.map((t) => (
            <time key={t} dateTime={t}>
              {new Date(t).toLocaleString('en-GB', {
                timeZone: zone,
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                timeZoneName: 'shortOffset',
              })}
            </time>
          ))
        )}
      </div>
      {calendarText && current?.times[0] && (
        <div>
          First scheduled message
          <pre>{telegramAt(calendarText, new Date(current.times[0]), zone)}</pre>Calendar fields
          update each run. Other values stay fixed.
        </div>
      )}
      {telegram ? (
        <p>
          Each scheduled run can send a real message. Keep Docker and the workers running. Missed
          minutes are skipped. Stop in Executions → Active schedules.
        </p>
      ) : (
        <p>
          Enabling replaces this workflow’s schedule. Relay uses its saved snapshot and sample
          input. Missed minutes are skipped. Keep the workers and Docker running.
        </p>
      )}
      <button type="submit" className="primary" disabled={blocked || !current?.times.length}>
        {telegram ? 'Enable automatic Telegram sends' : 'Enable schedule'}
      </button>
    </>
  );
}
