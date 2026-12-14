# Execution requirements

Sections 6–7 of [the blueprint](MASTER_BLUEPRINT.md) govern implementation. Local graph tests cover the subset below. Durable execution remains pending.

Validate one trigger, unique IDs, typed ports, reachability and acyclicity. Resolve every incoming edge before evaluating a join. Skip nodes with only inactive inputs. Block failed active dependencies. Otherwise require all active predecessors to succeed. Propagate inactive paths through skipped nodes.

PostgreSQL owns authorization, attempts and retries. Commit readiness and outbox records together. Fence results using current leases. Deduplicate deliveries by run, node and iteration path. Route ambiguous unsafe effects to UNCERTAIN for audited resolution. Define cancellation and uncertainty precedence before P2.

## Browser test mode

The version 1 schema limits preview graphs to 50 steps and 200 edges. The pure engine accepts sample JSON (16,000 characters, 32 levels) and caps cumulative serialized input at 500,000 characters. These are local preview limits. Manual passes input through. Map extracts a dotted own-property path (default message). Condition reads a boolean (default approved), preserves the input and activates one port. Missing fields fail the step. Joins take a single active value directly or an array of active values in edge order.

External triggers and actions simulate pass-through only. Results describe the current canvas and stay in memory. Sample input and traces are excluded from saved drafts. Use synthetic data.
