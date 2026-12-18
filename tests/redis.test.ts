import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it('rejects a missing REST token', async () => {
  vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://example.upstash.io');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
  await expect(import('../lib/redis.ts')).rejects.toThrow('Missing Upstash');
});

it('rejects unrelated hosts before sending credentials', async () => {
  vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://test.upstash.io.example.org');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'fixture');
  await expect(import('../lib/redis.ts')).rejects.toThrow('Invalid Upstash');
});
