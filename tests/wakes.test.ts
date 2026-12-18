import { expect, test } from 'vitest';
import { wakePlan } from '../apps/api/wake-plan.ts';

test('shares daily UTC callbacks and rejects unsafe or over-budget plans', () => {
  const origin = 'https://relay.example.org';
  expect(wakePlan(origin, ['03:30', '03:30'])).toEqual([
    {
      scheduleId: 'relay-tick-0330',
      destination: origin + '/api/qstash/tick',
      cron: '30 3 * * *',
      body: '{}',
      retries: 1,
    },
  ]);
  expect(() => wakePlan(origin, ['24:00'])).toThrow();
  expect(() => wakePlan('http://localhost', ['00:00'])).toThrow();
  expect(() =>
    wakePlan(
      origin,
      Array.from({ length: 11 }, (_, i) => '12:' + String(i + 10)),
    ),
  ).toThrow();
});
