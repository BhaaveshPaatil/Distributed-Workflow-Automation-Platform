import { readiness } from './readiness.ts';
import { pool, tickDue } from '@workflow/database';
import { cloudConfig } from './callback.ts';
import { privateWeb } from './private-web.ts';

export async function cloudHandlers(env: NodeJS.ProcessEnv) {
  const { port, url } = cloudConfig(env);

  const worker = env.RELAY_CLOUD_WORKER === 'enabled';
  const telegram = env.RELAY_CLOUD_TELEGRAM === 'enabled';
  if (
    telegram &&
    (!worker ||
      !/^[a-f0-9]{64}$/.test(env.RELAY_VAULT_KEY ?? '') ||
      env.RELAY_VAULT_KEY === env.RELAY_CHECKPOINT_KEY)
  )
    throw Error('Cloud Telegram requires the worker and a separate vault key');
  const transport = worker ? await import('../../lib/redis.ts') : undefined;
  const runner = worker ? await import('../worker/cloud.ts') : undefined;
  const webKey = env.RELAY_WEB_KEY;
  if (webKey && (!transport || !runner || webKey === env.RELAY_CHECKPOINT_KEY))
    throw Error('Private web requires worker and separate key');
  const web = webKey
    ? privateWeb(
        webKey,
        async (scope) => {
          await runner!.drainBatch([scope], (ws) => runner!.redisTransport(transport!.redis, ws));
        },
        () =>
          readiness(
            async () => {
              await pool().query('SELECT workspace,workflow,next_at FROM schedules LIMIT 0');
            },
            () => transport!.redis.ping(),
          ),
      )
    : undefined;
  return {
    port,
    url,
    receiver: async () => (await import('../../lib/qstash-receiver.ts')).qstashReceiver,
    web,
    wake: async (issued: Date) => {
      const started = await tickDue(issued);
      if (transport && runner) await runner.drainCloud(transport.redis, telegram);
      return started;
    },
  };
}
