/* global fetch, console */
import assert from 'node:assert/strict';
import { randomUUID, randomBytes } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
const origin = 'http://127.0.0.1:3000';
let cookie = '',
  scope = 'local-preview';
async function post(body, account = false, status = 200, guest = false) {
  const r = await fetch(origin + '/api/' + (account ? 'account' : 'workspace'), {
    method: 'POST',
    headers: {
      origin,
      'content-type': 'application/json',
      cookie: guest ? '' : cookie,
      'x-relay-workspace': scope,
    },
    body: JSON.stringify(body),
  });
  assert.equal(r.status, status, body.action + ' returned ' + r.status);
  if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
  return r.json();
}
const email = randomUUID() + '@example.invalid',
  password = randomBytes(20).toString('hex');
await post({ action: 'register', email, password }, true);
scope = (await post({ action: 'who' }, true)).workspace;
assert.notEqual(scope, 'local-preview');
const load = { action: 'load', seed: [] };
assert.deepEqual(await post(load), []);
await post(load, false, 409, true);
const graph = {
  version: 1,
  nodes: [
    { id: 'a', position: { x: 0, y: 0 }, data: { step: 'Manual', label: 'Start', trigger: true } },
  ],
  edges: [],
};
await post({
  action: 'save',
  draft: {
    id: 'demo',
    name: 'Controls',
    revision: 0,
    color: 1,
    steps: ['Manual'],
    time: 0,
    star: false,
    graph,
  },
});
for (const [scenario, expected] of [
  ['recover', 'Succeeded'],
  ['exhaust', 'Failed'],
  ['slow', 'Cancelled'],
  ['slow', 'TimedOut'],
]) {
  const requestId = randomUUID();
  await post(
    {
      action: 'run',
      id: 'demo',
      requestId,
      scenario,
      timeout: expected === 'TimedOut' ? 2 : 60,
      graph,
      raw: '{}',
    },
    false,
    202,
  );
  let result;
  for (let i = 0; i < 90; i++) {
    await wait(350);
    result = await post({ action: 'progress', requestId });
    if (result.done) break;
    if (result.state === 'Running' && expected === 'Cancelled')
      await post({ action: 'cancel', requestId });
  }
  assert.equal(result.state, expected);
  console.log(scenario, result.state);
  const previous = scope;
  scope = 'local-preview';
  assert.equal(
    (await post({ action: 'progress', requestId }, false, 200, true)).error,
    'Unknown run',
  );
  scope = previous;
}
const old = cookie;
await post({ action: 'logout' }, true);
cookie = old;
await post(load, false, 409);
await post({ action: 'login', email, password: 'wrong' }, true, 401);
await post({ action: 'login', email, password }, true);
assert.equal((await post(load)).length, 1);
await post({ action: 'logout' }, true);
console.log('Session and workspace checks passed');
