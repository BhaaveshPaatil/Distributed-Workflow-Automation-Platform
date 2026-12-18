import { test, expect } from 'vitest';
import { telegramAt, telegramTemplate } from './telegram-template.ts';
test('interpolates repeated fields literally and resolves calendar fields in the selected zone', () => {
  const t = telegramTemplate(
    'Hi {{name}} · {{name}} on {{weekday}} {{date}} {{time}}',
    new Map([['name', '$1']]),
  );
  expect(t.fields).toEqual(['name']);
  expect(t.error).toBe('');
  expect(telegramAt(t.text, new Date('2026-12-17T18:30:00Z'), 'Asia/Kolkata')).toBe(
    'Hi $1 · $1 on Friday 2026-12-18 00:00',
  );
});
test('blocks unfilled and nested fields, expressions and oversized results', () => {
  for (const s of ['{{name}}', '{{constructor.prototype}}', '{{a + b}}', '{{date}}'.repeat(410)])
    expect(telegramTemplate(s).error).toBeTruthy();
  expect(telegramTemplate('{{name}}', new Map([['name', '{{time}}']])).error).toBeTruthy();
  expect(telegramTemplate('hello').dynamic).toBe(false);
});
