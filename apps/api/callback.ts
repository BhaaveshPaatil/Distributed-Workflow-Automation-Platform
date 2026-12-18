import { createServer } from 'node:http';
import type { Receiver } from '@upstash/qstash';

export const path = '/api/qstash/tick';

export function cloudConfig(env: NodeJS.ProcessEnv) {
  const port = Number(env.PORT ?? 3101);
  const origin = env.RELAY_PUBLIC_ORIGIN ?? '';
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT');
  if (!/^https:\/\/[a-z0-9.-]+$/.test(origin) || new URL(origin).origin !== origin)
    throw Error('Expected an HTTPS RELAY_PUBLIC_ORIGIN without a trailing slash');
  if (!/^[a-f0-9]{64}$/.test(env.RELAY_CHECKPOINT_KEY ?? '')) throw Error('Invalid checkpoint key');
  const db = URL.parse(env.DATABASE_URL ?? '');
  if (
    !db ||
    !['postgres:', 'postgresql:'].includes(db.protocol) ||
    !db.hostname.endsWith('.neon.tech') ||
    !db.password ||
    db.username !== 'relay_app' ||
    db.searchParams.get('sslmode') !== 'verify-full' ||
    [...db.searchParams.keys()].some((k) => !['sslmode', 'channel_binding'].includes(k)) ||
    db.searchParams.getAll('sslmode').length !== 1
  )
    throw Error('Expected a restricted Neon relay_app connection with sslmode=verify-full');
  return { port, url: origin + path };
}

export function callbackHandler(
  url: string,
  receiver: Receiver | (() => Promise<Receiver>),
  wake: (issued: Date) => Promise<number>,
  web?: (req: import('node:http').IncomingMessage) => Promise<Response>,
) {
  return async (
    req: import('node:http').IncomingMessage,
    res: import('node:http').ServerResponse,
  ) => {
    const finish = (status: number) => {
      res.writeHead(status, { 'Cache-Control': 'no-store' });
      res.end();
    };
    if (req.method === 'GET' && req.url === '/healthz') return finish(204);
    if (
      web &&
      ((req.method === 'GET' && req.url === '/api/ready') ||
        (req.method === 'POST' && (req.url === '/api/account' || req.url === '/api/workspace')))
    ) {
      try {
        const result = await web(req);
        const cookie = result.headers.get('set-cookie');
        if (cookie) res.setHeader('Set-Cookie', cookie + '; Secure');
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.statusCode = result.status;
        res.end(await result.text());
      } catch {
        finish(503);
      }
      return;
    }
    if (req.method !== 'POST' || req.url !== path) return finish(404);
    const signature = req.headers['upstash-signature'];
    if (typeof signature !== 'string' || signature.length > 4096) return finish(401);
    let verifier: Receiver;
    try {
      verifier = typeof receiver === 'function' ? await receiver() : receiver;
    } catch {
      console.error(
        'QStash verifier unavailable. Check QSTASH_CURRENT_SIGNING_KEY and QSTASH_NEXT_SIGNING_KEY.',
      );
      return finish(503);
    }
    let issued: Date;
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 256) return finish(413);
        chunks.push(chunk);
      }
      const body = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
        Buffer.concat(chunks),
      );
      if (!(await verifier.verify({ signature, body, url }))) return finish(401);
      const { iat, exp } = JSON.parse(
        Buffer.from(signature.split('.')[1]!, 'base64url').toString(),
      );
      const now = Math.floor(Date.now() / 1000);
      if (
        !Number.isSafeInteger(iat) ||
        !Number.isSafeInteger(exp) ||
        iat > now + 5 ||
        now - iat >= 60
      )
        return finish(401);
      issued = new Date(iat * 1000);
      if (body !== '{}') return finish(400);
    } catch {
      return finish(401);
    }
    try {
      await wake(issued);
      finish(204);
    } catch {
      finish(503);
    }
  };
}

export function callbackServer(...args: Parameters<typeof callbackHandler>) {
  return createServer({ requestTimeout: 15000, headersTimeout: 10000 }, callbackHandler(...args));
}
