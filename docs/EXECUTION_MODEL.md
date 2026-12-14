# Execution requirements

Sections 6–7 of [the blueprint](MASTER_BLUEPRINT.md) govern implementation. These rules await engine tests.

Validate one trigger, unique IDs, typed ports, reachability and acyclicity. Resolve every incoming edge before evaluating a join. Skip nodes with only inactive inputs. Block failed active dependencies. Otherwise require all active predecessors to succeed. Propagate inactive paths through skipped nodes.

PostgreSQL owns authorization, attempts and retries. Commit readiness and outbox records together. Fence results using current leases. Deduplicate deliveries by run, node and iteration path. Route ambiguous unsafe effects to UNCERTAIN for audited resolution. Define cancellation and uncertainty precedence before P2.
