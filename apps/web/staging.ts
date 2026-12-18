import { timingSafeEqual } from 'node:crypto';

export function stagingAccess(req: Request) {
  const pass = process.env.RELAY_STAGING_PASSWORD;
  if (!pass || !/^[a-f0-9]{32}$/.test(pass)) return false;
  const expected = Buffer.from('Basic ' + Buffer.from('relay:' + pass).toString('base64'));
  const supplied = Buffer.from(req.headers.get('authorization') ?? '');
  return supplied.length === expected.length && timingSafeEqual(expected, supplied);
}
