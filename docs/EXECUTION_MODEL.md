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

Elapsed time starts at run creation and includes queue and retry waits. PostgreSQL supplies the end timestamp for completed runs and the current time for live runs. Historical terminal runs without an end timestamp show unavailable. Each attempt separately reports its start and end. Inactive branches skip work and failed active dependencies block it.

Signed deliveries lock their active published endpoint and check event identity within that version. The run, steps, checkpoint, outbox and event record commit together. Retries with unchanged bytes reuse the run even across endpoint rotation. Existing runs continue after disablement.

## HTTP outcomes

Workers check lease, fence, run state and deadlines during [HTTP execution](HTTP.md). The pure engine consumes the status and JSON body or a failure that blocks active dependants. Legacy unconfigured actions remain simulated. Only replay-safe external reads may be approved.

## Versioned execution

Relay resolves each step using its name and handlerVersion. Version 1 supports input passthrough, condition branching, field mapping and bounded HTTP results. Unconfigured legacy HTTP, Gmail and Stripe demo triggers remain simulated. Portable templates require Manual, Schedule or Webhook as their trigger. Unknown versions fail validation before new runs.

## Map references

Only successful upstream results are readable by ID. Renaming a source preserves references. Null, false and zero retain their JSON types. An unavailable or skipped source or missing property fails the entire active Map. Existing inactive and blocked step rules take precedence. Current input retains the active parent order at joins.

## Live Map preview

The browser validates the graph and evaluates only the selected Map and its ancestors using the pure engine. Sample input starts from the test dialog JSON. Panel edits reset on deselection. The order fixture uses the shared sample response builder. Public HTTP and failure fixtures stop the preview when active. A full run remains necessary to verify worker and network behavior.

## Condition preview

Select Order over 50 in Templates > Order routing. A sample total of 75 selects Priority and 50 selects Standard. All immediate edges on the matching port are highlighted. Invalid and skipped samples clear the selection. Downstream steps do not execute.

## Completed test results on the canvas

Run a saved draft and choose View on canvas. Successful and failed runs with a full set of step results populate badges by step ID. A skipped step belongs to an inactive branch. A blocked step has a failed prerequisite. Select a step to see its last test note. The local condition preview remains independent. Partial, timed out and cancelled tests do not populate badges.

## Failure navigation

Go to failed step selects the first Failed result in completion order by node ID. The test dialog, canvas and blocked step panel share this action. Previous and Next cycle through all failures in reported order. The Blocked by list traces active edges backwards through blocked prerequisites and links to each distinct failed ancestor once. Guidance is advisory. Retesting creates a separate run.

## Schedule preview and draft isolation

The server calculates three successive occurrences using the scheduler's nextInstant function. Weekly selection uses local weekdays, Sunday zero. Monthly dates skip months without the chosen day. The browser shows local offsets in the selected zone. Relay skips missed minutes and requires a running worker, PostgreSQL and Valkey. Scheduling uses a saved snapshot with sample input including message, approved and scheduledAt. Autosave never changes that snapshot or a published version. The credential manager has no execution-time bindings yet.

## Telegram v1

The simulation produces a local result with delivered=false. Credential availability is checked at step execution for saved references independent of draft validation. Invalid input or an unavailable credential fails the step and blocks active dependants. A successful simulation provides no evidence of delivery. No Telegram transport or automatic replay of real messages is enabled.

## 17 December 2026 | Telegram credential scope and send guard

The test-only guardTelegram adapter reserves one row per workspace, run and node before calling a fake sender. Lost replies leave uncertain rows that suppress repeat calls. Confirmation requires a current lease and token. Simulation v1 remains separate. Run-level review and audited resolution are pending.

## 17 December 2026 | Telegram delivery review

The telegramLost drill records an uncertain dispatch and fails the simulated step atomically. Normal dependency blocking applies. Once the run finishes, the owner can confirm simulated delivery or repeat only the pure Telegram simulation from the encrypted checkpoint within five minutes. The original outcome and downstream steps remain unchanged. A unique review row permits one committed decision per step. Dead-letter acknowledgement is separate.

## 17 December 2026 | One-time Telegram delivery

Workflow Telegram v1 stays simulated. A separate approval within five minutes creates a unique PostgreSQL row per workspace, run and node. Workers claim with SKIP LOCKED, expire approvals after 30 seconds or checkpoint expiry, erase the encrypted target and commit uncertain before transport. A matching Telegram receipt sets sent. No automatic retries. Verify uncertain cases in the chat. A new run is a separate send opportunity.

## 17 December 2026 | Private chat lookup

Discovery performs a bounded Telegram getUpdates request without an offset. It does not acknowledge updates, modify webhooks, authorize delivery or alter run state. Use manual entry when another bot consumer is active.

## 17 December 2026 | Automatic Telegram schedules

The scheduler freezes the approved text as the message input and sets approved to true. It skips missed minutes and tags occurrences with a fresh approval ID. A successful matching result queues a unique Telegram send in the same transaction. The worker checks that the generation is still enabled before claiming. Existing tests, webhooks and ordinary schedules stay simulated. The successful simulation and the external receipt have separate statuses. An uncertain send is never automatically retried for that occurrence. Future occurrences remain independent.

## 17 December 2026 | Telegram editor actions

For simple manual or schedule workflows with mapping and a single Telegram step, Run & send persists the send intent in the encrypted checkpoint and binds it to the request fingerprint. The worker queues a unique delivery in the successful completion transaction. Progress distinguishes provider receipt from workflow success. The Schedule action validates the saved graph without a preliminary test.

## 18 December 2026 | Telegram message fields

Calendar schedules render the encrypted template at the scheduled UTC instant using the approved time zone at both enrollment of the occurrence and completion. The original literal policy remains the default. Manual sends resolve calendar values locally on click.

## Cloud scheduler wake-up

A verified callback scans up to 20 enabled schedules due by both database time and the signed issue time. Each transaction rechecks the workflow, due time and locks before advancing. Concurrent local ticks and redelivery share the existing unique occurrence and transactional outbox. Replays may drain other eligible rows but cannot repeat an occurrence. A database failure returns 503 and committed occurrences remain committed. HTTP 204 acknowledges the scan only. Workers still have to process queued runs. Missed minutes remain skipped, including delays caused by cold starts or batch overflow.

## Callback worker

With RELAY_CLOUD_WORKER enabled the callback also picks up active runs in up to eight registered workspaces. It attempts at most 24 queue reads in rounds, stopping new rounds after 15 seconds. In-flight operations may take longer. Redis REST lists hold only run ID, node ID and token. Lists expire after 120 seconds without a push. Delivery uses the same claim, integration and conditional completion as BullMQ. Redis loss or a crash before claim leaves work recoverable through the PostgreSQL outbox on a later wake. Manual and scheduled batches rotate through workspaces and wait for short retries using the earliest database retry or run deadline. A batch checks at most 24 times and stops starting checks after 15 seconds. Remaining work, longer delays and expired leases still require another wake. No continuous worker runs on Render. A successful callback does not guarantee the entire queue drained.

## Staging rehearsal

Use render.yaml for the scheduler service only. Verify the deployed HTTPS origin and /healthz. Provision a restricted Neon login and use cloud-only fixtures. Preview with `pnpm cloud:wakes https://relay.example.org 03:30`. This example is daily at 09:00 India time. Replace the origin with your service and select UTC times matching enabled schedules. The planner deduplicates daily times and caps them at ten. It does not automatically sync the editor, account for daylight savings or remove old schedules.

After deployment and approval only, set RELAY_PUBLIC_ORIGIN locally and use `node --env-file=.env apps/api/wakes.ts https://relay.example.org 03:30 --apply` with the real origin. Review existing account usage before applying. Check for one occurrence and a completed fixture run. To stop, pause the corresponding QStash schedule and disable the Relay schedule. Verify cold start latency before enabling anything time-sensitive.

Private staging wakes a bounded scoped worker after a successful manual or version-test enqueue. A failed wake leaves the durable run for reconciliation. The frontend must not resubmit a run to recover a lost wake.

## Vercel Services

The Vercel NestJS entrypoint and Render fallback reuse the same raw signed callback and bounded worker. Manual runs await the bounded worker attempt before the function can freeze. A successful enqueue does not guarantee completion. Monitor the run ID on timeout instead of blindly resubmitting. Target QStash at the final HTTPS production domain only after verifying it. Pause any old schedule before changing its target. Keep one active scheduler destination. Provision daily wake times separately with the existing planner. No schedule is automatically created on deploy.
