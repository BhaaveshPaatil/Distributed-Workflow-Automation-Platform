import { test, expect } from 'vitest';
import { defaultTelegram, schema } from '@workflow/contracts';
import { run } from '@workflow/engine';
import { linear } from './graph';
import { previewStep } from './preview';
import { template } from './portable';
test('Telegram simulation takes mapped text or message and never reports delivery', () => {
  for (const g of [linear(['Manual', 'Telegram']), linear(['Manual', 'Map', 'Telegram'])]) {
    const raw = JSON.stringify({ message: 'Hello Relay' });
    const result = run(g, raw).at(-1)!;
    expect(result).toMatchObject({
      state: 'Succeeded',
      simulated: true,
      output: { chat: 'Demo chat', text: 'Hello Relay', delivered: false, simulated: true },
    });
    expect(previewStep(g, result.id, raw)).toEqual(result);
  }
});
test('invalid Telegram text fails and blocks successors', () => {
  const g = linear(['Manual', 'Telegram', 'Slack']);
  for (const message of [123, null, '  ', 'a'.repeat(4097)]) {
    const results = run(g, JSON.stringify({ message }));
    expect(results.map((r) => r.state)).toEqual(['Succeeded', 'Failed', 'Blocked']);
  }
});
test('Telegram settings reject live destinations and secrets, exports remove references', () => {
  const g = linear(['Manual', 'Telegram']);
  const data = g.nodes[1]!.data;
  const credentialId = crypto.randomUUID();
  data.telegram = { ...defaultTelegram, credentialId, chat: 'Team updates' };
  expect(JSON.stringify(template(g))).not.toContain(credentialId);
  expect(run(g, '{"message":"hello"}').at(-1)?.state).toBe('Failed');
  expect(previewStep(g, '1', '{"message":"hello"}').output).toMatchObject({
    chat: 'Team updates',
    delivered: false,
  });
  for (const patch of [
    { mode: 'live' },
    { token: 'fake' },
    { chat: '123' },
    { credentialId: 'bad' },
  ]) {
    data.telegram = { ...defaultTelegram, ...patch } as typeof defaultTelegram;
    expect(schema.safeParse(g).success).toBe(false);
  }
});
