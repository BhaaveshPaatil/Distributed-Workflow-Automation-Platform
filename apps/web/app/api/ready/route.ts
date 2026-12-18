import { stagingAccess } from '../../../staging';

export async function GET(req: Request) {
  if (!stagingAccess(req)) return new Response(null, { status: 403 });
  const key = process.env.RELAY_WEB_KEY;
  const binding = process.env.RELAY_API_URL;
  const unavailable = () =>
    Response.json({ ready: false }, { status: 503, headers: { 'cache-control': 'no-store' } });
  if (!key || !binding) return unavailable();
  try {
    const base = new URL(binding);
    if (!base.pathname.endsWith('/')) base.pathname += '/';
    const response = await fetch(new URL('api/ready', base), {
      headers: { authorization: 'Bearer ' + key },
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    const report = await response.json();
    if (typeof report.postgres !== 'boolean' || typeof report.redis !== 'boolean')
      return unavailable();
    return Response.json(
      {
        ready: response.ok && report.ready === true,
        postgres: report.postgres,
        redis: report.redis,
      },
      { status: response.ok ? 200 : 503, headers: { 'cache-control': 'no-store' } },
    );
  } catch {
    return unavailable();
  }
}
