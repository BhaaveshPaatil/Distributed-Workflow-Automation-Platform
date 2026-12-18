import { path } from './callback.ts';

// One daily UTC wake can serve many workflows. Additional callbacks are opt-in.
export function wakePlan(origin: string, times: string[]) {
  if (!/^https:\/\/[a-z0-9.-]+$/.test(origin) || new URL(origin).origin !== origin)
    throw Error('Provide a public HTTPS origin without a trailing slash');
  const unique = [...new Set(times)].sort();
  if (!unique.length || unique.length > 10) throw Error('Choose 1 to 10 daily UTC times');
  return unique.map((time) => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error('Use HH:MM UTC');
    const [hour, minute] = time.split(':').map(Number);
    return {
      scheduleId: 'relay-tick-' + time.replace(':', ''),
      destination: origin + path,
      cron: minute + ' ' + hour + ' * * *',
      body: '{}',
      retries: 1,
    };
  });
}
