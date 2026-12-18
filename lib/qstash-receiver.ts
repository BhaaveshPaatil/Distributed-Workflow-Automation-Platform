import { Receiver } from '@upstash/qstash';

// Inbound verification only uses signing keys and the signed destination.
const { QSTASH_CURRENT_SIGNING_KEY: currentSigningKey, QSTASH_NEXT_SIGNING_KEY: nextSigningKey } =
  process.env;

if (!currentSigningKey?.trim() || !nextSigningKey?.trim()) {
  throw new Error('Missing QStash credentials');
}

export const qstashReceiver = new Receiver({ currentSigningKey, nextSigningKey });
