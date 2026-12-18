import { test, expect } from 'vitest';
import { defaultHttp, readUrl } from '@workflow/contracts';
import { executeHttp, publicAddress, target } from './index.ts';
const yes = async () => true;
test('only approved plain HTTPS reads use a validated socket destination', async () => {
  const url = 'https://api.example.org/order';
  const addresses = ['93.184.216.34', '2606:4700:4700::1111'];
  expect(target(url, [url], addresses)).toMatchObject({
    hostname: addresses[0],
    servername: 'api.example.org',
    path: '/order',
  });
  expect(target(url, [], addresses)).toBeNull();
  for (const ip of [
    '127.0.0.1',
    '10.0.0.1',
    '192.168.1.1',
    '100.64.0.1',
    '169.254.169.254',
    '168.63.129.16',
    '::1',
    '::ffff:127.0.0.1',
    'fe80::1',
    'fc00::1',
    '2001:db8::1',
    '64:ff9b::a00:1',
    '2002::1',
    '0.0.0.0',
  ]) {
    expect(publicAddress(ip)).toBe(false);
    expect(target(url, [url], [...addresses, ip])).toBeNull();
  }
  for (const raw of [
    'http://api.example.org/',
    'https://127.1/',
    'https://0x7f000001/',
    'https://[::1]/',
    'https://user@api.example.org/',
    'https://api.example.org/a?key=x',
    'https://api.example.org:444/',
    'file:///test',
  ])
    expect(readUrl(raw)).toBeNull();
  expect((await executeHttp({ ...defaultHttp, mode: 'public', url }, null, yes, false)).ok).toBe(
    false,
  );
  expect(
    (await executeHttp({ ...defaultHttp, mode: 'public', method: 'POST', url }, null, yes, true))
      .ok,
  ).toBe(false);
});
test('worker-owned fixture accepts bounded GET and JSON POST', async () => {
  expect(await executeHttp(defaultHttp, { secret: 'omitted' }, yes, false)).toMatchObject({
    ok: true,
    status: 200,
    body: { method: 'GET', received: null, order: { total: 75 } },
  });
  const input = { name: 'नमस्ते' };
  expect(
    await executeHttp({ ...defaultHttp, method: 'POST', language: 'hi' }, input, yes, false),
  ).toMatchObject({ ok: true, body: { received: input, language: 'hi' } });
  expect(
    (await executeHttp({ ...defaultHttp, method: 'POST' }, 'x'.repeat(16001), yes, false)).ok,
  ).toBe(false);
});
test('rejects redirects, response overflow, HTTP errors, timeout and lost lease', async () => {
  for (const [fixture, error] of [
    ['redirect', 'redirects'],
    ['oversize', '64 KiB'],
    ['error', '503'],
    ['slow', 'deadline'],
  ]) {
    expect(
      await executeHttp({ ...defaultHttp, fixture, timeoutMs: 500 }, null, yes, false),
    ).toMatchObject({ ok: false, error: expect.stringContaining(error!) });
  }
  expect((await executeHttp(defaultHttp, null, async () => false, false)).ok).toBe(false);
});
