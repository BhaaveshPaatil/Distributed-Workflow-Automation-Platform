import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Pool } from 'pg';
const currentVersion = 1;
function master(version: number) {
  if (version !== 1) throw Error('Unknown credential key version');
  const cloud = process.env.RELAY_VAULT_KEY;
  if (cloud !== undefined) {
    if (!/^[a-f0-9]{64}$/.test(cloud)) throw Error('Invalid vault key');
    return Buffer.from(cloud, 'hex');
  }
  const bytes = readFileSync(new URL('../../infrastructure/vault-v1.key', import.meta.url));
  if (bytes.length !== 32) throw Error('Invalid credential key');
  return bytes;
}
function context(workspace: string, id: string, revision: number, version: number) {
  return Buffer.from(JSON.stringify(['relay.credentials', workspace, id, revision, version]));
}
function sealSecret(workspace: string, id: string, revision: number, secret: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', master(currentVersion), nonce);
  cipher.setAAD(context(workspace, id, revision, currentVersion));
  const content = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), content]);
}
export async function credentialList(db: Pool, ws: string) {
  return (
    await db.query(
      `SELECT id,label,updated,revoked,revision,provider,
ARRAY(SELECT DISTINCT name FROM (
 SELECT draft->>'name' || ' (draft)' AS name,draft->'graph' graph FROM workflows WHERE workspace=$1
 UNION ALL SELECT name || ' (saved version)',graph FROM versions WHERE workspace=$1
) refs WHERE graph->'nodes' @> jsonb_build_array(jsonb_build_object('data',jsonb_build_object('telegram',jsonb_build_object('credentialId',c.id::text)))) ORDER BY name) AS usage
FROM credentials c WHERE workspace=$1 ORDER BY revoked,lower(label)`,
      [ws],
    )
  ).rows;
}
export async function storeCredential(
  db: Pool,
  ws: string,
  label: string,
  secret: string,
  provider: 'general' | 'telegram',
  prior?: { id: string; revision: number },
) {
  const id = prior?.id ?? randomUUID();
  const revision = (prior?.revision ?? 0) + 1;
  const sealed = sealSecret(ws, id, revision, secret);
  const result = await db.query(
    prior
      ? 'UPDATE credentials SET label=$3,sealed=$4,key_version=$5,revision=$6,updated=now() WHERE workspace=$1 AND id=$2 AND provider=$7 AND revision=$6-1 AND NOT revoked'
      : 'INSERT INTO credentials(workspace,id,label,sealed,key_version,revision,provider) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [ws, id, label, sealed, currentVersion, revision, provider],
  );
  return result.rowCount === 1;
}
export async function revokeCredential(db: Pool, ws: string, id: string, revision: number) {
  return (
    (
      await db.query(
        'UPDATE credentials SET revoked=true,sealed=NULL,revision=revision+1,updated=now() WHERE workspace=$1 AND id=$2 AND revision=$3 AND NOT revoked',
        [ws, id, revision],
      )
    ).rowCount === 1
  );
}
// Internal only. Never expose through the workspace API.
export async function withCredential<T>(
  db: Pool,
  ws: string,
  id: string,
  provider: 'general' | 'telegram',
  use: (bytes: Buffer) => Promise<T>,
  expectedRevision?: number,
) {
  const row = (
    await db.query(
      'SELECT sealed,revision,key_version FROM credentials WHERE workspace=$1 AND id=$2 AND provider=$3 AND NOT revoked',
      [ws, id, provider],
    )
  ).rows[0];
  if (!row || (expectedRevision !== undefined && row.revision !== expectedRevision))
    throw Error('Credential unavailable');
  const bytes: Buffer = row.sealed;
  const decipher = createDecipheriv('aes-256-gcm', master(row.key_version), bytes.subarray(0, 12));
  decipher.setAAD(context(ws, id, row.revision, row.key_version));
  decipher.setAuthTag(bytes.subarray(12, 28));
  const secret = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
  try {
    return await use(secret);
  } finally {
    secret.fill(0);
  }
}
