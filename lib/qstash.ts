import { Client } from '@upstash/qstash';
export { qstashReceiver } from './qstash-receiver.ts';
const token = process.env.QSTASH_TOKEN;
if (!token?.trim()) throw Error('Missing QStash token');
export const qstash = new Client({ baseUrl: 'https://qstash-eu-central-1.upstash.io', token });
