import { stagingAccess } from '../../staging';

export async function forward(req: Request, path: 'account' | 'workspace') {
  const host = req.headers.get('host');
  const origin = req.headers.get('origin');
  const key = process.env.RELAY_WEB_KEY;
  const cloud = process.env.VERCEL === '1' || !!key;
  if (cloud && (!key || !/^[a-f0-9]{64}$/.test(key) || !stagingAccess(req)))
    return Response.json({ error: 'Private preview access required' }, { status: 403 });
  if (
    !host ||
    (cloud
      ? !/^[a-z0-9-]+\.vercel\.app$/.test(host)
      : !['127.0.0.1:3000', 'localhost:3000'].includes(host)) ||
    origin !== (cloud ? 'https://' : 'http://') + host ||
    req.headers.get('content-type') !== 'application/json'
  )
    return Response.json({ error: 'Invalid request origin or format' }, { status: 403 });
  const limit = path === 'account' ? 4096 : 2000000;
  if (Number(req.headers.get('content-length') ?? 0) > limit)
    return Response.json({ error: 'Request too large' }, { status: 413 });
  try {
    const body = await req.arrayBuffer();
    if (body.byteLength > limit)
      return Response.json({ error: 'Request too large' }, { status: 413 });
    const base = cloud ? 'https://relay-scheduler.onrender.com' : 'http://127.0.0.1:3100';
    const response = await fetch(base + '/api/' + path, {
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
