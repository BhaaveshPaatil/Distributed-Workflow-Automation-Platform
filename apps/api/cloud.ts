import { pool, tickDue } from '@workflow/database';
import { qstashReceiver } from '../../lib/qstash-receiver.ts';
import { callbackServer, cloudConfig } from './callback.ts';

const { port, url } = cloudConfig(process.env);
await pool().query('SELECT workspace,workflow,next_at FROM schedules LIMIT 0');
const worker = process.env.RELAY_CLOUD_WORKER === 'enabled';
const telegram = process.env.RELAY_CLOUD_TELEGRAM === 'enabled';
if (
  telegram &&
  (!worker ||
    !/^[a-f0-9]{64}$/.test(process.env.RELAY_VAULT_KEY ?? '') ||
    process.env.RELAY_VAULT_KEY === process.env.RELAY_CHECKPOINT_KEY)
)
  throw Error('Cloud Telegram requires the worker and a separate vault key');
const transport = worker ? await import('../../lib/redis.ts') : undefined;
const runner = worker ? await import('../worker/cloud.ts') : undefined;
const server = callbackServer(url, qstashReceiver, async (issued) => {
  const started = await tickDue(issued);
  if (transport && runner) await runner.drainCloud(transport.redis, telegram);
  return started;
});
server.listen(port, '0.0.0.0');
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => server.close(() => void pool().end()));
}
