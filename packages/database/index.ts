import { Pool, type PoolClient } from 'pg';
import { randomUUID } from 'node:crypto';
import type { Draft, Graph, HistoryItem } from '@workflow/contracts';
const cache = globalThis as typeof globalThis & { relayPool?: Pool };
export function pool() {
  if (!process.env.DATABASE_URL) throw Error('Missing DATABASE_URL');
  if (cache.relayPool) return cache.relayPool;
  const db = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 4,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000,
  });
  db.on('error', () =>
    console.warn('Idle database connection lost. A new connection will be opened on demand.'),
  );
  cache.relayPool = db;
  return db;
}
async function transaction<T>(work: (db: PoolClient) => Promise<T>) {
  const db = await pool().connect();
  try {
    await db.query('BEGIN');
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}
export async function load(workspace: string, seed: Draft[]) {
  return transaction(async (db) => {
    if (seed.length)
      await db.query(
        `INSERT INTO workflows(workspace,id,draft)
 SELECT $1,d->>'id',d-'revision' FROM jsonb_array_elements($2::jsonb) d
 ON CONFLICT DO NOTHING`,
        [workspace, JSON.stringify(seed)],
      );
    const result = await db.query<{ draft: Draft; revision: number }>(
      'SELECT draft,revision FROM workflows WHERE workspace=$1 ORDER BY id',
      [workspace],
    );
    return result.rows.map(({ draft, revision }) => ({ ...draft, revision }));
  });
}
export async function save(workspace: string, row: Draft) {
  const { revision, ...draft } = row;
  const result = await pool().query<{ revision: number }>(
    revision === 0
      ? 'INSERT INTO workflows(workspace,id,draft) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING revision'
      : 'UPDATE workflows SET draft=$3,revision=revision+1 WHERE workspace=$1 AND id=$2 AND revision=$4 RETURNING revision',
    revision === 0 ? [workspace, row.id, draft] : [workspace, row.id, draft, revision],
  );
  return result.rows[0]?.revision;
}
type Outcome = { id: string; state: string; simulated?: boolean; branch?: string };
export async function record(
  workspace: string,
  id: string,
  requestId: string,
  graph: Graph,
  results: Outcome[],
) {
  return transaction(async (db) => {
    const version = randomUUID();
    const inserted = await db.query(
      `INSERT INTO versions(workspace,id,workflow,name,graph)
 SELECT workspace,$3,id,draft->>'name',$4 FROM workflows WHERE workspace=$1 AND id=$2`,
      [workspace, id, version, graph],
    );
    if (!inserted.rowCount) throw Error('Unknown draft');
    const state = results.some((r) => r.state === 'Failed') ? 'Failed' : 'Succeeded';
    await db.query('INSERT INTO runs(workspace,id,version,state) VALUES($1,$2,$3,$4)', [
      workspace,
      requestId,
      version,
      state,
    ]);
    const outcomes = results.map(({ id, state, simulated, branch }, ordinal) => ({
      id,
      state,
      simulated: !!simulated,
      branch,
      ordinal,
    }));
    await db.query(
      `INSERT INTO steps(workspace,run,node,ordinal,state,simulated,branch)
 SELECT $1,$2,id,ordinal,state,simulated,branch FROM jsonb_to_recordset($3::jsonb)
 AS x(id text,ordinal int,state text,simulated boolean,branch text)`,
      [workspace, requestId, JSON.stringify(outcomes)],
    );
    await db.query("INSERT INTO outbox(workspace,run,event) VALUES($1,$2,'test.completed')", [
      workspace,
      requestId,
    ]);
    return requestId;
  });
}
export async function history(workspace: string, id: string, offset: number) {
  const result = await pool().query<HistoryItem>(
    `SELECT r.id,r.created,r.state,r.version,v.name,v.graph,
 (SELECT jsonb_agg(jsonb_build_object('node',s.node,'state',s.state,'branch',s.branch,'simulated',s.simulated) ORDER BY ordinal)
 FROM steps s WHERE s.workspace=r.workspace AND s.run=r.id) AS steps
 FROM runs r JOIN versions v ON v.workspace=r.workspace AND v.id=r.version
 WHERE r.workspace=$1 AND v.workflow=$2 ORDER BY r.created DESC,r.id DESC LIMIT 11 OFFSET $3`,
    [workspace, id, offset],
  );
  return result.rows;
}
