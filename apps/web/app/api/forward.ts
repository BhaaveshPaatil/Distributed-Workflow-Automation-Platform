import { stagingAccess } from '../../staging';

export async function forward(req: Request, path: 'account' | 'workspace') {
  const host = req.headers.get('host');
  const origin = req.headers.get('origin');
  const key = process.env.RELAY_WEB_KEY;
  const binding = process.env.RELAY_API_URL;
  const cloud = process.env.VERCEL === '1' || !!key || !!binding;
  if (cloud && !binding)
    return Response.json({ error: 'Internal API binding unavailable' }, { status: 503 });
  if (cloud && !stagingAccess(req))
    return Response.json({ error: 'Private preview access required' }, { status: 403 });
  if (cloud && (!key || !/^[a-f0-9]{64}$/.test(key)))
    return Response.json(
      { error: 'Invalid server configuration. Check RELAY_WEB_KEY.' },
      { status: 503 },
    );
  const localHost =
    cloud && process.env.NODE_ENV === 'development'
      ? (req.headers.get('x-forwarded-host') ?? host)
      : host;
  const local =
    (process.env.NODE_ENV !== 'production' || !cloud) &&
    /^(localhost|127\.0\.0\.1):\d+$/.test(localHost ?? '') &&
    origin === 'http://' + localHost;
  const hosted =
    cloud &&
    [host, process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL].some(
      (domain) => domain && origin === 'https://' + domain,
    );
  if (!origin || (!hosted && !local) || req.headers.get('content-type') !== 'application/json')
    return Response.json({ error: 'Invalid request origin or format' }, { status: 403 });
  const limit = path === 'account' ? 4096 : 2000000;
  if (Number(req.headers.get('content-length') ?? 0) > limit)
    return Response.json({ error: 'Request too large' }, { status: 413 });
  try {
    const body = await req.arrayBuffer();
    if (body.byteLength > limit)
      return Response.json({ error: 'Request too large' }, { status: 413 });
    const base = new URL(binding ?? 'http://127.0.0.1:3100/');
    if (!base.pathname.endsWith('/')) base.pathname += '/';
    const response = await fetch(new URL('api/' + path, base).href, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        ...(cloud ? { authorization: 'Bearer ' + key } : {}),
        cookie:
          req.headers.get('cookie')?.match(/(?:^|; *)(relay_session=[a-f0-9]{64})(?:;|$)/)?.[1] ??
          '',
        'x-relay-workspace': req.headers.get('x-relay-workspace') ?? 'local-preview',
      },
      body,
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(cloud ? 75000 : 15000),
    });
    if (!response.ok && !response.headers.get('content-type')?.includes('application/json')) {
      const trace = response.headers.get('x-vercel-id');
      return Response.json(
        {
          error:
            'Relay API failed (HTTP ' +
            response.status +
            '). Check Vercel Logs for /api/' +
            path +
            (trace ? ' — request ' + trace : ''),
        },
        { status: response.status, headers: { 'cache-control': 'no-store' } },
      );
    }
    const headers = new Headers({
      'content-type': 'application/json',
      'cache-control': 'no-store',
    });
    const cookie = response.headers.get('set-cookie');
    if (cookie) headers.set('set-cookie', cookie);
    return new Response(response.body, { status: response.status, headers });
  } catch {
    return Response.json(
      {
        error: cloud
          ? 'The cloud service may be starting. Try again in a minute.'
          : 'Start the local API with pnpm api and reload.',
      },
      { status: 503 },
    );
  }
}
