import { createHash } from 'node:crypto';
import {
  cloudScopes,
  dispatchTelegram,
  due,
  expire,
  published,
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

export async function drainCloud(redis: Redis, telegram: boolean) {
  const deadline = Date.now() + 15000;
  const scopes = await cloudScopes(telegram);
  for (const ws of scopes) await expire(ws);
  let active = scopes;
  let remaining = 24;
  while (active.length && remaining > 0 && Date.now() < deadline) {
    const next: string[] = [];
    for (const ws of active) {
      if (remaining-- <= 0 || Date.now() >= deadline) break;
      if (await drainStep(ws, redisTransport(redis, ws))) next.push(ws);
      if (telegram) await dispatchTelegram(sendTelegram, ws);
    }
    active = next;
  }
}
