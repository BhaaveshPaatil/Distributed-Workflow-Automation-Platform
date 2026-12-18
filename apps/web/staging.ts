import { createHmac, timingSafeEqual } from 'node:crypto';

const cookieName = 'relay_preview';
const maxAge = 8 * 60 * 60;

function password() {
  const pass = process.env.RELAY_STAGING_PASSWORD;
  return pass && /^[a-f0-9]{32}$/.test(pass) ? pass : undefined;
}

function equal(a: string, b: string) {
  const supplied = Buffer.from(a);
  const expected = Buffer.from(b);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function signature(pass: string, expires: string) {
  return createHmac('sha256', Buffer.from(pass, 'hex'))
    .update('relay-preview:' + expires)
    .digest('hex');
}

export function previewSession(req: Request) {
  const pass = password();
  const match = req.headers
    .get('cookie')
    ?.match(/(?:^|; *)relay_preview=(\d{1,12})\.([a-f0-9]{64})(?:;|$)/);
  return !!(
    pass &&
    match?.[1] &&
    match[2] &&
    Number(match[1]) > Math.floor(Date.now() / 1000) &&
    equal(match[2], signature(pass, match[1]))
  );
}

export function stagingAccess(req: Request) {
  const pass = password();
  return !!(
    pass &&
    (previewSession(req) ||
      equal(
        req.headers.get('authorization') ?? '',
        'Basic ' + Buffer.from('relay:' + pass).toString('base64'),
      ))
  );
}

export function previewCookie(req: Request) {
  const pass = password();
  if (!pass || !stagingAccess(req)) return;
  const expires = String(Math.floor(Date.now() / 1000) + maxAge);
  return {
    name: cookieName,
    value: expires + '.' + signature(pass, expires),
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/',
    maxAge,
  };
}
