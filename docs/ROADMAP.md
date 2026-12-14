# Delivery gates

P0 baseline approved. P1 local test engine available. P2 recovery verified for simulated runs. P3 local queue delivery supports multiple workers. P3 local controls include cancellation, deadlines, retries, schedules and a two-run concurrency cap. P4 local accounts and private workspaces are available. NestJS handles preview requests and local operator recovery. Profile settings, owner and read-only member permissions and OpenAPI request schemas are available. The editor now supports local publication, version testing and restoration. Local JSON templates support sanitized export and validated import. Builder history, focused validation and numeric and text comparisons are available. Dashboard summaries, workflow indicators and phone navigation are available. Next improve execution history search and per-workflow filtering. Google login, audit events, session management and credential storage are deferred.

## P0 — Planning

Verify environment, licenses and dependencies, approve scope, execution semantics, data model and initial niche.

Exit when baseline and ADRs approved.

## P1 — Pure engine

Contracts, DAG validation, node registry, branch/join logic and unit tests.

Exit when deterministic fixture workflows pass without infrastructure.

## P2 — Durable execution

Database migrations, immutable versions, step state and transactional outbox.

Exit when restart and transaction failure tests pass.

## P3 — Distributed execution

Queue, workers, leases, retries, scheduler, quotas and cancellation.

Exit when duplicate and crash recovery tests pass.

## P4 — API and identity

Auth, tenant isolation, credentials and documented endpoints.

Exit when authorization and secret handling tests pass.

## P5 — Visual builder

Editor, drafts, publishing, dashboard and execution history.

Exit when end-to-end workflow succeeds.

## P6 — Nodes and integrations

Manual, webhook, schedule, HTTP, mapping and IF, selected provider integrations after core.

Exit when node contracts and SSRF tests pass.

## P7 — Production readiness

Compose, CI/CD, telemetry, load and failure tests, backups and deployment plan.

Exit when security and operational checklist approved.

## P8 — Launch and growth

Public templates, SEO, onboarding and feedback.

Exit when hosting approval and real-user validation.

Internal milestones progress from engine proof through usable application and private beta to public launch. See [section 13](MASTER_BLUEPRINT.md) for scope.
