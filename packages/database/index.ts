import { newPassword, telegramAt, telegramTemplate } from '@workflow/contracts';
import { withCredential } from './vault.ts';
import type { ManualTelegram, TelegramStatus } from '@workflow/contracts';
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
export async function credentialAvailable(ws: string, id: string) {
  if (ws === 'local-preview') return false;
  return (
    (
      await pool().query(
        "SELECT 1 FROM credentials WHERE workspace=$1 AND id=$2 AND provider='telegram' AND NOT revoked",
        [ws, id],
      )
    ).rowCount === 1
  );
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
const deliverySql = `(SELECT jsonb_build_object('decision',t.decision,'recorded',t.recorded,'canRetry',r.checkpoint IS NOT NULL AND r.finished>=now()-interval '5 minutes')
FROM telegram_dispatch td LEFT JOIN telegram_review t USING(workspace,run,node)
WHERE td.workspace=s.workspace AND td.run=s.run AND td.node=s.node AND td.status='uncertain' AND r.scenario='telegramLost' AND r.finished IS NOT NULL)`;
export async function history(workspace: string, id: string, offset: number) {
  const result = await pool().query<HistoryItem>(
    `SELECT r.id,r.created,r.reason,round(extract(epoch FROM (coalesce(r.finished,CASE WHEN r.state IN ('Created','Running') THEN now() END)-r.created))*1000)::bigint::float8 AS duration,r.state,r.version,v.publication,v.name,v.graph,
 (SELECT jsonb_agg(jsonb_build_object('node',s.node,'state',s.state,'branch',s.branch,'simulated',s.simulated,'attempts',s.token,
 'manual',(SELECT m.status FROM telegram_manual m WHERE m.workspace=s.workspace AND m.run=s.run AND m.node=s.node),'delivery',${deliverySql},'log',COALESCE((SELECT jsonb_agg(jsonb_build_object('worker',a.worker,'number',a.token,'state',a.state,'started',a.started,'ended',a.ended) ORDER BY a.token)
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
function seal(scope: string, state: Checkpoint | string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), nonce);
  cipher.setAAD(Buffer.from(scope));
  const bytes = Buffer.concat([cipher.update(JSON.stringify(state), 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), bytes]);
}
function open<T = Checkpoint>(scope: string, bytes: Buffer): T {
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
  intent?: SendIntent,
) {
  const state = { ...prepare(graph, raw), intent };
  const fingerprint = createHmac('sha256', key())
    .update(
      JSON.stringify([
        id,
        graph,
        raw,
        scenario,
        timeout,
        ...(intent ? [intent] : []),
        ...(publication ? [publication] : []),
      ]),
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
        intent ? 'Manual' : client ? (publication ? 'Webhook' : 'Schedule') : 'Manual',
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
  origin: string;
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
      `SELECT r.id,r.origin,r.scenario,r.checkpoint,v.graph,s.node,s.token,s.state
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
      origin: result.rows[0].origin,
      scenario: result.rows[0].scenario,
      state: open(workspace + id, checkpoint),
    };
  });
}
export async function authorized(job: Job) {
  return (
    (
      await pool().query(
        "SELECT 1 FROM steps s JOIN runs r ON r.workspace=s.workspace AND r.id=s.run WHERE s.workspace=$1 AND s.run=$2 AND s.node=$3 AND s.token=$4 AND s.state='Running' AND r.state='Running' AND s.lease_until>clock_timestamp() AND r.deadline>clock_timestamp()",
        [job.workspace, job.id, job.node, job.token],
      )
    ).rowCount === 1
  );
}
export async function complete(job: Job, http?: import('@workflow/contracts').HttpOutcome) {
  const { workspace: ws, id, node, token, graph } = job;
  const transient =
    graph.nodes.find((n) => n.id === node)?.data.trigger &&
    (job.scenario === 'exhaust' || (job.scenario === 'recover' && token === 1));
  if (transient && token < 3) return defer(job);
  const ref = graph.nodes.find((n) => n.id === node)?.data.telegram?.credentialId;
  const active = ref ? await credentialAvailable(ws, ref) : false;
  let next = advance(graph, job.state, node, token > 3 || !!transient, http, active);
  if (transient) next.results.at(-1)!.note = 'Transient failure exhausted three attempts';
  const lost =
    job.scenario === 'telegramLost' &&
    graph.nodes.some((n) => n.id === node && n.data.step === 'Telegram') &&
    next.results.at(-1)?.state === 'Succeeded';
  if (lost) {
    next = advance(graph, job.state, node, true);
    next.results.at(-1)!.note = 'Telegram reply lost (simulation). Review delivery in Run history.';
  }
  const executed = next.results.at(-1)!;
  if (
    job.origin === 'Webhook' &&
    executed.state === 'Succeeded' &&
    graph.nodes.some((n) => n.id === node && n.data.trigger && n.data.step === 'Webhook')
  ) {
    delete executed.simulated;
    executed.note = 'Signed webhook received';
  }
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
    if (lost)
      await db.query(
        'INSERT INTO telegram_dispatch(workspace,run,node,token) VALUES($1,$2,$3,$4)',
        [ws, id, node, token],
      );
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
    const direct = (job.state as Checkpoint & { intent?: SendIntent }).intent;
    if (status === 'Succeeded' && direct) {
      const { node: step, credential, revision, chat, text, actor } = direct;
      const result = next.results.find((r) => r.id === step);
      if (!result?.simulated || (result.output as { text?: string })?.text !== text)
        throw Error('Output changed');
      await db.query(
        'INSERT INTO telegram_manual(workspace,run,node,credential,revision,actor,target) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING',
        [
          ws,
          id,
          step,
          credential,
          revision,
          actor,
          seal(targetScope(ws, id, step, credential, revision), chat),
        ],
      );
    }
    if (status === 'Succeeded' && job.origin === 'Schedule') {
      const schedule = (
        await db.query(
          `SELECT s.*,o.instant FROM occurrences o JOIN schedules s USING(workspace,workflow,approval)
WHERE o.workspace=$1 AND o.run=$2 AND s.enabled FOR SHARE OF s`,
          runKey,
        )
      ).rows[0];
      if (schedule) {
        const { node: step, credential, revision, chat, text, actor } = readPolicy(ws, schedule);
        const result = next.results.find((r) => r.id === step);
        if (result?.simulated && (result.output as { text?: string })?.text === text) {
          const target = seal(targetScope(ws, id, step, credential, revision), chat);
          await db.query(
            `INSERT INTO telegram_manual(workspace,run,node,credential,revision,actor,target,approval) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,
            [ws, id, step, credential, revision, actor, target, schedule.approval],
          );
        }
      }
    }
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
    `SELECT (SELECT status FROM telegram_manual WHERE workspace=$1 AND run=$2 LIMIT 1) as receipt,state,reason,checkpoint,finished,finished<now()-interval '5 minutes' AS expired FROM runs WHERE workspace=$1 AND id=$2`,
    [ws, requestId],
  );
  if (!r.rowCount) return null;
  const { state, checkpoint, finished, expired } = r.rows[0];
  return {
    state,
    receipt: r.rows[0].receipt,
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
export async function nextRetryDelay(workspace: string) {
  const result = await pool().query<{ delay: number | null }>(
    `SELECT ceil(extract(epoch FROM min(least(s.retry_at,r.deadline)) - clock_timestamp()) * 1000)::float8 AS delay
     FROM steps s JOIN runs r ON r.workspace=s.workspace AND r.id=s.run
     WHERE s.workspace=$1 AND s.state='RetryWait' AND r.state='Running'`,
    [workspace],
  );
  return result.rows[0]?.delay ?? null;
}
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
 ON CONFLICT(workspace,workflow) DO UPDATE SET graph=excluded.graph,cron=excluded.cron,zone=excluded.zone,next_at=excluded.next_at,enabled=true WHERE schedules.approval IS NULL`,
    [ws, workflow, graph, cron, zone, next, revision],
  );
  if (!r.rowCount) throw Error('Reload your saved draft');
  return next;
}
export async function disable(ws: string, id: string) {
  await pool().query(
    'UPDATE schedules SET enabled=false,approval=NULL,telegram=NULL WHERE workspace=$1 AND workflow=$2',
    [ws, id],
  );
}
// A signed wake-up can only advance schedules already due when it was issued.
export async function tickDue(issued: Date) {
  const due = await pool().query<{ workspace: string; workflow: string }>(
    'SELECT workspace,workflow FROM schedules WHERE enabled AND next_at<=LEAST(now(),$1::timestamptz) ORDER BY next_at,workspace,workflow LIMIT 20',
    [issued],
  );
  let started = 0;
  for (const row of due.rows) {
    if (await tick(row.workspace, { workflow: row.workflow, issued })) started++;
  }
  return started;
}

export async function tick(ws: string, wake?: { workflow: string; issued: Date }) {
  return transaction(async (db) => {
    const rows = await db.query(
      `SELECT s.*,now() AS current_time_db,COALESCE((w.draft->>'trash')::boolean,false) AS trash
 FROM schedules s JOIN workflows w ON w.workspace=s.workspace AND w.id=s.workflow
 WHERE s.workspace=$1 AND s.enabled AND s.next_at<=now()
 AND ($2::text IS NULL OR s.workflow=$2) AND ($3::timestamptz IS NULL OR s.next_at<=$3)
 ORDER BY next_at LIMIT 1 FOR UPDATE OF s,w SKIP LOCKED`,
      [ws, wake?.workflow ?? null, wake?.issued ?? null],
    );
    if (!rows.rowCount) return;
    const r = rows.rows[0];
    if (r.trash) {
      await db.query(
        'UPDATE schedules SET enabled=false,approval=NULL,telegram=NULL WHERE workspace=$1 AND workflow=$2',
        [ws, r.workflow],
      );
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
      JSON.stringify(
        r.approval
          ? { message: readPolicy(ws, r).text, approved: true }
          : { message: 'Scheduled test', approved: true, scheduledAt: r.next_at },
      ),
      'normal',
      60,
      db,
    );
    await db.query(
      'INSERT INTO occurrences(workspace,workflow,instant,run,approval) VALUES($1,$2,$3,$4,$5)',
      [ws, r.workflow, r.next_at, id, r.approval],
    );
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
import type { RunFilters } from '@workflow/contracts';
export async function monitor(
  ws: string,
  filter: string,
  offset: number,
  options: RunFilters = {},
): Promise<Monitor> {
  const db = pool();
  const summary = await db.query(
    `SELECT count(*)::int total,count(*) FILTER(WHERE state IN ('Created','Running'))::int active,
 count(*) FILTER(WHERE state IN ('Failed','TimedOut'))::int failed,
 (SELECT count(*)::int FROM dead_letters WHERE workspace=$1 AND reviewed IS NULL) unreviewed
 FROM runs WHERE workspace=$1`,
    [ws],
  );
  const rows = await db.query(
    `SELECT r.id,v.name,v.publication,round(extract(epoch FROM (coalesce(r.finished,CASE WHEN r.state IN ('Created','Running') THEN now() END)-r.created))*1000)::bigint::float8 AS duration,r.state,r.created,r.deadline,r.origin,r.reason,d.reviewed,d.run IS NOT NULL AS dead,
 (SELECT jsonb_agg(jsonb_build_object('node',s.node,'label',v.graph->'nodes'->s.ordinal->'data'->>'label','state',s.state,'token',s.token,'retry_at',s.retry_at,'branch',s.branch,'simulated',s.simulated,
'manual',(SELECT m.status FROM telegram_manual m WHERE m.workspace=s.workspace AND m.run=s.run AND m.node=s.node),'delivery',${deliverySql},'log',coalesce((SELECT jsonb_agg(jsonb_build_object('worker',a.worker,'number',a.token,'state',a.state,'started',a.started,'ended',a.ended) ORDER BY a.token) FROM step_attempts a WHERE a.workspace=s.workspace AND a.run=s.run AND a.node=s.node),'[]'::jsonb)) ORDER BY s.ordinal)
 FROM steps s WHERE s.workspace=r.workspace AND s.run=r.id) AS steps
 FROM runs r JOIN versions v ON v.workspace=r.workspace AND v.id=r.version
 LEFT JOIN dead_letters d ON d.workspace=r.workspace AND d.run=r.id WHERE r.workspace=$1 AND
 ($4::text IS NULL OR strpos(lower(v.name),lower($4))>0 OR strpos(r.id::text,lower($4))>0)
 AND ($5::text IS NULL OR v.workflow=$5)
 AND ($6::text IS NULL OR r.state=$6)
 AND ($7::timestamptz IS NULL OR r.created >= $7)
 AND ($8::timestamptz IS NULL OR r.created < $8)
 AND ($2='All' OR ($2='Active' AND r.state IN ('Created','Running')) OR ($2='Failed' AND r.state IN ('Failed','TimedOut')) OR ($2='Dead letters' AND d.run IS NOT NULL))
 ORDER BY r.created DESC,r.id DESC LIMIT 11 OFFSET $3`,
    [
      ws,
      filter,
      offset,
      options.query || null,
      options.workflow ?? null,
      options.status ?? null,
      options.from ?? null,
      options.until ?? null,
    ],
  );
  const schedules = await db.query(
    `SELECT s.workflow,s.approval IS NOT NULL AS automatic,w.draft->>'name' AS name,s.cron,s.zone,s.next_at FROM schedules s JOIN workflows w ON w.workspace=s.workspace AND w.id=s.workflow WHERE s.workspace=$1 AND enabled ORDER BY next_at`,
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
  if (action === 'register' && !newPassword.safeParse(password).success) return null;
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
export async function cloudScopes(telegram = false) {
  const rows = await pool().query<{ workspace: string }>(
    `
    SELECT pending.workspace FROM (
      SELECT workspace, created FROM runs WHERE state IN ('Created','Running')
      UNION ALL
      SELECT workspace, created FROM telegram_manual WHERE status='queued' AND $1::boolean
    ) pending JOIN workspaces w ON w.id=pending.workspace
    GROUP BY pending.workspace ORDER BY min(pending.created) LIMIT 8`,
    [telegram],
  );
  return rows.rows.map((row) => row.workspace);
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
  if (!newPassword.safeParse(password).success) return false;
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
      'SELECT id,name,publication,revision,published,jsonb_array_length(graph->\'nodes\') AS count,graph @> \'{"nodes":[{"data":{"step":"Webhook","trigger":true}}]}\'::jsonb AS webhook,(SELECT endpoint FROM webhooks h WHERE h.workspace=v.workspace AND h.version=v.id AND h.enabled) AS endpoint FROM versions v WHERE workspace=$1 AND workflow=$2 AND publication IS NOT NULL ORDER BY publication DESC LIMIT 11 OFFSET $3',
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

import { hkdfSync } from 'node:crypto';
function signingKey(endpoint: string) {
  return Buffer.from(hkdfSync('sha256', key(), endpoint, 'relay.webhook.v1', 32)).toString('hex');
}
export async function configureHook(
  ws: string,
  id: string,
  versionId: string,
  disableEndpoint?: string,
) {
  if (ws === 'local-preview') return null;
  return transaction(async (db) => {
    const v = (
      await db.query(
        "SELECT v.graph FROM versions v JOIN workflows w ON w.workspace=v.workspace AND w.id=v.workflow WHERE v.workspace=$1 AND v.workflow=$2 AND v.id=$3 AND v.publication IS NOT NULL AND coalesce(w.draft->>'trash','false')='false' FOR SHARE OF w",
        [ws, id, versionId],
      )
    ).rows[0];
    if (!v || !(v.graph as Graph).nodes.some((n) => n.data.trigger && n.data.step === 'Webhook'))
      return null;
    if (disableEndpoint) {
      const r = await db.query(
        'UPDATE webhooks SET enabled=false WHERE workspace=$1 AND version=$2 AND endpoint=$3 AND enabled',
        [ws, versionId, disableEndpoint],
      );
      return r.rowCount ? { disabled: true } : null;
    }
    const endpoint = randomUUID();
    const created = await db.query(
      'INSERT INTO webhooks(workspace,version,endpoint) VALUES($1,$2,$3) ON CONFLICT(workspace,version) DO UPDATE SET enabled=true,endpoint=excluded.endpoint WHERE NOT webhooks.enabled',
      [ws, versionId, endpoint],
    );
    return created.rowCount ? { endpoint, secret: signingKey(endpoint) } : null;
  });
}
export async function receiveHook(
  endpoint: string,
  timestamp: string,
  event: string,
  signature: string,
  body: Buffer,
) {
  if (body.length > 16000) return { status: 413 };
  if (
    !/^[a-f0-9-]{36}$/.test(endpoint) ||
    !/^\d{10}$/.test(timestamp) ||
    Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300 ||
    !/^[a-zA-Z0-9_.:-]{1,128}$/.test(event) ||
    !/^[0-9a-f]{64}$/.test(signature)
  )
    return { status: 401 };
  const expected = createHmac('sha256', signingKey(endpoint))
    .update(timestamp + '.' + event + '.')
    .update(body)
    .digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) return { status: 401 };
  let raw: string;
  try {
    raw = new TextDecoder('utf-8', { fatal: true }).decode(body);
    JSON.parse(raw);
  } catch {
    return { status: 400 };
  }
  return transaction(async (db) => {
    const row = (
      await db.query(
        "SELECT h.workspace,h.version,v.workflow,v.graph FROM webhooks h JOIN versions v ON h.workspace=v.workspace AND h.version=v.id JOIN workflows w ON w.workspace=v.workspace AND w.id=v.workflow WHERE h.endpoint=$1 AND h.enabled AND coalesce(w.draft->>'trash','false')='false' FOR SHARE OF w",
        [endpoint],
      )
    ).rows[0];
    if (!row) return { status: 404 };
    const { workspace: ws, version: v, workflow: id, graph } = row;
    const lock = await db.query(
      'SELECT endpoint FROM webhooks WHERE endpoint=$1 AND enabled FOR UPDATE',
      [endpoint],
    );
    if (!lock.rowCount) return { status: 404 };
    const fingerprint = createHmac('sha256', key())
      .update('relay.webhook.body.v1:')
      .update(body)
      .digest('hex');
    const previous = (
      await db.query(
        'SELECT run,fingerprint FROM webhook_events WHERE workspace=$1 AND version=$2 AND event=$3',
        [ws, v, event],
      )
    ).rows[0];
    if (previous)
      return previous.fingerprint === fingerprint
        ? { status: 200, run: previous.run as string, duplicate: true }
        : { status: 409 };
    const recent = await db.query(
      "SELECT 1 FROM webhook_events WHERE workspace=$1 AND version=$2 AND received>clock_timestamp()-interval '1 minute' OFFSET 59 LIMIT 1",
      [ws, v],
    );
    if (recent.rowCount) return { status: 429 };
    try {
      prepare(graph, raw);
    } catch {
      return { status: 400 };
    }
    const run = randomUUID();
    await enqueue(ws, id, run, graph, raw, 'normal', 60, db, v);
    await db.query(
      'INSERT INTO webhook_events(workspace,version,event,fingerprint,run) VALUES($1,$2,$3,$4,$5)',
      [ws, v, event, fingerprint, run],
    );
    return { status: 202, run, duplicate: false };
  });
}

export { credentialList, storeCredential, revokeCredential } from './vault.ts';

// Commit before attempting a send. An interrupted call leaves an uncertain record.
// Only synthetic transports in tests until live delivery is enabled.
export async function guardTelegram(job: Job, send: () => Promise<'confirmed' | 'rejected'>) {
  const params = [job.workspace, job.id, job.node, job.token];
  const claimed = await pool().query(
    `INSERT INTO telegram_dispatch(workspace,run,node,token)
SELECT s.workspace,s.run,s.node,s.token FROM steps s
JOIN runs r ON r.workspace=s.workspace AND r.id=s.run
JOIN versions v ON v.workspace=r.workspace AND v.id=r.version
JOIN credentials c ON c.workspace=s.workspace AND c.id::text=v.graph->'nodes'->s.ordinal->'data'->'telegram'->>'credentialId'
WHERE s.workspace=$1 AND s.run=$2 AND s.node=$3 AND s.token=$4
AND s.state='Running' AND r.state='Running' AND s.lease_until>clock_timestamp() AND r.deadline>clock_timestamp()
AND c.provider='telegram' AND NOT c.revoked AND v.graph->'nodes'->s.ordinal->'data'->>'step'='Telegram'
ON CONFLICT DO NOTHING`,
    params,
  );
  if (!claimed.rowCount) {
    const previous = await pool().query(
      'SELECT status FROM telegram_dispatch WHERE workspace=$1 AND run=$2 AND node=$3',
      params.slice(0, 3),
    );
    return (previous.rows[0]?.status ?? 'blocked') as
      'confirmed' | 'rejected' | 'uncertain' | 'blocked';
  }
  if (!(await authorized(job))) return 'uncertain';
  let outcome;
  try {
    outcome = await send();
  } catch {
    return 'uncertain';
  }
  const saved = await pool().query(
    `UPDATE telegram_dispatch d SET status=$5 FROM steps s,runs r
WHERE d.workspace=$1 AND d.run=$2 AND d.node=$3 AND d.token=$4 AND d.status='uncertain'
AND (s.workspace,s.run,s.node,s.token)=(d.workspace,d.run,d.node,d.token)
AND (r.workspace,r.id)=(s.workspace,s.run) AND r.state='Running' AND r.deadline>clock_timestamp()
AND s.state='Running' AND s.lease_until>clock_timestamp()`,
    [...params, outcome],
  );
  return saved.rowCount ? outcome : 'uncertain';
}

export function resolveTelegram(
  ws: string,
  run: string,
  node: string,
  decision: 'confirm' | 'retry',
) {
  return transaction(async (db) => {
    const params = [ws, run, node];
    const { rows } = await db.query(
      `SELECT w.owner,v.graph,r.checkpoint,r.finished >= clock_timestamp()-interval '5 minutes' AS fresh
FROM runs r JOIN versions v ON (v.workspace,v.id)=(r.workspace,r.version)
JOIN workspaces w ON w.id=r.workspace
JOIN telegram_dispatch d ON (d.workspace,d.run)=(r.workspace,r.id)
WHERE r.workspace=$1 AND r.id=$2 AND d.node=$3 AND d.status='uncertain' AND r.scenario='telegramLost' AND r.finished IS NOT NULL
AND NOT EXISTS(SELECT 1 FROM telegram_review t WHERE t.workspace=$1 AND t.run=$2 AND t.node=$3)
FOR UPDATE OF r,d`,
      params,
    );
    const row = rows[0];
    if (!row) return false;
    if (decision === 'retry') {
      if (!row.fresh || !row.checkpoint) return false;
      const graph: Graph = row.graph;
      const data = graph.nodes.find((n) => n.id === node)?.data;
      if (data?.step !== 'Telegram') return false;
      const ref = data.telegram?.credentialId;
      if (
        ref &&
        !(
          await db.query(
            "SELECT 1 FROM credentials WHERE workspace=$1 AND id=$2 AND provider='telegram' AND NOT revoked FOR SHARE",
            [ws, ref],
          )
        ).rowCount
      )
        return false;
      const state = open(ws + run, row.checkpoint);
      const index = state.results.findIndex((x) => x.id === node && x.state === 'Failed');
      if (index < 0) return false;
      const result = advance(
        graph,
        { ...state, results: state.results.slice(0, index) },
        node,
        false,
        undefined,
        !!ref,
      ).results.at(-1);
      if (!result?.simulated || result.state !== 'Succeeded') return false;
    }
    return (
      (
        await db.query(
          'INSERT INTO telegram_review(workspace,run,node,actor,decision) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
          [...params, row.owner, decision],
        )
      ).rowCount === 1
    );
  });
}

function message(ws: string, run: string, node: string, bytes: Buffer) {
  const result = open(ws + run, bytes).results.find((r) => r.id === node);
  const output = result?.output as { text?: unknown; delivered?: boolean } | undefined;
  return result?.simulated &&
    result.state === 'Succeeded' &&
    output?.delivered === false &&
    typeof output.text === 'string'
    ? output.text
    : null;
}
function targetScope(ws: string, run: string, node: string, credential: string, revision: number) {
  return JSON.stringify(['telegram', ws, run, node, credential, revision]);
}
export async function queueTelegram(
  ws: string,
  body: ManualTelegram | import('@workflow/contracts').AutoTelegram,
) {
  const { requestId: run, node, credential, revision, chat, text } = body;
  return transaction(async (db) => {
    const params = [ws, run, node, credential, revision];
    const row = (
      await db.query(
        `SELECT r.checkpoint,w.owner,v.graph,v.workflow FROM runs r JOIN workspaces w ON w.id=r.workspace
JOIN versions v ON (v.workspace,v.id)=(r.workspace,r.version)
JOIN steps s ON (s.workspace,s.run)=(r.workspace,r.id)
JOIN credentials c ON c.workspace=r.workspace AND c.id=$4
WHERE r.workspace=$1 AND r.id=$2 AND s.node=$3 AND c.revision=$5 AND c.provider='telegram' AND NOT c.revoked
AND v.graph->'nodes'->s.ordinal->'data'->>'step'='Telegram'
AND v.graph->'nodes'->s.ordinal->'data'->'telegram'->>'credentialId'=c.id::text
AND r.state='Succeeded' AND r.origin='Manual' AND r.scenario='normal'
AND r.finished>clock_timestamp()-interval '5 minutes' AND r.checkpoint IS NOT NULL
FOR SHARE OF c,r`,
        params,
      )
    ).rows[0];
    if (!row || message(ws, run, node, row.checkpoint) !== text) return false;
    if (body.action === 'scheduleTelegram') {
      return configureRecurring(db, ws, row, body);
    }
    const target = seal(targetScope(ws, run, node, credential, revision), chat);
    return (
      (
        await db.query(
          'INSERT INTO telegram_manual(workspace,run,node,credential,revision,actor,target) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING',
          [...params, row.owner, target],
        )
      ).rowCount === 1
    );
  });
}
// Commit the claim and erase the encrypted destination before external I/O.
export async function dispatchTelegram(
  send: (
    key: Buffer,
    chat: string,
    text: string,
  ) => Promise<Exclude<TelegramStatus, 'queued' | 'expired'>>,
  scope?: string,
) {
  const row = await transaction(async (db) => {
    const item = (
      await db.query(
        `SELECT m.*,r.checkpoint,m.created>clock_timestamp()-interval '30 seconds' AND r.finished>clock_timestamp()-interval '5 minutes' AS fresh
FROM telegram_manual m JOIN runs r ON (r.workspace,r.id)=(m.workspace,m.run)
WHERE m.status='queued' AND ($1::text IS NULL OR m.workspace=$1) ORDER BY m.created LIMIT 1 FOR UPDATE OF m SKIP LOCKED`,
        [scope ?? null],
      )
    ).rows[0];
    if (!item) return;
    if (item.approval) {
      const active = await db.query(
        `SELECT 1 FROM schedules s JOIN workflows w ON w.id=s.workflow AND w.workspace=s.workspace
WHERE s.workspace=$1 AND s.approval=$2 AND s.enabled AND NOT COALESCE((w.draft->>'trash')::boolean,false) FOR SHARE OF s,w`,
        [item.workspace, item.approval],
      );
      if (!active.rowCount) item.fresh = false;
    }
    await db.query(
      'UPDATE telegram_manual SET target=NULL,status=$4 WHERE workspace=$1 AND run=$2 AND node=$3',
      [
        item.workspace,
        item.run,
        item.node,
        item.fresh && item.checkpoint ? 'uncertain' : 'expired',
      ],
    );
    return item.fresh && item.checkpoint ? item : undefined;
  });
  if (!row) return;
  const { workspace: ws, run, node, credential, revision } = row;
  let status: TelegramStatus = 'rejected';
  let started = false;
  try {
    const chat = open<string>(targetScope(ws, run, node, credential, revision), row.target);
    const text = message(ws, run, node, row.checkpoint);
    if (text)
      status = await withCredential(
        pool(),
        ws,
        credential,
        'telegram',
        (key) => {
          started = true;
          return send(key, chat, text);
        },
        revision,
      );
  } catch {
    if (started) status = 'uncertain';
  }
  await pool().query(
    "UPDATE telegram_manual SET status=$4 WHERE workspace=$1 AND run=$2 AND node=$3 AND status='uncertain'",
    [ws, run, node, status],
  );
  return status;
}

export function lookupTelegram(
  ws: string,
  id: string,
  revision: number,
  lookup: (key: Buffer) => Promise<{ chat: string } | { error: string }>,
) {
  return withCredential(pool(), ws, id, 'telegram', lookup, revision);
}

function readPolicy(
  ws: string,
  row: { workflow: string; approval: string; telegram: Buffer; instant?: Date; next_at: Date },
) {
  const policy = JSON.parse(
    open<string>(JSON.stringify([ws, row.workflow, row.approval]), row.telegram),
  ) as {
    node: string;
    credential: string;
    revision: number;
    chat: string;
    text: string;
    actor: string;
    calendarZone?: string;
  };
  if (policy.calendarZone)
    policy.text = telegramAt(policy.text, row.instant ?? row.next_at, policy.calendarZone);
  return policy;
}

export async function telegramDestination(
  ws: string,
  workflow: string,
  node: string,
  credential: string,
  update?: { revision: number; chat: string | null },
) {
  return transaction(async (db) => {
    const args = [ws, workflow, node, credential];
    const row = (
      await db.query(
        `SELECT c.label,c.revision,d.target,s.next_at,s.zone,s.approval IS NOT NULL AS automatic
FROM workflows w JOIN credentials c ON c.workspace=w.workspace AND c.id=$4
LEFT JOIN telegram_destination d ON d.workspace=w.workspace AND d.workflow=w.id AND d.node=$3 AND d.credential=c.id AND d.revision=c.revision
LEFT JOIN schedules s ON s.workspace=w.workspace AND s.workflow=w.id AND s.enabled
WHERE w.workspace=$1 AND w.id=$2 AND NOT c.revoked AND c.provider='telegram'
AND EXISTS(SELECT 1 FROM jsonb_array_elements(w.draft->'graph'->'nodes') n WHERE n->>'id'=$3 AND n->'data'->>'step'='Telegram' AND n->'data'->'telegram'->>'credentialId'=c.id::text)
FOR SHARE OF c,w`,
        args,
      )
    ).rows[0];
    if (!row || (update && update.revision !== row.revision)) return null;
    const scope = JSON.stringify(['destination', ...args, row.revision]);
    if (update) {
      if (update.chat === null)
        await db.query(
          'DELETE FROM telegram_destination WHERE workspace=$1 AND workflow=$2 AND node=$3',
          args.slice(0, 3),
        );
      else
        await db.query(
          `INSERT INTO telegram_destination(workspace,workflow,node,credential,revision,target) VALUES($1,$2,$3,$4,$5,$6)
ON CONFLICT(workspace,workflow,node) DO UPDATE SET credential=excluded.credential,revision=excluded.revision,target=excluded.target`,
          [...args, row.revision, seal(scope, update.chat)],
        );
    }
    return {
      label: row.label,
      revision: row.revision,
      chat: update ? update.chat : row.target ? open<string>(scope, row.target) : null,
      next: row.next_at,
      zone: row.zone,
      automatic: row.automatic,
    };
  });
}

type SendIntent = {
  node: string;
  credential: string;
  revision: number;
  chat: string;
  text: string;
  actor: string;
};
type TelegramSnapshot = { workflow: string; owner: string; graph: Graph };
function validateTelegram(row: TelegramSnapshot, node: string, text: string) {
  const graph: Graph = row.graph;
  if (
    graph.nodes.some((n) => !['Manual', 'Schedule', 'Map', 'Telegram'].includes(n.data.step)) ||
    graph.nodes.filter((n) => n.data.step === 'Telegram').length !== 1
  )
    throw Error('Unsupported workflow');
  let state = prepare(graph, JSON.stringify({ message: text, approved: true }));
  for (let i = 0; i < graph.nodes.length; i++) {
    const step = ready(graph, state.results)[0];
    if (!step) throw Error('Invalid graph');
    state = advance(graph, state, step.node.id, false, undefined, true);
  }
  if (
    !state.results.some(
      (r) =>
        r.id === node && r.state === 'Succeeded' && (r.output as { text?: string })?.text === text,
    )
  )
    throw Error('Message mismatch');
}
async function configureRecurring(
  db: PoolClient,
  ws: string,
  row: TelegramSnapshot,
  body: import('@workflow/contracts').AutoTelegram & { calendar?: true | undefined },
) {
  const { node, credential, revision, chat, text } = body;
  if (body.calendar && telegramTemplate(text).error) throw Error('Invalid calendar template');
  validateTelegram(row, node, text);
  const graph = row.graph;
  const approval = randomUUID();
  const encrypted = seal(
    JSON.stringify([ws, row.workflow, approval]),
    JSON.stringify({
      node,
      credential,
      revision,
      chat,
      text,
      actor: row.owner,
      calendarZone: body.calendar ? body.zone : undefined,
    }),
  );
  const next = nextInstant(body.cron, body.zone, new Date());
  const saved = await db.query(
    `INSERT INTO schedules(workspace,workflow,graph,cron,zone,next_at,enabled,approval,telegram)
SELECT workspace,id,$3,$4,$5,$6,true,$7,$8 FROM workflows WHERE workspace=$1 AND id=$2 AND draft->'graph'=$3::jsonb AND NOT COALESCE((draft->>'trash')::boolean,false)
ON CONFLICT(workspace,workflow) DO UPDATE SET graph=excluded.graph,cron=excluded.cron,zone=excluded.zone,next_at=excluded.next_at,enabled=true,approval=excluded.approval,telegram=excluded.telegram WHERE NOT schedules.enabled`,
    [ws, row.workflow, graph, body.cron, body.zone, next, approval, encrypted],
  );
  return saved.rowCount === 1;
}
export function runTelegram(ws: string, body: import('@workflow/contracts').DirectTelegram) {
  const { id, requestId, node, credential, revision, text, chat } = body;
  return transaction(async (db) => {
    const row = (
      await db.query<TelegramSnapshot & { target: Buffer }>(
        `SELECT w.id workflow,w.draft->'graph' graph,a.owner,d.target FROM workflows w JOIN workspaces a ON a.id=w.workspace
JOIN telegram_destination d ON d.workspace=w.workspace AND d.workflow=w.id
JOIN credentials c ON c.workspace=d.workspace AND c.id=d.credential AND c.revision=d.revision
WHERE w.workspace=$1 AND w.id=$2 AND w.revision=$3 AND d.node=$4 AND d.credential=$5 AND d.revision=$6 AND c.provider='telegram' AND NOT c.revoked AND NOT COALESCE((w.draft->>'trash')::boolean,false)
FOR SHARE OF w,d,c`,
        [ws, id, body.workflowRevision, node, credential, revision],
      )
    ).rows[0];
    if (
      !row ||
      row.graph.nodes.find((n) => n.id === node)?.data.telegram?.credentialId !== credential ||
      open<string>(
        JSON.stringify(['destination', ws, id, node, credential, revision]),
        row.target,
      ) !== chat
    )
      return false;
    if (body.schedule)
      return configureRecurring(db, ws, row, {
        ...body,
        ...body.schedule,
        action: 'scheduleTelegram',
      });
    validateTelegram(row, node, text);
    await enqueue(
      ws,
      id,
      requestId,
      row.graph,
      JSON.stringify({ message: text, approved: true }),
      'normal',
      60,
      db,
      undefined,
      { node, credential, revision, text, chat, actor: row.owner },
    );
    return true;
  });
}
