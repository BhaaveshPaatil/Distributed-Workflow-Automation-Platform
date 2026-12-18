import { executeIntegration } from '@workflow/nodes';
import { ready } from '@workflow/engine';
import { authorized } from '@workflow/database';
import { setTimeout as delay } from 'node:timers/promises';
import { Queue, Worker } from 'bullmq';
import { registered, claim, complete, due, published, type Delivery } from '@workflow/database';
import { createHash } from 'node:crypto';

function connection() {
  const password = process.env.RELAY_QUEUE_PASSWORD;
  if (!password) throw Error('Run pnpm db:up to configure Valkey');
  return { host: '127.0.0.1', port: 16379, password };
}
function transportError() {
  console.warn('Queue connection interrupted. Check the queue container.');
}
export function producer(name: string) {
  const queue = new Queue<Delivery>(name, {
    connection: { ...connection(), maxRetriesPerRequest: 1 },
    defaultJobOptions: { attempts: 1, removeOnComplete: true, removeOnFail: true },
  });
  queue.on('error', transportError);
  return queue;
}
export async function publish(
  queue: ReturnType<typeof producer>,
  workspace: string,
  scoped = false,
) {
  const batch = await due(workspace);
  for (const item of batch) {
    const jobId = createHash('sha256')
      .update(JSON.stringify([workspace, item.id, item.node, item.token]))
      .digest('hex');
    await queue.add('step', scoped ? { ...item, scope: workspace } : item, { jobId });
    await published(workspace, item);
  }
  return batch.length;
}
export async function processDelivery(data: Delivery, workspace: string, worker: string) {
  if (
    !data ||
    typeof data.id !== 'string' ||
    typeof data.node !== 'string' ||
    !Number.isInteger(data.token)
  )
    throw Error('Invalid delivery');
  if (
    data.scope !== undefined &&
    (workspace !== 'local-preview' ||
      typeof data.scope !== 'string' ||
      !(await registered(data.scope)))
  )
    return 'obsolete';
  const job = await claim(data.scope ?? workspace, data, worker);
  if (!job) return 'obsolete';
  if (job.scenario === 'slow' && !job.state.results.length) await delay(6000);
  const current = ready(job.graph, job.state.results).find((x) => x.node.id === job.node);
  let outcome;
  if (current?.state === 'Queued' && job.token <= 3) {
    const parents = current.parents;
    const input = parents.length === 1 ? parents[0]!.output : parents.map((p) => p.output);
    outcome = await executeIntegration(
      current.node.data,
      input,
      () => authorized(job),
      job.workspace !== 'local-preview',
    );
  }
  return (await complete(job, outcome)) ? 'committed' : 'expired';
}
export function consumer(name: string, workspace: string, worker: string) {
  const instance = new Worker<Delivery>(
    name,
    async ({ data }) => {
      return processDelivery(data, workspace, worker);
    },
    {
      name: worker,
      connection: { ...connection(), maxRetriesPerRequest: null },
      concurrency: 1,
      lockDuration: 15000,
      stalledInterval: 10000,
      maxStalledCount: 1,
    },
  );
  instance.on('error', transportError);
  instance.on('failed', () =>
    console.warn('Delivery failed. PostgreSQL will recheck runnable work.'),
  );
  return instance;
}
