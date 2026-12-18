import { URL } from 'node:url';
import { log } from 'node:console';
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { pool } from '../packages/database/index.ts';
const path = new URL('./vault-v1.key', import.meta.url);
if (!existsSync(path)) {
  loadEnvFile('apps/web/.env.local');
  try {
    if ((await pool().query('SELECT 1 FROM credentials WHERE NOT revoked LIMIT 1')).rowCount)
      throw Error('Restore the missing credential key from backup before continuing.');
    writeFileSync(path, randomBytes(32), { flag: 'wx', mode: 0o600 });
    log('Initialized the local credential key.');
  } finally {
    await pool().end();
  }
}
