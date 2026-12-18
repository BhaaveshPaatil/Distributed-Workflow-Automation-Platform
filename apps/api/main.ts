import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { IncomingMessage, ServerResponse } from 'node:http';

class VercelModule {}
Module({})(VercelModule);

async function initialize() {
  const { VERCEL_ENV, VERCEL_PROJECT_PRODUCTION_URL, VERCEL_URL, RELAY_PUBLIC_ORIGIN } =
    process.env;
  const hostname =
    VERCEL_ENV === 'production' ? VERCEL_PROJECT_PRODUCTION_URL || VERCEL_URL : VERCEL_URL;
  const { cloudHandlers } = await import('./cloud-handlers.ts');
  const { callbackHandler } = await import('./callback.ts');
  const { url, receiver, wake, web } = await cloudHandlers({
    ...process.env,
    RELAY_PUBLIC_ORIGIN: RELAY_PUBLIC_ORIGIN || (hostname ? 'https://' + hostname : ''),
  });
  if (!web) throw Error('Missing web service key');
  return callbackHandler(url, receiver, wake, web);
}

const settings = new Map([
  ['Missing web service key', 'RELAY_WEB_KEY'],
  ['Invalid web service key', 'RELAY_WEB_KEY'],
  ['Invalid checkpoint key', 'RELAY_CHECKPOINT_KEY'],
  ['Expected a restricted Neon relay_app connection with sslmode=verify-full', 'DATABASE_URL'],
  [
    'Expected an HTTPS RELAY_PUBLIC_ORIGIN without a trailing slash',
    'RELAY_PUBLIC_ORIGIN or Vercel system variables',
  ],
  [
    'Missing Upstash Redis REST configuration',
    'UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN',
  ],
  ['Invalid Upstash Redis HTTPS endpoint', 'UPSTASH_REDIS_REST_URL'],
  ['Private web requires worker and separate key', 'RELAY_CLOUD_WORKER and RELAY_WEB_KEY'],
  ['Cloud Telegram requires the worker and a separate vault key', 'RELAY_CLOUD_TELEGRAM'],
]);

async function bootstrap() {
  const app = await NestFactory.create(VercelModule, {
    bodyParser: false,
    logger: ['error', 'warn'],
  });
  let pending: ReturnType<typeof initialize> | undefined;
  app.use(async (req: IncomingMessage, res: ServerResponse) => {
    pending ??= initialize();
    try {
      const handler = await pending;
      await handler(req, res);
    } catch (error) {
      pending = undefined;
      const message = error instanceof Error ? error.message : '';
      const field = settings.get(message);
      const code = field
        ? 'Check ' + field + ' in Vercel.'
        : 'Check the API service logs in Vercel.';
      console.error('Relay API unavailable', code);
      if (res.headersSent) return res.end();
      res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ error: 'Relay API unavailable. ' + code }));
    }
  });
  await app.listen(Number(process.env.PORT ?? 3101));
}
void bootstrap();
