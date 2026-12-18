import { createHmac, createHash } from 'node:crypto';
import { once } from 'node:events';
import { Receiver } from '@upstash/qstash';
import { expect, test, vi } from 'vitest';
import { callbackServer, cloudConfig, path } from '../apps/api/callback.ts';

const origin = 'https://relay.example.org';
const url = origin + path;
const key = 'test-only-signing-key';
const encode = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url');
function sign(body = '{}', sub = url, age = 0) {
  const iat = Math.floor(Date.now() / 1000) - age;
  const payload =
    encode({ alg: 'HS256', typ: 'JWT' }) +
    '.' +
    encode({
      iss: 'Upstash',
      sub,
      iat,
      exp: iat + 300,
      body: createHash('sha256').update(body).digest('base64url'),
    });
  return payload + '.' + createHmac('sha256', key).update(payload).digest('base64url');
}

test('cloud configuration refuses owner credentials and insecure endpoints', () => {
  const env = {
    RELAY_PUBLIC_ORIGIN: origin,
    RELAY_CHECKPOINT_KEY: 'a'.repeat(64),
    DATABASE_URL: 'postgresql://relay_app:fixture@test.neon.tech/neondb?sslmode=verify-full',
  };
  expect(cloudConfig(env).url).toBe(url);
  expect(() => cloudConfig({ ...env, RELAY_PUBLIC_ORIGIN: 'http://example.org' })).toThrow();
  expect(() =>
    cloudConfig({ ...env, DATABASE_URL: env.DATABASE_URL.replace('relay_app', 'neondb_owner') }),
  ).toThrow();
  expect(() =>
    cloudConfig({ ...env, DATABASE_URL: env.DATABASE_URL + '&sslmode=disable' }),
  ).toThrow();
});

test('only verified fresh wake-ups reach the scheduler', async () => {
  const wake = vi.fn<(issued: Date) => Promise<number>>().mockResolvedValue(1);
  const server = callbackServer(
    url,
    new Receiver({ currentSigningKey: key, nextSigningKey: 'next' }),
    wake,
  );
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw Error('No listener');
    const local = 'http://127.0.0.1:' + address.port;
    const post = async (signature: string, body = '{}') =>
      (
        await fetch(local + path, {
          method: 'POST',
          headers: { 'Upstash-Signature': signature },
          body,
        })
      ).status;
    expect((await fetch(local + '/healthz')).status).toBe(204);
    expect((await fetch(local + '/api/workspace')).status).toBe(404);
    expect(await post('forged')).toBe(401);
    expect(await post(sign(), '[]')).toBe(401);
    expect(await post(sign('{}', origin))).toBe(401);
    expect(await post(sign('{}', url, 65))).toBe(401);
    expect(await post(sign('[]'), '[]')).toBe(400);
    expect(await post(sign(), 'x'.repeat(257))).toBe(413);
    expect(wake).not.toHaveBeenCalled();
    wake.mockRejectedValueOnce(Error('offline'));
    const signed = sign();
    expect(await post(signed)).toBe(503);
    expect(await post(signed)).toBe(204);
    expect(wake.mock.calls[0]).toEqual(wake.mock.calls[1]);
  } finally {
    server.close();
  }
});
