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
test('private staging enforces access, filters cookies and pins the Render destination', async () => {
  vi.stubEnv('VERCEL', '1');
  vi.stubEnv('RELAY_WEB_KEY', secret);
  vi.stubEnv('RELAY_STAGING_PASSWORD', password);
  const fake = vi.fn(
    async (url: string, init: RequestInit) =>
      new Response('{}', { status: url && init.method === 'POST' ? 200 : 400 }),
  );
  vi.stubGlobal('fetch', fake);
  expect(proxy(request(false))?.status).toBe(401);
  expect(proxy(request())).toBeUndefined();
  expect((await forward(request(false), 'account')).status).toBe(403);
  expect((await forward(request(true, 'https://other.vercel.app'), 'account')).status).toBe(403);
  expect(fake).not.toHaveBeenCalled();
  expect((await forward(request(), 'account')).status).toBe(200);
  expect(fake.mock.calls[0]?.[0]).toBe('https://relay-scheduler.onrender.com/api/account');
  const headers = new Headers(fake.mock.calls[0]?.[1].headers);
  expect(headers.get('cookie')).toBe(cookie);
  expect(headers.get('authorization')).toBe('Bearer ' + secret);
});
