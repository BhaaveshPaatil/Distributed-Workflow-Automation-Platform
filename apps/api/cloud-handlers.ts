import { tickDue } from '@workflow/database';
import { qstashReceiver } from '../../lib/qstash-receiver.ts';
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
    ? privateWeb(webKey, async (scope) => {
        const queue = runner!.redisTransport(transport!.redis, scope);
        for (let i = 0; i < 24; i++) if (!(await runner!.drainStep(scope, queue))) break;
      })
    : undefined;
  return {
    port,
    url,
    receiver: qstashReceiver,
    web,
    wake: async (issued: Date) => {
      const started = await tickDue(issued);
      if (transport && runner) await runner.drainCloud(transport.redis, telegram);
      return started;
    },
  };
}
