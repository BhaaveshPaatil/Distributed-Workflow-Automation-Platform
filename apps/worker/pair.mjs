import { URL } from 'node:url';
import { fork } from 'node:child_process';
import process from 'node:process';
const children = [1, 2].map(() =>
  fork(new URL('./index.ts', import.meta.url), [], { execArgv: [] }),
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => {
    for (const child of children) if (child.connected) child.send('stop');
  });
