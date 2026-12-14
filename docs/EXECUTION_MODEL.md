# Execution requirements

Sections 6–7 of [the blueprint](MASTER_BLUEPRINT.md) govern implementation. Local graph tests cover the subset below. Durable execution remains pending.

Validate one trigger, unique IDs, typed ports, reachability and acyclicity. Resolve every incoming edge before evaluating a join. Skip nodes with only inactive inputs. Block failed active dependencies. Otherwise require all active predecessors to succeed. Propagate inactive paths through skipped nodes.

PostgreSQL owns authorization, attempts and retries. Commit readiness and outbox records together. Fence results using current leases. Deduplicate deliveries by run, node and iteration path. Route ambiguous unsafe effects to UNCERTAIN for audited resolution. Define cancellation and uncertainty precedence before P2.

## Browser test mode

The version 1 schema limits preview graphs to 50 steps and 200 edges. The pure engine accepts sample JSON (16,000 characters, 32 levels) and caps cumulative serialized input at 500,000 characters. These are local preview limits. Manual passes input through. Map extracts a dotted own-property path (default message). Condition reads a boolean (default approved), preserves the input and activates one port. Missing fields fail the step. Joins take a single active value directly or an array of active values in edge order.

External triggers and actions simulate pass-through only. Use synthetic data.

## PostgreSQL recovery

The API validates input and atomically inserts a snapshot, run, steps, edge states, encrypted checkpoint and ready event. Repeated identical submissions with the same request ID return the existing ID. Each local dispatcher polls the PostgreSQL outbox and submits ready deliveries through BullMQ to Valkey. The consumer locks the targeted run with SKIP LOCKED and checks the expected step token and eligibility before claiming it. Independent runs can progress concurrently. Each run currently processes one step at a time.

A claim starts an attempt with a ten-second database lease and increasing token. Completion checks the lease and token while holding the run lock. It commits step results, branch decisions, skipped or blocked paths, successor events and the checkpoint together. Reclaiming expired work records the former attempt as Expired. After three interrupted execution attempts the next claim records a failure without invoking the handler. The test.completed outbox event has no external consumer yet.

These short leases cover bounded pure computation and simulated services. Real side effects will require heartbeats, retry classification and ambiguous outcome handling. See [recovery exercise](RECOVERY.md) and [queue walkthrough](QUEUE.md).

BullMQ jobs use a stable hash of workspace, run, node and expected token. Dispatchers recheck missing deliveries every two seconds and use the same identity until a claim increments the token. Successful queue publication and the database timestamp are separate writes. Duplicates are expected. Only the database may authorize a new attempt. A worker reports a heartbeat every four seconds while connected. History shows heartbeats from the past twelve seconds on refresh.

## Local execution controls

A workspace can have two Running runs. Additional work waits. Cancellation or deadline expiry ends outstanding simulated work and rejects late commits. A slow worker may still finish its local delay. Transient test errors wait about one and two seconds with jitter before the next attempt. Exhausting three attempts creates a dead letter. Marking it reviewed never repeats an action.

Schedules use a saved graph snapshot, a five-field cron expression and a time zone. Competing workers lock due schedules and record unique occurrences. Occurrences at least one minute late are skipped. The next future instant is calculated without replaying the backlog. External actions remain simulated.

## Published versions

The server locks the active workflow row, checks the saved revision and validates the stored graph. Each revision gets at most one publication number per workflow. Test snapshots have no publication number. A published test references the original version directly and includes its ID in the request fingerprint. Restoring is an editor operation. Neither earlier versions nor existing runs change.

## Condition comparisons

Existing conditions use boolean inputs. Text equals compares exact strings. Greater and less compare a numeric field with a configured finite threshold. Equality takes the false branch for both numeric comparisons. Type mismatches fail the step. Unsafe field paths fail validation before execution. The Order routing template demonstrates both outputs.

The dashboard counts each workspace run once, independent of attempts and step count. Created and Running are active. Failed and TimedOut count as failures. Cancelled is separate. See [Dashboard](API.md#dashboard).
