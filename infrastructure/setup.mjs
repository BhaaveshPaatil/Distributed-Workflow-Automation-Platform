import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
const file = 'apps/web/.env.local';
if (!existsSync(file)) {
  const password = randomBytes(32).toString('hex');
  const admin = randomBytes(32).toString('hex');
  writeFileSync(
    file,
    'POSTGRES_PASSWORD=' +
      admin +
      '\nRELAY_PASSWORD=' +
      password +
      '\nMIGRATION_URL=postgresql://postgres:' +
      admin +
      '@127.0.0.1:55432/relay\nDATABASE_URL=postgresql://relay_app:' +
      password +
      '@127.0.0.1:55432/relay\n',
    { flag: 'wx', mode: 0o600 },
  );
}
