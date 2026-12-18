import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { callbackHandler } from './callback.ts';
import { cloudHandlers } from './cloud-handlers.ts';

class VercelModule {}
Module({})(VercelModule);

async function bootstrap() {
  const { VERCEL_ENV, VERCEL_PROJECT_PRODUCTION_URL, VERCEL_URL, RELAY_PUBLIC_ORIGIN } =
    process.env;
  const hostname = VERCEL_ENV === 'production' ? VERCEL_PROJECT_PRODUCTION_URL : VERCEL_URL;
  const { port, url, receiver, wake, web } = await cloudHandlers({
    ...process.env,
    RELAY_PUBLIC_ORIGIN: RELAY_PUBLIC_ORIGIN || (hostname ? 'https://' + hostname : ''),
  });
  if (!web) throw Error('Missing web service key');
  const app = await NestFactory.create(VercelModule, {
    bodyParser: false,
    logger: ['error', 'warn'],
  });
  // Preserve the exact signed bytes. No local development routes are mounted.
  app.use(callbackHandler(url, receiver, wake, web));
  await app.listen(port);
}
void bootstrap();
