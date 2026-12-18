import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { path } from '../apps/api/callback.ts';

test('only the signed scheduler path bypasses the public web service', () => {
  const config = JSON.parse(readFileSync('vercel.json', 'utf8'));
  expect(config.rewrites).toEqual([
    { source: path, destination: { service: 'api' } },
    { source: '/(.*)', destination: { service: 'web' } },
  ]);
  expect(config.services.web.bindings).toEqual([
    { type: 'service', service: 'api', format: 'url', env: 'RELAY_API_URL' },
  ]);
  expect(config.services.api.entrypoint).toBe('main.ts');
});
