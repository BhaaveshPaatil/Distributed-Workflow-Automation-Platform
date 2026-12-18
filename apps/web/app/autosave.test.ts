import { test, vi, expect } from 'vitest';
import { canAutosave, deferSave } from './autosave';
import { linear } from './graph';
import type { Draft } from '@workflow/contracts';
test('autosave requires a named saved draft with safe configuration', () => {
  const draft: Draft = {
    revision: 1,
    id: 'test',
    time: 0,
    color: 0,
    steps: ['Manual', 'Map'],
    graph: linear(['Manual', 'Map']),
    star: false,
    name: 'Draft',
  };
  expect(canAutosave(draft)).toBe(true);
  expect(canAutosave({ ...draft, revision: 0 })).toBe(false);
  expect(canAutosave({ ...draft, name: ' ' })).toBe(false);
  draft.graph!.nodes[1]!.data.path = '__proto__';
  expect(canAutosave(draft)).toBe(false);
});
test('typing cancels older saves and closing cancels pending work', () => {
  vi.useFakeTimers();
  try {
    const save = vi.fn();
    const cancel = deferSave(save);
    vi.advanceTimersByTime(1000);
    cancel();
    deferSave(save);
    vi.advanceTimersByTime(1499);
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(save).toHaveBeenCalledTimes(1);
    deferSave(save)();
    vi.runAllTimers();
    expect(save).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});
