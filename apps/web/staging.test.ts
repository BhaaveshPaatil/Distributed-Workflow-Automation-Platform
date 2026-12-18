import { afterEach, expect, test, vi } from 'vitest';
import { forward } from './app/api/forward.ts';
import { proxy } from './proxy.ts';
const secret = 'a'.repeat(64);
const password = 'b'.repeat(32);
const host = 'relay-fixture.vercel.app';
const origin = 'https://' + host;
const cookie = 'relay_session=' + 'c'.repeat(64);
function request(auth = true, from = origin) {
  return new Request(origin + '/api/account', {
    method: 'POST',
    headers: {
      host,
      origin: from,
      'content-type': 'application/json',
      cookie: 'other=hidden; ' + cookie,
      authorization: auth ? 'Basic ' + Buffer.from('relay:' + password).toString('base64') : '',
    },
    body: '{"action":"who"}',
  });
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
test('private staging enforces access, filters cookies and follows the runtime binding', async () => {
  vi.stubEnv('VERCEL', '1');
  vi.stubEnv('RELAY_WEB_KEY', secret);
  vi.stubEnv('RELAY_STAGING_PASSWORD', password);
  const fake = vi.fn(
    async (url: string, init: RequestInit) =>
      new Response('{}', { status: url && init.method === 'POST' ? 200 : 400 }),
  );
  vi.stubGlobal('fetch', fake);
  vi.stubEnv('RELAY_API_URL', undefined);
  expect((await forward(request(), 'account')).status).toBe(503);
  vi.stubEnv('RELAY_API_URL', 'http://fixture.internal/service/');
  expect(proxy(request(false))?.status).toBe(401);
  const login = proxy(request());
  const issued = login?.headers.get('set-cookie');
  expect(issued).toContain('HttpOnly');
  expect(issued).toContain('SameSite=strict');
  expect((await forward(request(false), 'account')).status).toBe(403);
  expect((await forward(request(true, 'https://other.vercel.app'), 'account')).status).toBe(403);
  expect(fake).not.toHaveBeenCalled();
  const session = request(false);
  session.headers.append('cookie', issued!.split(';')[0]!);
  expect(proxy(session)).toBeUndefined();
  expect((await forward(session.clone(), 'account')).status).toBe(200);
  vi.stubEnv('RELAY_WEB_KEY', 'invalid');
  expect((await forward(session.clone(), 'account')).status).toBe(503);
  vi.stubEnv('RELAY_WEB_KEY', secret);
  vi.stubEnv('RELAY_STAGING_PASSWORD', 'd'.repeat(32));
  expect((await forward(session, 'account')).status).toBe(403);
  vi.stubEnv('RELAY_STAGING_PASSWORD', password);
  expect(fake.mock.calls[0]?.[0]).toBe('http://fixture.internal/service/api/account');
  vi.stubEnv('RELAY_API_URL', 'http://other.internal');
  await forward(request(), 'workspace');
  expect(fake.mock.calls[1]?.[0]).toBe('http://other.internal/api/workspace');
  const headers = new Headers(fake.mock.calls[0]?.[1].headers);
  expect(headers.get('cookie')).toBe(cookie);
  expect(headers.get('authorization')).toBe('Bearer ' + secret);
});
test('local Services proxy checks the forwarded loopback origin only during development', async () => {
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('RELAY_WEB_KEY', secret);
  vi.stubEnv('RELAY_STAGING_PASSWORD', password);
  vi.stubEnv('RELAY_API_URL', 'http://fixture.internal');
  const fake = vi.fn(async () => new Response('{}'));
  vi.stubGlobal('fetch', fake);
  const incoming = request(true, 'http://127.0.0.1:3491');
  incoming.headers.set('host', '[::1]:55789');
  incoming.headers.set('x-forwarded-host', '127.0.0.1:3491');
  expect((await forward(incoming.clone(), 'account')).status).toBe(200);
  vi.stubEnv('NODE_ENV', 'production');
  expect((await forward(incoming, 'account')).status).toBe(403);
  expect(fake).toHaveBeenCalledTimes(1);
});
test('platform failures preserve the status and hide raw server text', async () => {
  vi.stubEnv('RELAY_API_URL', 'https://fixture.internal');
  vi.stubEnv('RELAY_WEB_KEY', secret);
  vi.stubEnv('RELAY_STAGING_PASSWORD', password);
  vi.stubGlobal(
    'fetch',
    async () => new Response('A server error occurred. private details', { status: 500 }),
  );
  const response = await forward(request(), 'account');
  expect(response.status).toBe(500);
  const body = await response.json();
  expect(body.error).toContain('HTTP 500');
  expect(body.error).not.toContain('private details');
  const client = await import('./app/client.ts');
  await expect(client.account({ action: 'who' })).rejects.toThrow('HTTP 500');
});
