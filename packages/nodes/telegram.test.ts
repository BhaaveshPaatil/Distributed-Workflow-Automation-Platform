import { expect, test } from 'vitest';
import { findTelegramChat, sendTelegram } from './index.ts';
const key = Buffer.from('123456:' + 'x'.repeat(35));
test('Telegram posts plain text once and verifies the returned chat', async () => {
  expect(
    await sendTelegram(key, '123', 'hi', async (path, body) => {
      expect(path.endsWith('/sendMessage')).toBe(true);
      expect(JSON.parse(body)).toEqual({
        chat_id: '123',
        text: 'hi',
        link_preview_options: { is_disabled: true },
      });
      return { code: 200, data: { ok: true, result: { message_id: 3, chat: { id: 123 } } } };
    }),
  ).toBe('sent');
});
test('Telegram suppresses sensitive failures and never retries ambiguous responses', async () => {
  for (const code of [302, 400, 401, 403, 429, 500]) {
    let calls = 0;
    const result = await sendTelegram(key, '123', 'hi', async () => {
      calls++;
      return { code, data: { ok: false, error_code: code, description: key.toString() } };
    });
    expect(calls).toBe(1);
    expect(result).toBe(
      code === 429 ? 'limited' : code >= 400 && code < 500 ? 'rejected' : 'uncertain',
    );
  }
  expect(
    await sendTelegram(key, '123', 'hi', async () => {
      throw Error(key.toString());
    }),
  ).toBe('uncertain');
  expect(
    await sendTelegram(key, '123', 'hi', async () => ({
      code: 200,
      data: { ok: true, result: { message_id: 2, chat: { id: 999 } } },
    })),
  ).toBe('uncertain');
  expect(
    await sendTelegram(key, '123', key.toString(), async () => {
      throw Error();
    }),
  ).toBe('rejected');
});

test('Telegram discovery returns only the matching private ID and does not acknowledge updates', async () => {
  const code = 'relay-abcdef123456';
  const message = (id: number, type = 'private', text = code) => ({
    message: { chat: { id, type }, from: { id, is_bot: false }, text },
  });
  const lookup = (result: unknown[]) =>
    findTelegramChat(key, code, async (path, body) => {
      expect(path.endsWith('/getUpdates')).toBe(true);
      expect(JSON.parse(body)).toEqual({ limit: 20, timeout: 0 });
      return { code: 200, data: { ok: true, result } };
    });
  expect(
    await lookup([message(2, 'group'), message(3, 'private', 'hello'), message(4), message(4)]),
  ).toEqual({ chat: '4' });
  expect(await lookup([message(2), message(4)])).toHaveProperty('error');
  expect(await lookup([])).toHaveProperty('error');
  expect(await lookup([{ message: { ...message(1).message, forward_origin: {} } }])).toHaveProperty(
    'error',
  );
  for (const status of [401, 409, 429, 500]) {
    const result = await findTelegramChat(key, code, async () => ({
      code: status,
      data: { description: key.toString() },
    }));
    expect(result).toHaveProperty('error');
    expect(JSON.stringify(result)).not.toContain(key.toString());
  }
});
