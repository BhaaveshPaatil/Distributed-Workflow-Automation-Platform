export async function forward(req: Request, path: 'account' | 'workspace') {
  const host = req.headers.get('host');
  const origin = req.headers.get('origin');
  if (
    !host ||
    !['127.0.0.1:3000', 'localhost:3000'].includes(host) ||
    origin !== 'http://' + host ||
    req.headers.get('content-type') !== 'application/json'
  )
    return Response.json({ error: 'Local access only' }, { status: 403 });
  if (Number(req.headers.get('content-length') ?? Infinity) > (path === 'account' ? 4096 : 2000000))
    return Response.json({ error: 'Request too large' }, { status: 413 });
  try {
    const response = await fetch('http://127.0.0.1:3100/api/' + path, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        cookie: req.headers.get('cookie') ?? '',
        'x-relay-workspace': req.headers.get('x-relay-workspace') ?? 'local-preview',
      },
      body: await req.arrayBuffer(),
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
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
      { error: 'Start the local API with pnpm api and reload.' },
      { status: 503 },
    );
  }
}
