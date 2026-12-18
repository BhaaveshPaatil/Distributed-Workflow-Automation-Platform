import { Client } from '@upstash/qstash';
export { qstashReceiver } from './qstash-receiver.ts';
if (process.env.QSTASH_URL !== 'https://qstash-eu-central-1.upstash.io') {
  throw new Error('Expected the EU Central QStash endpoint');
}
const token = process.env.QSTASH_TOKEN;
if (!token?.trim()) throw Error('Missing QStash token');
export const qstash = new Client({ baseUrl: 'https://qstash-eu-central-1.upstash.io', token });
