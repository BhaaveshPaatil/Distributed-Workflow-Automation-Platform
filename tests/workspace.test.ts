import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
test('engine manifest declares only the local contracts runtime dependency', () => {
  const manifest = JSON.parse(
    readFileSync(new URL('../packages/engine/package.json', import.meta.url), 'utf8'),
  );
  expect(manifest.dependencies).toEqual({ '@workflow/contracts': 'workspace:*' });
});
