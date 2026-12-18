import { expect, test } from 'vitest';
import { manualTelegram, command, normalizeTelegramToken, telegramTokenPattern } from './index.ts';
const token = '123456:' + 'Ab_-'.repeat(9);
const input = {
  action: 'createCredential',
  provider: 'telegram',
  label: 'Piyush Automation',
  secret: token,
};
test('Telegram copy formatting is removed for create and replace without changing token punctuation', () => {
  for (const secret of [
    token,
    ' \u00a0' + token + '\n',
    '\u2066' + token + '\u2069',
    token.replace(':', '\u200b: \u200e'),
    token + '\uFEFF',
  ]) {
    expect(normalizeTelegramToken(secret)).toBe(token);
    for (const body of [
      input,
      { ...input, action: 'replaceCredential', id: crypto.randomUUID(), revision: 1 },
    ]) {
      expect(command.parse({ ...body, secret })).toEqual(body);
    }
  }
});
test('invalid paste is rejected without printing the secret or pattern', () => {
  for (const secret of ['\u200b', 'BotFather ' + token, token + '🔑']) {
    expect(telegramTokenPattern.test(normalizeTelegramToken(secret))).toBe(false);
    const result = command.safeParse({ ...input, secret });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.message).not.toContain(token);
      expect(result.error.issues[0]?.message).toBe(
        'The key contains spaces or unsupported characters. Paste the key only.',
      );
    }
  }
  expect(command.safeParse({ ...input, provider: 'general', secret: 'a b' }).success).toBe(false);
});

test('private Telegram recipients require numeric IDs and reject bot names', () => {
  for (const chat of ['@Relay_a20_bot', 'Relay_a20_bot', '', '0', '-123', String(2 ** 52)])
    expect(manualTelegram.shape.chat.safeParse(chat).success).toBe(false);
  expect(manualTelegram.shape.chat.safeParse('123456789').success).toBe(true);
});
