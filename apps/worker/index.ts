import { sendTelegram } from '@workflow/nodes';
import { dispatchTelegram } from '@workflow/database';
import { activeScopes, heartbeat, pool, sweep, expire, tick } from '@workflow/database';
import { setTimeout as wait } from 'node:timers/promises';
import { consumer, producer, publish } from './queue.ts';
const workspace = 'local-preview',
  name = 'relay-preview-v1';
const identity = 'Worker ' + process.pid;
const queue = producer(name);
const worker = consumer(name, workspace, identity);
worker.on('completed', (job, result) => console.log(identity, job.data.id, result));
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    stopping = true;
    void worker.pause();
  });
process.on('message', (message) => {
  if (message === 'stop') {
    stopping = true;
    void worker.pause();
  }
});
let cleanup = 0,
  pulse = 0;
console.log(identity, 'started');
let sending: Promise<void> | undefined;
while (!stopping) {
  if (!sending)
    sending = dispatchTelegram(sendTelegram)
      .then(
        () => {},
        () => {
          console.warn('Telegram dispatch unavailable');
        },
      )
      .finally(() => {
        sending = undefined;
      });
  try {
    const clean = Date.now() >= cleanup;
    for (const scope of await activeScopes()) {
      await expire(scope);
      await tick(scope);
      if (clean) await sweep(scope);
      await publish(queue, scope, scope !== workspace);
    }
    if (clean) cleanup = Date.now() + 30000;
    if (Date.now() >= pulse) {
      await queue.getWaitingCount();
      if (worker.isRunning()) await heartbeat(workspace, identity);
      pulse = Date.now() + 4000;
    }

    await wait(350);
  } catch (error) {
    console.warn(
      'Retrying dispatch',
      error instanceof Error && 'code' in error ? error.code : 'check local services',
    );
    await wait(1500);
  }
}
await worker.close();
await queue.close();
await sending;
await pool().end();
if (process.connected) process.disconnect();
