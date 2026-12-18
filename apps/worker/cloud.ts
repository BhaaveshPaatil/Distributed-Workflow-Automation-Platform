import { setTimeout as wait } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import {
  cloudScopes,
  dispatchTelegram,
  due,
  expire,
  published,
  nextRetryDelay,
  type Delivery,
} from '@workflow/database';
import { sendTelegram } from '@workflow/nodes';
import type { Redis } from '@upstash/redis';
import { processDelivery } from './queue.ts';

export type Transport = {
  push: (item: Delivery) => Promise<void>;
  pop: () => Promise<Delivery | null>;
};

// Losing the list is safe. PostgreSQL reoffers unclaimed outbox entries.
export function redisTransport(client: Redis, workspace: string): Transport {
  const key = 'relay:work:v1:' + createHash('sha256').update(workspace).digest('hex');
  return {
    async push({ id, node, token }) {
      await client.multi().rpush(key, { id, node, token }).expire(key, 120).exec();
    },
    pop: () => client.lpop<Delivery>(key),
  };
}

export async function drainStep(ws: string, queue: Transport) {
  const [item] = await due(ws);
  if (item) {
    await queue.push(item);
    await published(ws, item);
  }
  const delivery = await queue.pop();
  if (!delivery) return false;
  if (delivery.scope !== undefined) throw Error('Unexpected delivery scope');
  await processDelivery(delivery, ws, 'cloud');
  return true;
}

// Keep waiting work out of the active rotation until its database retry time.
export async function drainBatch(
  scopes: string[],
  transport: (scope: string) => Transport,
  telegram = false,
) {
  const deadline = Date.now() + 15000;
  const pending = scopes.map((scope) => ({ scope, at: 0, queue: transport(scope) }));
  let remaining = 24;
  while (pending.length && remaining > 0) {
    pending.sort((a, b) => a.at - b.at);
    const item = pending.shift()!;
    if (item.at >= deadline) break;
    const delay = item.at - Date.now();
    if (delay > 0) await wait(delay);
    if (Date.now() >= deadline) break;
    remaining--;
    const { scope, queue } = item;
    await expire(scope);
    const processed = await drainStep(scope, queue);
    if (telegram) await dispatchTelegram(sendTelegram, scope);
    const retry = processed ? 0 : await nextRetryDelay(scope);
    if (retry !== null) {
      item.at = Date.now() + (processed ? 0 : Math.max(50, retry));
      pending.push(item);
    }
  }
}

export async function drainCloud(redis: Redis, telegram: boolean) {
  await drainBatch(await cloudScopes(telegram), (scope) => redisTransport(redis, scope), telegram);
}
