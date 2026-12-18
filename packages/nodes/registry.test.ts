import { expect, test, vi } from 'vitest';
import { defaultHttp, nodeData, registry, resolveHandler } from '@workflow/contracts';
import { executeIntegration } from './index.ts';
const action = { step: 'HTTP', trigger: false, label: 'Order', http: defaultHttp };
test('legacy steps pin v1 and every registered step has a policy', () => {
  for (const [step, definition] of Object.entries(registry)) {
    const data = nodeData.parse({ step, trigger: definition.kind === 'trigger', label: step });
    expect(data.handlerVersion).toBe(1);
    expect(resolveHandler(data.step, data.handlerVersion)).toBe(definition);
    expect(definition.credentials).toBe(step === 'Telegram' ? 'optional-reference' : 'none');
    expect(() => resolveHandler(data.step, 2)).toThrow(/Unsupported/);
  }
});
test('invalid settings and unsupported handlers fail before authorization', async () => {
  const guard = vi.fn(async () => true);
  for (const patch of [
    { step: 'Unknown' },
    { step: 'constructor' },
    { handlerVersion: 2 },
    { handlerVersion: null },
    { handlerVersion: '1' },
    { trigger: true },
    { path: 'bad' },
    { step: 'Slack' },
    { http: { ...defaultHttp, timeoutMs: 0 } },
  ]) {
    const raw = { ...action, ...patch };
    expect(nodeData.safeParse(raw).success).toBe(false);
    expect(await executeIntegration(raw, {}, guard, true)).toMatchObject({ ok: false });
  }
  expect(guard).not.toHaveBeenCalled();
});
test('only configured HTTP actions invoke the fixture handler', async () => {
  const yes = async () => true;
  expect(await executeIntegration({ ...action, handlerVersion: 1 }, {}, yes, false)).toMatchObject({
    ok: true,
    status: 200,
    body: { order: { total: 75 } },
  });
  for (const data of [
    { ...action, http: undefined },
    { ...action, http: { ...defaultHttp, mode: 'preview' } },
    { step: 'Sheets', label: 'Test', trigger: false },
  ]) {
    expect(await executeIntegration(data, {}, yes, true)).toBeUndefined();
  }
});
