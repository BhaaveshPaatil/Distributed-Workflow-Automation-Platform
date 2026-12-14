import { Pool, type PoolClient } from 'pg';
import { randomUUID } from 'node:crypto';
import { CronExpressionParser } from 'cron-parser';
import type { Draft, Graph, HistoryItem, Scenario, Monitor } from '@workflow/contracts';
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
    `SELECT r.id,r.created,r.state,r.version,v.publication,v.name,v.graph,
 (SELECT jsonb_agg(jsonb_build_object('node',s.node,'state',s.state,'branch',s.branch,'simulated',s.simulated,'attempts',s.token,
 'log',COALESCE((SELECT jsonb_agg(jsonb_build_object('worker',a.worker,'number',a.token,'state',a.state,'started',a.started,'ended',a.ended) ORDER BY a.token)
 FROM step_attempts a WHERE a.workspace=s.workspace AND a.run=s.run AND a.node=s.node),'[]'::jsonb)) ORDER BY ordinal)
 FROM steps s WHERE s.workspace=r.workspace AND s.run=r.id) AS steps
 FROM runs r JOIN versions v ON v.workspace=r.workspace AND v.id=r.version
 WHERE r.workspace=$1 AND v.workflow=$2 ORDER BY r.created DESC,r.id DESC LIMIT 11 OFFSET $3`,
    [workspace, id, offset],
  );
  return result.rows;
}

import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { activeEdge, advance, prepare, ready, type Checkpoint } from '@workflow/engine';
function key() {
  const value = process.env.RELAY_CHECKPOINT_KEY;
  if (!value || !/^([a-f0-9]{64})$/.test(value)) throw Error('Missing checkpoint key');
  return Buffer.from(value, 'hex');
}
function seal(scope: string, state: Checkpoint) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), nonce);
  cipher.setAAD(Buffer.from(scope));
  const bytes = Buffer.concat([cipher.update(JSON.stringify(state), 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), bytes]);
}
function open(scope: string, bytes: Buffer): Checkpoint {
  const decipher = createDecipheriv('aes-256-gcm', key(), bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(scope));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString(),
  );
}
export async function enqueue(
  workspace: string,
  id: string,
  requestId: string,
  graph: Graph,
  raw: string,
  scenario: Scenario = 'normal',
  timeout = 60,
  client?: PoolClient,
  publication?: string,
) {
  const state = prepare(graph, raw);
  const fingerprint = createHmac('sha256', key())
    .update(
      JSON.stringify([id, graph, raw, scenario, timeout, ...(publication ? [publication] : [])]),
    )
    .digest('hex');
  const insert = async (db: PoolClient) => {
    const v = publication ?? randomUUID();
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [workspace + requestId]);
    const previous = await db.query('SELECT fingerprint FROM runs WHERE workspace=$1 AND id=$2', [
      workspace,
      requestId,
    ]);
    if (previous.rowCount) {
      if (previous.rows[0].fingerprint !== fingerprint) throw Error('Conflicting request ID');
      return requestId;
    }
    const snapshot = publication
      ? await db.query(
          "SELECT 1 FROM versions v JOIN workflows w ON w.workspace=v.workspace AND w.id=v.workflow WHERE v.workspace=$1 AND v.workflow=$2 AND v.id=$3 AND v.publication IS NOT NULL AND v.graph=$4::jsonb AND COALESCE(w.draft->>'trash','false')='false' FOR SHARE OF w",
          [workspace, id, v, graph],
        )
      : await db.query(
          `INSERT INTO versions(workspace,id,workflow,name,graph)
 SELECT workspace,$3,id,draft->>'name',$4 FROM workflows WHERE workspace=$1 AND id=$2 AND NOT COALESCE((draft->>'trash')::boolean,false)`,
          [workspace, id, v, graph],
        );
    if (!snapshot.rowCount) throw Error('Save your workflow first');
    await db.query(
      "INSERT INTO runs(workspace,id,version,state,checkpoint,fingerprint,scenario,deadline,origin) VALUES($1,$2,$3,'Created',$4,$5,$6,clock_timestamp()+$7*interval '1 second',$8)",
      [
        workspace,
        requestId,
        v,
        seal(workspace + requestId, state),
        fingerprint,
        scenario,
        timeout,
        client ? 'Schedule' : 'Manual',
      ],
    );
    await db.query(
      `INSERT INTO steps(workspace,run,node,ordinal,state,simulated)
 SELECT $1,$2,n->>'id',idx-1,CASE WHEN (n->'data'->>'trigger')::boolean THEN 'Queued' ELSE 'Pending' END,false
 FROM jsonb_array_elements($3) WITH ORDINALITY AS x(n,idx)`,
      [workspace, requestId, JSON.stringify(graph.nodes)],
    );
    await db.query(
      `INSERT INTO edge_states(workspace,run,edge,state)
 SELECT $1,$2,e->>'id','Unresolved' FROM jsonb_array_elements($3) e`,
      [workspace, requestId, JSON.stringify(graph.edges)],
    );
    await dispatch(db, workspace, requestId);
    return requestId;
  };
  return client ? insert(client) : transaction(insert);
}
async function dispatch(db: PoolClient, ws: string, id: string) {
  await db.query(
    `INSERT INTO outbox(workspace,run,event)
 SELECT workspace,run,'ready:'||node FROM steps WHERE workspace=$1 AND run=$2 AND state='Queued' ON CONFLICT DO NOTHING`,
    [ws, id],
  );
}
type Job = {
  scenario: Scenario;
  workspace: string;
  id: string;
  node: string;
  token: number;
  graph: Graph;
  state: Checkpoint;
};
export function claim(
  workspace: string,
  delivery?: Delivery,
  worker = 'direct-test',
): Promise<Job | null> {
  return transaction(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,1))', [workspace]);
    // Serialize one step per run. Separate runs can be claimed independently.
    const result = await db.query(
      `SELECT r.id,r.scenario,r.checkpoint,v.graph,s.node,s.token,s.state
 FROM runs r JOIN versions v ON v.workspace=r.workspace AND v.id=r.version
 JOIN steps s ON s.workspace=r.workspace AND s.run=r.id
 JOIN outbox o ON o.workspace=r.workspace AND o.run=r.id AND o.event='ready:'||s.node
 WHERE r.workspace=$1 AND r.state IN ('Created','Running') AND r.deadline>clock_timestamp()
 AND (r.state='Running' OR (SELECT count(*) FROM runs used WHERE used.workspace=r.workspace AND used.state='Running')<2)
 AND ($2::uuid IS NULL OR (s.run=$2 AND s.node=$3 AND s.token=$4)) AND ((s.state='Queued' OR (s.state='RetryWait' AND s.retry_at<=now())) OR (s.state='Running' AND s.lease_until<=now()))
 AND NOT EXISTS(SELECT 1 FROM steps a WHERE a.workspace=r.workspace AND a.run=r.id AND a.state='Running' AND a.node<>s.node)
 ORDER BY r.created,s.ordinal LIMIT 1 FOR UPDATE OF r SKIP LOCKED`,
      [workspace, delivery?.id ?? null, delivery?.node ?? null, delivery?.token ?? null],
    );
    if (!result.rowCount) return null;
    const { id, node, token, graph, checkpoint, state } = result.rows[0];
    const params = [workspace, id, node];
    const valid = await db.query(
      "SELECT 1 FROM steps WHERE workspace=$1 AND run=$2 AND node=$3 AND token=$4 AND NOT EXISTS(SELECT 1 FROM steps other WHERE other.workspace=$1 AND other.run=$2 AND other.node<>$3 AND other.state='Running') AND (state='Queued' OR (state='RetryWait' AND retry_at<=now()) OR (state='Running' AND lease_until<=now()))",
      [...params, token],
    );
    if (!valid.rowCount) return null;
    if (state === 'Running')
      await db.query(
        "UPDATE step_attempts SET state='Expired',ended=now() WHERE workspace=$1 AND run=$2 AND node=$3 AND state='Running'",
        params,
      );
    await db.query("UPDATE runs SET state='Running' WHERE workspace=$1 AND id=$2", [workspace, id]);
    await db.query(
      "UPDATE steps SET state='Running',retry_at=NULL,token=token+1,lease_until=LEAST(clock_timestamp()+interval '10 seconds',(SELECT deadline FROM runs WHERE workspace=$1 AND id=$2)) WHERE workspace=$1 AND run=$2 AND node=$3",
      params,
    );
    await db.query(
      "INSERT INTO step_attempts(workspace,run,node,token,state,worker) VALUES($1,$2,$3,$4,'Running',$5)",
      [...params, token + 1, worker],
    );
    await db.query(
      "UPDATE outbox SET published=now() WHERE workspace=$1 AND run=$2 AND event='ready:'||$3 AND published IS NULL",
      params,
    );
    return {
      workspace,
      id,
      node,
      token: token + 1,
      graph,
      scenario: result.rows[0].scenario,
      state: open(workspace + id, checkpoint),
    };
  });
}
export async function complete(job: Job) {
  const { workspace: ws, id, node, token, graph } = job;
  const transient =
    graph.nodes.find((n) => n.id === node)?.data.trigger &&
    (job.scenario === 'exhaust' || (job.scenario === 'recover' && token === 1));
  if (transient && token < 3) return defer(job);
  let next = advance(graph, job.state, node, token > 3 || !!transient);
  if (transient) next.results.at(-1)!.note = 'Transient failure exhausted three attempts';
  const executed = next.results.at(-1)!;
  // Resolve skipped and blocked paths without starting attempts on them.
  for (;;) {
    const inactive = ready(graph, next.results).find((n) => n.state !== 'Queued');
    if (!inactive) break;
    next = advance(graph, next, inactive.node.id);
  }
  return transaction(async (db) => {
    const runKey = [ws, id];
    if (!(await lockLive(db, ws, id))) return false;
    const held = await db.query(
      "SELECT node FROM steps WHERE workspace=$1 AND run=$2 AND node=$3 AND token=$4 AND state='Running' AND lease_until>clock_timestamp()",
      [ws, id, node, token],
    );
    if (!held.rowCount) return false;
    await db.query(
      'UPDATE step_attempts SET state=$5,ended=clock_timestamp() WHERE workspace=$1 AND run=$2 AND node=$3 AND token=$4',
      [ws, id, node, token, executed.state],
    );
    for (const item of next.results.slice(job.state.results.length)) {
      await db.query(
        'UPDATE steps SET state=$4,branch=$5,simulated=$6,lease_until=NULL WHERE workspace=$1 AND run=$2 AND node=$3',
        [ws, id, item.id, item.state, item.branch ?? null, !!item.simulated],
      );
      for (const edge of graph.edges.filter((e) => e.source === item.id))
        await db.query(
          'UPDATE edge_states SET state=$4 WHERE workspace=$1 AND run=$2 AND edge=$3',
          [ws, id, edge.id, activeEdge(item, edge) ? 'Active' : 'Inactive'],
        );
    }
    const done = next.results.length === graph.nodes.length;
    const status = done
      ? next.results.some((r) => r.state === 'Failed')
        ? 'Failed'
        : 'Succeeded'
      : 'Running';
    await db.query(
      "UPDATE runs SET state=$3,checkpoint=$4,finished=CASE WHEN $3='Running' THEN NULL ELSE clock_timestamp() END WHERE workspace=$1 AND id=$2",
      [ws, id, status, seal(ws + id, next)],
    );
    if (done && status === 'Failed') {
      const failed = next.results.find((r) => r.state === 'Failed');
      const reason = failed?.note ?? 'Step failed';
      await db.query('UPDATE runs SET reason=$3 WHERE workspace=$1 AND id=$2', [ws, id, reason]);
      if (reason.includes('exhausted') || reason.includes('recovery limit'))
        await letter(db, ws, id, reason);
    }
    if (done)
      await db.query(
        "INSERT INTO outbox(workspace,run,event) VALUES($1,$2,'test.completed')",
        runKey,
      );
    else {
      const ids = ready(graph, next.results).map((n) => n.node.id);
      await db.query(
        "UPDATE steps SET state='Queued' WHERE workspace=$1 AND run=$2 AND node=ANY($3::text[]) AND state='Pending'",
        [ws, id, ids],
      );
      await dispatch(db, ws, id);
    }
    return true;
  });
}
export async function progress(ws: string, requestId: string) {
  const r = await pool().query(
    `SELECT state,reason,checkpoint,finished,finished<now()-interval '5 minutes' AS expired FROM runs WHERE workspace=$1 AND id=$2`,
    [ws, requestId],
  );
  if (!r.rowCount) return null;
  const { state, checkpoint, finished, expired } = r.rows[0];
  return {
    state,
    reason: r.rows[0].reason,
    done: !!finished || ['Succeeded', 'Failed'].includes(state),
    results: checkpoint && !expired ? open(ws + requestId, checkpoint).results : [],
  };
}
export async function sweep(ws: string) {
  await pool().query(
    "UPDATE runs SET checkpoint=NULL WHERE workspace=$1 AND checkpoint IS NOT NULL AND finished<now()-interval '5 minutes'",
    [ws],
  );
}

export type Delivery = { scope?: string; id: string; node: string; token: number };
export async function due(workspace: string) {
  // Pick one ready step per run. A lost queue job becomes eligible again after two seconds.
  const result = await pool().query<Delivery>(
    `SELECT id,node,token FROM (
 SELECT DISTINCT ON (r.id) r.id,s.node,s.token,o.published,r.created
 FROM runs r JOIN steps s ON s.workspace=r.workspace AND s.run=r.id
 JOIN outbox o ON o.workspace=s.workspace AND o.run=s.run AND o.event='ready:'||s.node
 WHERE r.workspace=$1 AND r.state IN ('Created','Running') AND r.deadline>clock_timestamp()
 AND (r.state='Running' OR (SELECT count(*) FROM runs used WHERE used.workspace=r.workspace AND used.state='Running')<2)
 AND (s.state='Queued' OR (s.state='RetryWait' AND s.retry_at<=now()) OR (s.state='Running' AND s.lease_until<=now()))
 AND NOT EXISTS (SELECT 1 FROM steps a WHERE a.workspace=r.workspace AND a.run=r.id AND a.state='Running' AND a.node<>s.node)
 ORDER BY r.id,s.ordinal
 ) x WHERE published IS NULL OR published<now()-interval '2 seconds'
 ORDER BY published NULLS FIRST,created LIMIT 32`,
    [workspace],
  );
  return result.rows;
}
export async function published(ws: string, d: Delivery) {
  await pool().query(
    `UPDATE outbox o SET published=now()
 WHERE o.workspace=$1 AND o.run=$2 AND o.event='ready:'||$3
 AND EXISTS(SELECT 1 FROM steps s WHERE s.workspace=o.workspace AND s.run=o.run AND s.node=$3 AND s.token=$4)`,
    [ws, d.id, d.node, d.token],
  );
}
export async function heartbeat(ws: string, worker: string) {
  await pool().query(
    'INSERT INTO worker_status(workspace,worker) VALUES($1,$2) ON CONFLICT(workspace,worker) DO UPDATE SET seen=clock_timestamp()',
    [ws, worker],
  );
}
export async function workers(ws: string) {
  const r = await pool().query(
    `SELECT worker,seen FROM worker_status WHERE workspace=$1 AND seen>now()-interval '12 seconds' ORDER BY worker`,
    [ws],
  );
  return r.rows;
}
async function letter(db: PoolClient, ws: string, id: string, reason: string) {
  await db.query(
    'INSERT INTO dead_letters(workspace,run,reason) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
    [ws, id, reason],
  );
}
async function terminate(db: PoolClient, ws: string, id: string, state: 'Cancelled' | 'TimedOut') {
  const reason = state === 'Cancelled' ? 'Cancelled by user' : 'Run deadline exceeded';
  await db.query(
    'UPDATE runs SET state=$3,reason=$4,finished=clock_timestamp(),checkpoint=NULL WHERE workspace=$1 AND id=$2',
    [ws, id, state, reason],
  );
  await db.query(
    "UPDATE steps SET state=$3,lease_until=NULL,retry_at=NULL WHERE workspace=$1 AND run=$2 AND state IN ('Pending','Running','Queued','RetryWait')",
    [ws, id, state],
  );
  await db.query(
    "UPDATE step_attempts SET state=$3,ended=clock_timestamp() WHERE workspace=$1 AND run=$2 AND state='Running'",
    [ws, id, state],
  );
  await db.query("INSERT INTO outbox(workspace,run,event) VALUES($1,$2,'test.completed')", [
    ws,
    id,
  ]);
  if (state === 'TimedOut') await letter(db, ws, id, reason);
}
async function lockLive(db: PoolClient, ws: string, id: string) {
  const r = await db.query(
    "SELECT deadline<=clock_timestamp() AS late FROM runs WHERE workspace=$1 AND id=$2 AND state IN ('Created','Running') FOR UPDATE",
    [ws, id],
  );
  if (!r.rowCount) return false;
  if (!r.rows[0].late) return true;
  await terminate(db, ws, id, 'TimedOut');
  return false;
}
export function cancel(ws: string, id: string) {
  return transaction(async (db) => {
    if (!(await lockLive(db, ws, id))) return false;
    await terminate(db, ws, id, 'Cancelled');
    return true;
  });
}
export async function expire(ws: string) {
  return transaction(async (db) => {
    const rows = await db.query(
      "SELECT id FROM runs WHERE workspace=$1 AND state IN ('Created','Running') AND deadline<=now() LIMIT 32 FOR UPDATE SKIP LOCKED",
      [ws],
    );
    for (const r of rows.rows) await terminate(db, ws, r.id, 'TimedOut');
  });
}
async function defer(job: Job) {
  const { workspace: ws, id, node, token } = job;
  return transaction(async (db) => {
    if (!(await lockLive(db, ws, id))) return false;
    const args = [ws, id, node, token];
    const r = await db.query(
      `UPDATE steps SET state='RetryWait',lease_until=NULL,
 retry_at=clock_timestamp()+interval '1 second'*(power(2,token-1)+random()*0.25)
 WHERE workspace=$1 AND run=$2 AND node=$3 AND token=$4 AND state='Running' AND lease_until>clock_timestamp()`,
      args,
    );
    if (!r.rowCount) return false;
    await db.query(
      "UPDATE step_attempts SET state='Transient',ended=clock_timestamp() WHERE workspace=$1 AND run=$2 AND node=$3 AND token=$4",
      args,
    );
    await db.query(
      "UPDATE outbox SET published=NULL WHERE workspace=$1 AND run=$2 AND event='ready:'||$3",
      [ws, id, node],
    );
    return true;
  });
}
export function nextInstant(cron: string, zone: string, now: Date) {
  if (cron.trim().split(/\s+/).length !== 5 || !/^[\d *,/-]+$/.test(cron))
    throw Error('Use five numeric cron fields');
  new Intl.DateTimeFormat('en', { timeZone: zone });
  return CronExpressionParser.parse(cron, { currentDate: now, tz: zone }).next().toDate();
}
export async function schedule(
  ws: string,
  workflow: string,
  graph: Graph,
  cron: string,
  zone: string,
  revision: number,
) {
  prepare(graph, '{}');
  const next = nextInstant(cron, zone, new Date());
  const r = await pool().query(
    `INSERT INTO schedules(workspace,workflow,graph,cron,zone,next_at,enabled)
 SELECT workspace,id,$3,$4,$5,$6,true FROM workflows WHERE workspace=$1 AND id=$2 AND revision=$7 AND NOT COALESCE((draft->>'trash')::boolean,false)
 ON CONFLICT(workspace,workflow) DO UPDATE SET graph=excluded.graph,cron=excluded.cron,zone=excluded.zone,next_at=excluded.next_at,enabled=true`,
    [ws, workflow, graph, cron, zone, next, revision],
  );
  if (!r.rowCount) throw Error('Reload your saved draft');
  return next;
}
export async function disable(ws: string, id: string) {
  await pool().query('UPDATE schedules SET enabled=false WHERE workspace=$1 AND workflow=$2', [
    ws,
    id,
  ]);
}
export async function tick(ws: string) {
  return transaction(async (db) => {
    const rows = await db.query(
      `SELECT s.*,now() AS current_time_db,COALESCE((w.draft->>'trash')::boolean,false) AS trash
 FROM schedules s JOIN workflows w ON w.workspace=s.workspace AND w.id=s.workflow
 WHERE s.workspace=$1 AND s.enabled AND s.next_at<=now() ORDER BY next_at LIMIT 1 FOR UPDATE OF s,w SKIP LOCKED`,
      [ws],
    );
    if (!rows.rowCount) return;
    const r = rows.rows[0];
    if (r.trash) {
      await db.query('UPDATE schedules SET enabled=false WHERE workspace=$1 AND workflow=$2', [
        ws,
        r.workflow,
      ]);
      return;
    }
    const next = nextInstant(r.cron, r.zone, r.current_time_db);
    await db.query('UPDATE schedules SET next_at=$3 WHERE workspace=$1 AND workflow=$2', [
      ws,
      r.workflow,
      next,
    ]);
    if (r.current_time_db.getTime() - r.next_at.getTime() >= 60000) return;
    const id = randomUUID();
    await enqueue(
      ws,
      r.workflow,
      id,
      r.graph,
      JSON.stringify({ message: 'Scheduled test', approved: true, scheduledAt: r.next_at }),
      'normal',
      60,
      db,
    );
    await db.query('INSERT INTO occurrences(workspace,workflow,instant,run) VALUES($1,$2,$3,$4)', [
      ws,
      r.workflow,
      r.next_at,
      id,
    ]);
    return id;
  });
}
export async function review(ws: string, id: string) {
  return (
    await pool().query(
      'UPDATE dead_letters SET reviewed=now() WHERE workspace=$1 AND run=$2 AND reviewed IS NULL',
      [ws, id],
    )
  ).rowCount;
}
export async function monitor(ws: string, filter: string, offset: number): Promise<Monitor> {
  const db = pool();
  const summary = await db.query(
    `SELECT count(*)::int total,count(*) FILTER(WHERE state IN ('Created','Running'))::int active,
 count(*) FILTER(WHERE state IN ('Failed','TimedOut'))::int failed,
 (SELECT count(*)::int FROM dead_letters WHERE workspace=$1 AND reviewed IS NULL) unreviewed
 FROM runs WHERE workspace=$1`,
    [ws],
  );
  const rows = await db.query(
    `SELECT r.id,v.name,r.state,r.created,r.deadline,r.origin,r.reason,d.reviewed,d.run IS NOT NULL AS dead,
 (SELECT jsonb_agg(jsonb_build_object('node',s.node,'label',v.graph->'nodes'->s.ordinal->'data'->>'label','state',s.state,'token',s.token,'retry_at',s.retry_at) ORDER BY s.ordinal)
 FROM steps s WHERE s.workspace=r.workspace AND s.run=r.id) AS steps
 FROM runs r JOIN versions v ON v.workspace=r.workspace AND v.id=r.version
 LEFT JOIN dead_letters d ON d.workspace=r.workspace AND d.run=r.id WHERE r.workspace=$1 AND
 ($2='All' OR ($2='Active' AND r.state IN ('Created','Running')) OR ($2='Failed' AND r.state IN ('Failed','TimedOut')) OR ($2='Dead letters' AND d.run IS NOT NULL))
 ORDER BY r.created DESC,r.id DESC LIMIT 11 OFFSET $3`,
    [ws, filter, offset],
  );
  const schedules = await db.query(
    `SELECT s.workflow,w.draft->>'name' AS name,s.cron,s.zone,s.next_at FROM schedules s JOIN workflows w ON w.workspace=s.workspace AND w.id=s.workflow WHERE s.workspace=$1 AND enabled ORDER BY next_at`,
    [ws],
  );
  return { ...summary.rows[0], rows: rows.rows, schedules: schedules.rows, limit: 2 };
}
import { argon2, createHash, timingSafeEqual } from 'node:crypto';
function passwordHash(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) =>
    argon2(
      'argon2id',
      { message: password, nonce: salt, parallelism: 1, tagLength: 32, memory: 65536, passes: 3 },
      (err, hash) => (err ? reject(err) : resolve(hash)),
    ),
  );
}
const digest = (token: string) => createHash('sha256').update(token).digest('hex');
export async function session(token: string) {
  if (!token) return null;
  const r = await pool().query<{ email: string; workspace: string }>(
    `SELECT a.email,w.name,w.id AS workspace FROM sessions s JOIN accounts a ON a.id=s.account JOIN workspaces w ON w.owner=a.id WHERE s.digest=$1 AND s.expires>now()`,
    [digest(token)],
  );
  return r.rows[0] ?? null;
}
export async function logout(token: string) {
  await pool().query('DELETE FROM sessions WHERE digest=$1 OR expires<=now()', [digest(token)]);
}
export async function authenticate(
  action: 'register' | 'login',
  email: string,
  password: string,
  old: string,
) {
  const budget = await pool().query(
    `INSERT INTO login_limits VALUES($1,now(),1)
 ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN login_limits.started<now()-interval '5 minutes' THEN 1 ELSE login_limits.attempts+1 END,
 started=CASE WHEN login_limits.started<now()-interval '5 minutes' THEN now() ELSE login_limits.started END RETURNING attempts`,
    [digest(email)],
  );
  if (budget.rows[0].attempts > 15) return null;
  const existing = (await pool().query('SELECT id,salt,hash FROM accounts WHERE email=$1', [email]))
    .rows[0];
  const salt = existing?.salt ?? randomBytes(16);
  const hash = await passwordHash(password, salt);
  if (action === 'login' && (!existing || !timingSafeEqual(hash, existing.hash))) return null;
  if (action === 'register' && existing) return null;
  const id = existing?.id ?? randomUUID(),
    token = randomBytes(32).toString('hex');
  return transaction(async (db) => {
    if (
      action === 'login' &&
      !(await db.query('SELECT id FROM accounts WHERE id=$1 AND hash=$2 FOR UPDATE', [id, hash]))
        .rowCount
    )
      return null;
    if (action === 'register') {
      const r = await db.query(
        'INSERT INTO accounts(id,email,salt,hash) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
        [id, email, salt, hash],
      );
      if (!r.rowCount) return null;
      await db.query('INSERT INTO workspaces(id,owner) VALUES($1,$2)', [randomUUID(), id]);
    }
    await db.query('DELETE FROM sessions WHERE digest=$1 OR expires<=now()', [digest(old)]);
    await db.query("INSERT INTO sessions VALUES($1,$2,now()+interval '12 hours')", [
      digest(token),
      id,
    ]);
    return token;
  });
}
export async function activeScopes() {
  const r = await pool().query<{ id: string }>(`SELECT w.id FROM workspaces w WHERE
 EXISTS(SELECT 1 FROM runs r WHERE r.workspace=w.id AND (r.state IN ('Created','Running') OR r.checkpoint IS NOT NULL))
 OR EXISTS(SELECT 1 FROM schedules s WHERE s.workspace=w.id AND s.enabled AND s.next_at<=now()) ORDER BY w.id`);
  return ['local-preview', ...r.rows.map((x) => x.id)];
}
export async function registered(scope: string) {
  return (await pool().query('SELECT 1 FROM workspaces WHERE id=$1', [scope])).rowCount === 1;
}

export async function issueRecovery(email: string) {
  const code = randomBytes(32).toString('hex');
  const result = await pool().query(
    "INSERT INTO recovery_tokens SELECT id,$2,clock_timestamp()+interval '15 minutes' FROM accounts WHERE email=$1 ON CONFLICT(account) DO UPDATE SET digest=excluded.digest,expires=excluded.expires",
    [email.trim().toLowerCase(), digest(code)],
  );
  return result.rowCount ? code : null;
}
export async function resetPassword(code: string, password: string) {
  if (password.length < 12 || password.length > 128) return false;
  const key = digest(code);
  if (
    !(await pool().query('SELECT 1 FROM recovery_tokens WHERE digest=$1 AND expires>now()', [key]))
      .rowCount
  )
    return false;
  const salt = randomBytes(16),
    hash = await passwordHash(password, salt);
  return transaction(async (db) => {
    const row = (
      await db.query(
        'DELETE FROM recovery_tokens WHERE digest=$1 AND expires>clock_timestamp() RETURNING account',
        [key],
      )
    ).rows[0];
    if (!row) return false;
    await db.query('UPDATE accounts SET salt=$1,hash=$2 WHERE id=$3', [salt, hash, row.account]);
    await db.query('DELETE FROM sessions WHERE account=$1', [row.account]);
    return true;
  });
}

import type { Settings, SettingsCommand } from '@workflow/contracts';
export async function settings(token: string, body: SettingsCommand): Promise<Settings | null> {
  return transaction(async (db) => {
    const owner = (
      await db.query(
        'SELECT w.owner FROM sessions s JOIN workspaces w ON w.owner=s.account WHERE s.digest=$1 AND s.expires>now() AND w.id=$2 FOR UPDATE OF w',
        [digest(token), body.workspace],
      )
    ).rows[0]?.owner;
    if (!owner) return null;
    if (body.action === 'profile') {
      await db.query('UPDATE accounts SET display_name=$1 WHERE id=$2', [body.display, owner]);
      await db.query('UPDATE workspaces SET name=$1 WHERE id=$2', [body.name, body.workspace]);
    }
    if (body.action === 'grant') {
      const grant = await db.query(
        'INSERT INTO memberships SELECT $1,id FROM accounts WHERE id=$2 AND id<>$3 ON CONFLICT DO NOTHING',
        [body.workspace, body.member, owner],
      );
      if (!grant.rowCount) return null;
    }
    if (body.action === 'revoke')
      await db.query('DELETE FROM memberships WHERE workspace=$1 AND member=$2', [
        body.workspace,
        body.member,
      ]);
    const profile = (
      await db.query(
        'SELECT a.id,a.display_name AS display,w.name FROM accounts a JOIN workspaces w ON a.id=w.owner WHERE a.id=$1',
        [owner],
      )
    ).rows[0];
    const members = (
      await db.query(
        'SELECT a.id,a.display_name AS display FROM memberships m JOIN accounts a ON m.member=a.id WHERE m.workspace=$1 ORDER BY a.id',
        [body.workspace],
      )
    ).rows;
    const shared = (
      await db.query(
        "SELECT w.id AS workspace,w.name,COALESCE(json_agg(json_build_object('name',f.draft->>'name','steps',f.draft->'steps') ORDER BY f.id) FILTER(WHERE f.id IS NOT NULL),'[]') AS workflows FROM memberships m JOIN workspaces w ON m.workspace=w.id LEFT JOIN workflows f ON f.workspace=w.id AND COALESCE(f.draft->>'trash','false')='false' WHERE m.member=$1 GROUP BY w.id ORDER BY w.name",
        [owner],
      )
    ).rows;
    return { ...profile, members, shared };
  });
}

export async function publishDraft(ws: string, id: string, revision: number) {
  return transaction(async (db) => {
    const row = (
      await db.query(
        "SELECT draft FROM workflows WHERE workspace=$1 AND id=$2 AND revision=$3 AND COALESCE(draft->>'trash','false')='false' FOR UPDATE",
        [ws, id, revision],
      )
    ).rows[0];
    if (!row) return null;
    const { graph, name } = row.draft;
    if (!graph) return null;
    prepare(graph, '{}');
    await db.query(
      'INSERT INTO versions(workspace,workflow,id,name,graph,revision,publication,published) SELECT $1,$2,$3,$4,$5,$6,COALESCE(MAX(publication),0)+1,now() FROM versions WHERE workspace=$1 AND workflow=$2 ON CONFLICT(workspace,workflow,revision) DO NOTHING',
      [ws, id, randomUUID(), name, graph, revision],
    );
    return (
      await db.query(
        'SELECT id,publication FROM versions WHERE workspace=$1 AND workflow=$2 AND revision=$3',
        [ws, id, revision],
      )
    ).rows[0];
  });
}
export async function publications(ws: string, id: string, offset: number) {
  return (
    await pool().query(
      "SELECT id,name,publication,revision,published,jsonb_array_length(graph->'nodes') AS count FROM versions WHERE workspace=$1 AND workflow=$2 AND publication IS NOT NULL ORDER BY publication DESC LIMIT 11 OFFSET $3",
      [ws, id, offset],
    )
  ).rows;
}
export async function version(ws: string, id: string, key: string) {
  return (
    await pool().query(
      'SELECT name,graph FROM versions WHERE workspace=$1 AND workflow=$2 AND id=$3 AND publication IS NOT NULL',
      [ws, id, key],
    )
  ).rows[0];
}

import type { Dashboard, WorkflowStatus } from '@workflow/contracts';
export async function dashboard(workspace: string, days: 7 | 30): Promise<Dashboard> {
  const result = await pool().query<Dashboard>(
    `WITH calendar AS (
 SELECT (now() AT TIME ZONE 'UTC')::date - n AS day FROM generate_series(0,$2::int-1) n
), activity AS (
 SELECT id,version,created,state,origin,reason,(created AT TIME ZONE 'UTC')::date AS day
 FROM runs WHERE workspace=$1 AND created >= ((SELECT min(day) FROM calendar)::timestamp AT TIME ZONE 'UTC') AND created<=now()
), daily AS (
 SELECT to_char(c.day,'YYYY-MM-DD') AS day,count(a.id)::int total,
 count(*) FILTER(WHERE a.state='Succeeded')::int ok,
 count(*) FILTER(WHERE a.state IN ('Failed','TimedOut'))::int failed,
 count(*) FILTER(WHERE a.state='Cancelled')::int cancelled,
 count(*) FILTER(WHERE a.state IN ('Created','Running'))::int active
 FROM calendar c LEFT JOIN activity a ON c.day=a.day GROUP BY c.day
), recent AS (
 SELECT a.id,v.name,a.created,a.state,a.origin,v.publication,a.reason FROM activity a
 JOIN versions v ON v.workspace=$1 AND v.id=a.version ORDER BY a.created DESC,a.id DESC LIMIT 5
)
SELECT (SELECT json_agg(d ORDER BY d.day) FROM daily d) days,
COALESCE((SELECT json_agg(r ORDER BY r.created DESC,r.id DESC) FROM recent r),'[]') recent`,
    [workspace, days],
  );
  return result.rows[0]!;
}
export async function statuses(workspace: string) {
  return (
    await pool().query<WorkflowStatus>(
      `WITH latest AS (
 SELECT DISTINCT ON (v.workflow) v.workflow,r.state FROM runs r JOIN versions v ON r.workspace=v.workspace AND r.version=v.id
 WHERE r.workspace=$1 ORDER BY v.workflow,r.created DESC,r.id DESC
), published AS (
 SELECT workflow,max(publication) AS publication FROM versions WHERE workspace=$1 AND publication IS NOT NULL GROUP BY workflow
)
SELECT w.id,p.publication,COALESCE(s.enabled,false) scheduled,l.state FROM workflows w
LEFT JOIN latest l ON l.workflow=w.id LEFT JOIN published p ON p.workflow=w.id
LEFT JOIN schedules s ON s.workspace=w.workspace AND s.workflow=w.id
WHERE w.workspace=$1 AND COALESCE(w.draft->>'trash','false')='false'`,
      [workspace],
    )
  ).rows;
}
