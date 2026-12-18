import { branchRoute, previewStep, displayJson } from './preview';
import { test, expect } from 'vitest';
import { run, prepare, advance } from '@workflow/engine';
import { schema } from '@workflow/contracts';
import { linear, orderExample, summaryExample } from './graph';
import { paths } from './map-fields';
import { template } from './portable';
test('named fields combine earlier outputs after JSON persistence and renaming', () => {
  const g = schema.parse(JSON.parse(JSON.stringify(summaryExample())));
  g.nodes[0]!.data.label = 'Renamed';
  let state = prepare(g, '{"message":"Hi"}');
  state = advance(g, state, '0');
  state = advance(g, state, '1', false, { ok: true, status: 200, body: { order: { total: 75 } } });
  expect(advance(g, state, '2').results.at(-1)?.output).toEqual({ message: 'Hi', total: 75 });
  expect(template(g).nodes[2]?.data.fields).toBeUndefined();
});
test('explicit source preserves whole output, null and falsy values', () => {
  const g = linear(['Manual', 'Map', 'Map']);
  g.nodes[2]!.data.fields = [
    { key: 'flag', sourceId: '0', path: 'a.0' },
    { key: 'total', sourceId: '0', path: 'a.1' },
    { key: 'value', sourceId: '1', path: '' },
  ];
  expect(run(g, '{"message":null,"a":[false,0]}').at(-1)?.output).toEqual({
    flag: false,
    total: 0,
    value: null,
  });
  expect(run(g, '{"message":1}').at(-1)?.note).toMatch(/Missing field/);
});
test('sibling, self, missing and downstream references are rejected', () => {
  const g = structuredClone(orderExample);
  for (const sourceId of ['n2', 'n3', 'unknown']) {
    g.nodes[2]!.data.sourceId = sourceId;
    expect(() => run(g, '{}')).toThrow(/upstream/);
  }
  const chain = linear(['Manual', 'Map', 'Map']);
  chain.nodes[1]!.data.sourceId = '2';
  expect(() => run(chain, '{}')).toThrow(/upstream/);
});
test('active join cannot silently substitute a skipped source', () => {
  const g = structuredClone(orderExample);
  g.nodes.push({
    id: 'join',
    position: { x: 800, y: 0 },
    data: { step: 'Map', trigger: false, label: 'Join', sourceId: 'n3', path: '' },
  });
  for (const source of ['n2', 'n3'])
    g.edges.push({ id: 'edge' + source, source, target: 'join', sourceHandle: null });
  expect(run(g, '{"order":{"total":75},"message":"Hi"}').at(-1)?.note).toMatch(/Skipped/);
});
test('picker excludes unsafe keys and ambiguous paths, mappings reject duplicates', () => {
  expect(paths({ items: [{ name: 'ok' }], constructor: 1, 'bad.key': true })).toEqual([
    'items',
    'items.0',
    'items.0.name',
  ]);
  const g = linear(['Manual', 'Map']);
  for (const key of ['__proto__', 'constructor', 'prototype', 'x']) {
    g.nodes[1]!.data.fields = [
      { key: 'x', path: '' },
      { key, path: 'message' },
    ];
    expect(() => run(g, '{}')).toThrow(/unique/);
  }
  g.nodes[1]!.data.fields = [{ key: 'x', path: 'a.__proto__' }];
  expect(() => run(g, '{}')).toThrow(/Unsafe/);
});

test('live preview updates without changing the draft and simulates POST locally', () => {
  const g = summaryExample();
  const before = JSON.stringify(g);
  expect(previewStep(g, '2', '{"message":"First"}').output).toEqual({
    message: 'First',
    total: 75,
  });
  expect(previewStep(g, '2', '{"message":false}').output).toEqual({ message: false, total: 75 });
  expect(JSON.stringify(g)).toBe(before);
  g.nodes[1]!.data.http = { ...g.nodes[1]!.data.http!, method: 'POST' };
  g.nodes[2]!.data.fields![1]!.path = 'body.received.amount';
  expect(previewStep(g, '2', '{"message":"ok","amount":0}').output).toEqual({
    message: 'ok',
    total: 0,
  });
});
test('preview reports errors, inactive branches, and shortened large values', () => {
  const g = summaryExample();
  expect(previewStep(g, '2', '{').note).toMatch(/JSON/);
  expect(previewStep(g, '2', '{}').note).toMatch(/Missing field/);
  expect(previewStep(orderExample, 'n3', '{"order":{"total":75}}').state).toBe('Skipped');
  expect(displayJson(null)).toBe('null');
  expect(displayJson('x'.repeat(5000))).toMatch(/shortened/);
});
test('preview refuses public actions and failure fixtures and ignores downstream steps', () => {
  const g = summaryExample();
  const data = g.nodes[1]!.data;
  data.http = { ...data.http!, fixture: 'error' };
  expect(previewStep(g, '2', '{}').note).toMatch(/failure example/);
  data.http = { ...data.http, mode: 'public', url: 'https://example.org/orders' };
  expect(previewStep(g, '2', '{}').note).toMatch(/live request/);
  const chain = linear(['Manual', 'Map', 'HTTP']);
  chain.nodes[2]!.data.http = data.http;
  expect(previewStep(chain, '1', '{"message":0}').output).toBe(0);
});

test('condition preview follows the threshold and clears on bad input', () => {
  const route = (raw: string) => branchRoute(orderExample, previewStep(orderExample, 'n1', raw));
  expect(route('{"order":{"total":75}}')).toMatchObject({ branch: 'true', targets: 'Priority' });
  expect(route('{"order":{"total":50}}')).toMatchObject({ branch: 'false', targets: 'Standard' });
  for (const raw of ['{', '{}', '{"order":{"total":"75"}}']) expect(route(raw)).toBeUndefined();
});
test('preview shows fan-out, and ignores downstream HTTP actions', () => {
  const g = structuredClone(orderExample);
  g.nodes.push({
    id: 'extra',
    position: { x: 0, y: 0 },
    data: {
      step: 'HTTP',
      label: 'Request',
      trigger: false,
      http: {
        ...summaryExample().nodes[1]!.data.http!,
        mode: 'public',
        url: 'https://example.org/orders',
      },
    },
  });
  g.edges.push({ id: 'extra-edge', source: 'n1', target: 'extra', sourceHandle: 'true' });
  expect(branchRoute(g, previewStep(g, 'n1', '{"order":{"total":60}}'))?.targets).toBe(
    'Priority, Request',
  );
});
