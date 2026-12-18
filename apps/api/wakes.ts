import { wakePlan } from './wake-plan.ts';

const [origin, ...times] = process.argv.slice(2);
const apply = times.at(-1) === '--apply';
if (apply) times.pop();
const planned = wakePlan(origin ?? '', times);
if (!apply) {
  console.log(JSON.stringify(planned, null, 2));
  console.log('Preview only. No schedules changed.');
} else {
  if (!origin || origin !== process.env.RELAY_PUBLIC_ORIGIN)
    throw Error('Deployment origin mismatch');
  const { qstash } = await import('../../lib/qstash.ts');
  try {
    const schedules = qstash.schedules;
    const existing = await schedules.list();
    const fresh = planned.filter((plan) => {
      const old = existing.find((s) => s.scheduleId === plan.scheduleId);
      if (
        old &&
        (old.destination !== plan.destination || old.cron !== plan.cron || old.body !== plan.body)
      )
        throw Error('Conflicting schedule');
      return !old;
    });
    if (existing.length + fresh.length > 10) throw Error('Schedule limit');
    for (const plan of fresh) await schedules.create(plan);
    console.log('New schedules:', fresh.length);
  } catch {
    throw Error('Check existing QStash schedules, quota and access before retrying.');
  }
}
