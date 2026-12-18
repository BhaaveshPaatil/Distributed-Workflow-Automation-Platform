import { test, expect } from 'vitest';
import { scheduleCron } from './schedule-fields';
test('visual schedules generate the same five fields used by advanced mode', () => {
  const make = (mode: string) => scheduleCron(mode, '09:05', '0', '31', '*/5 * * * *');
  expect(make('Daily')).toBe('5 9 * * *');
  expect(make('Weekly')).toBe('5 9 * * 0');
  expect(make('Monthly')).toBe('5 9 31 * *');
  expect(make('Advanced')).toBe('*/5 * * * *');
  expect(scheduleCron('Daily', '', '1', '1', '')).toBe('');
});
