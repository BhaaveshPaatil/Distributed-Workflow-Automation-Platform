import { Redis } from '@upstash/redis';

// Server processes must load the root .env or supply these variables at runtime.
const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;
if (!url || !token?.trim()) {
  throw new Error('Missing Upstash Redis REST configuration');
}
if (!/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.upstash\.io\/?$/i.test(url)) {
  throw new Error('Invalid Upstash Redis HTTPS endpoint');
}

export const redis = new Redis({ url, token });
