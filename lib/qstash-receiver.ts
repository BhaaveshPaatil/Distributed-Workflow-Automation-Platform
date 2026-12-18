import { Receiver } from '@upstash/qstash';

// Server only. Keep the API endpoint and signing keys in the same region.
const {
  QSTASH_URL: baseUrl,

  QSTASH_CURRENT_SIGNING_KEY: currentSigningKey,
  QSTASH_NEXT_SIGNING_KEY: nextSigningKey,
} = process.env;

if (baseUrl !== 'https://qstash-eu-central-1.upstash.io') {
  throw new Error('Expected the EU Central QStash endpoint');
}
if (!currentSigningKey?.trim() || !nextSigningKey?.trim()) {
  throw new Error('Missing QStash credentials');
}

export const qstashReceiver = new Receiver({ currentSigningKey, nextSigningKey });
