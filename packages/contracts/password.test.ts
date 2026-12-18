import { expect, test } from 'vitest';
import { accountCommand } from './index.ts';

test.each([5, 6, 128, 129])('registration and reset validate %i characters', (length) => {
  const password = 'x'.repeat(length);
  const valid = length >= 6 && length <= 128;
  expect(
    accountCommand.safeParse({ action: 'register', email: 'user@example.com', password }).success,
  ).toBe(valid);
  expect(
    accountCommand.safeParse({ action: 'reset', code: 'a'.repeat(64), password }).success,
  ).toBe(valid);
});
