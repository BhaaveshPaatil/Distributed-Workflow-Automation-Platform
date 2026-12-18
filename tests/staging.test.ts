import { expect, test } from 'vitest';
import { privateWeb } from '../apps/api/private-web.ts';
import { callbackServer } from '../apps/api/callback.ts';
import { Receiver } from '@upstash/qstash';
import { once } from 'node:events';

const secret = 'a'.repeat(64);
const origin = 'https://relay-fixture.vercel.app';
test('Render account endpoint rejects direct clients, accepts a server-authenticated session check', async () => {
  const server = callbackServer(
    origin,
    new Receiver({ currentSigningKey: 'test', nextSigningKey: 'next' }),
    async () => 0,
    privateWeb(secret, async () => {}),
  );
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const addr = server.address();
    if (!addr || typeof addr === 'string') throw Error('No listener');
    const post = (key: string) =>
      fetch('http://127.0.0.1:' + addr.port + '/api/account', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
        body: '{"action":"who"}',
      });
    expect((await post('wrong')).status).toBe(403);
    expect(await (await post(secret)).json()).toMatchObject({ email: null });
  } finally {
    server.close();
  }
});
