import { test, expect } from 'vitest';
import { readiness } from '../apps/api/readiness.ts';
test('readiness reflects either dependency failing without exposing errors', async () => {
  const ok = async () => {};
  const down = async () => {
    throw Error('secret');
  };
  expect((await readiness(ok, async () => 'PONG')).status).toBe(200);
  for (const r of [
    await readiness(down, async () => 'PONG'),
    await readiness(ok, down),
    await readiness(ok, async () => 'bad'),
  ]) {
    expect(r.status).toBe(503);
    expect(await r.text()).not.toContain('secret');
  }
});
