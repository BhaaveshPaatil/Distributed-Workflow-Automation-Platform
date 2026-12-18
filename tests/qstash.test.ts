import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.stubEnv('QSTASH_URL', 'https://qstash-eu-central-1.upstash.io');
  vi.stubEnv('QSTASH_TOKEN', 'fixture');
  vi.stubEnv('QSTASH_CURRENT_SIGNING_KEY', 'current');
  vi.stubEnv('QSTASH_NEXT_SIGNING_KEY', 'next');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it('rejects a missing rotation key', async () => {
  vi.stubEnv('QSTASH_NEXT_SIGNING_KEY', '');
  await expect(import('../lib/qstash.ts')).rejects.toThrow('Missing QStash');
});

it('rejects an unexpected API endpoint', async () => {
  vi.stubEnv('QSTASH_URL', 'https://example.org');
  await expect(import('../lib/qstash.ts')).rejects.toThrow('Expected the EU');
});

it('rejects a forged delivery', async () => {
  const { qstashReceiver } = await import('../lib/qstash.ts');
  await expect(
    qstashReceiver.verify({ signature: 'forged', body: '{}', url: 'https://example.org/job' }),
  ).rejects.toThrow();
});
it('verifies requests without granting cloud schedule management access', async () => {
  vi.stubEnv('QSTASH_TOKEN', undefined);
  vi.stubEnv('QSTASH_URL', undefined);
  expect((await import('../lib/qstash-receiver.ts')).qstashReceiver).toBeDefined();
  vi.stubEnv('QSTASH_URL', 'https://qstash-eu-central-1.upstash.io');
  await expect(import('../lib/qstash.ts')).rejects.toThrow('Missing QStash token');
});
