# Architecture decisions

Bhavesh Patil approved the [v0.2 baseline](../MASTER_BLUEPRINT.md) and all 20 decisions on 14 December 2026. This supersedes the provisional wording in the preserved copy. Approval does not imply implementation.

| Decision | Approved choice                                         | Blueprint section |
| -------- | ------------------------------------------------------- | ----------------- |
| ADR-001  | engine-first, pure TypeScript                           | 9                 |
| ADR-002  | PostgreSQL durable truth and transactional outbox       | 7                 |
| ADR-003  | at-least-once delivery and uncertain external outcomes  | 7                 |
| ADR-004  | DAG and active-edge join semantics                      | 6                 |
| ADR-005  | pnpm monorepo and shared Zod contracts                  | 9                 |
| ADR-006  | restricted mapping, JSONata deferred                    | 6                 |
| ADR-007  | local-first zero budget, Valkey compatibility pending   | 11                |
| ADR-008  | security inside node handlers from first implementation | 8                 |
| ADR-009  | Modular monolith with independent workers               | 9                 |
| ADR-010  | PostgreSQL owns business retry policy                   | 7                 |
| ADR-011  | Explicit BLOCKED state and transition matrix            | 6                 |
| ADR-012  | Parameterized raw SQL where Prisma is insufficient      | 9                 |
| ADR-013  | Server-managed authentication sessions                  | 8                 |
| ADR-014  | Optimistic draft revision control                       | 5A                |
| ADR-015  | Versioned node-handler compatibility                    | 5                 |
| ADR-016  | Side-effect-aware execution recovery                    | 7                 |
| ADR-017  | Progressive observability and CI/CD                     | 12                |
| ADR-018  | Workspace fairness and bounded concurrency              | 7                 |
| ADR-019  | Incremental internal MVP milestones                     | 13                |
| ADR-020  | Explicit execution usage and retention controls         | 5A                |

## ADR-005 and ADR-007 verification

The npm registry lists TypeScript 5.9.3 under Apache-2.0 and the other direct development dependencies under MIT. The root manifest pins versions compatible with Node 24.13.0. ESLint 10 replaced the deprecated 9 release during setup. pnpm added a release-age exception scoped to Prettier 3.10.3. The esbuild installation script stays disabled.

Check Docker Desktop commercial eligibility before business use. Review framework, UI and provider requirements before adding those dependencies.

## ADR-002 and ADR-012 local preview

PostgreSQL 17.12 runs in a pinned official Alpine image. Prisma 7.10.1 (Apache-2.0) manages migrations. The database package uses parameterized pg 8.23.1 (MIT) for atomic revisions and multi-table writes. An effect 3.22.1 override addresses the initial audit advisory. This local preview uses a server-side Next.js route until the dedicated API phase.

## ADR-007 and ADR-010 queue verification

Tested Valkey 8.1.13 ([upstream license](https://github.com/valkey-io/valkey/blob/8.1/COPYING)), BullMQ 6.7.14 and ioredis 6.1.1 (both MIT). Disabled the optional msgpackr-extract build script. The isolated queue test covers missing messages and duplicate deliveries. The local two-process test covers a Valkey restart. PostgreSQL remains authoritative.

## ADR-010, ADR-013 and ADR-018 local verification

PostgreSQL controls retry timing, cancellation and workspace capacity. The preview uses cron-parser 5.10.7 (MIT). Sessions resolve one workspace per owner. The Next.js preview routes exercise these rules while NestJS integration remains pending. See [local checks](../STATUS.md).

## ADR-009 and ADR-013 local API

NestJS core, common and platform-express 12.6.3 (MIT, Node 20 or newer), RxJS 7.8.2 and reflect-metadata 0.2.2 (Apache-2.0) were checked against registry metadata and pinned. Node 24.13.0 runs the separate API. The web package no longer depends on the database package. Local recovery uses the operator terminal until email delivery is configured.

## ADR-013 membership verification

Owner authority remains tied to the session and workspaces.owner. Local membership grants summary visibility only. Tests cover rejected owner commands, hidden drafts and removal. Account IDs allow local grants without assuming email verification. See [permissions](../SECURITY.md).

## ADR-004 and ADR-015 local publication

Graph schema v1 snapshots retain their step types and graph data. A published test reuses that exact snapshot. Handler version pinning is still required before real integrations. Portable templates intentionally retain only structure.

## ADR-017 execution inspection

Run and attempt timings come from persisted timestamps. Workspace-scoped filtering precedes pagination. Existing history remains available without a schema migration.

## ADR-002, ADR-003 and ADR-008 signed local delivery

The sender authenticates exact bytes. PostgreSQL serializes acceptance per published endpoint. Version-scoped event IDs deduplicate run creation. External side effects retain the at-least-once limitations. See [webhooks](../WEBHOOKS.md).

## ADR-008 implementation, 15 December 2026

The worker enforces [HTTP restrictions](../HTTP.md) in packages/nodes. Controlled local POST enables data flow tests while external writes await credential handling and uncertain outcome resolution.

## ADR-015 implementation, 16 December 2026

Graph version and handlerVersion evolve separately. The shared registry in packages/contracts describes all 13 built-ins. Missing handlerVersion always means v1. Keep old implementations available when introducing a new version and migrate through a new publication. Workers resolve trusted code in packages/nodes. Pure decisions stay in packages/engine.

## ADR-006 implementation, 16 December 2026

Map stores structured references to stable ancestor IDs and dotted paths. Single value preserves the previous scalar behavior. Named fields create a flat JSON object with up to 12 entries. The editor suggests up to 100 paths per test output. These are local implementation limits.

## ADR-001 and ADR-006 implementation, 16 December 2026

Live Map preview shares engine transitions and the order fixture response shape. Sample edits remain local to the selected Map. A preview cannot authorize an execution or publish work.

## ADR-004 implementation, 16 December 2026

The editor reads the branch returned by the engine and labels every connection on that output. The preview stops at the selected condition.

## ADR-011 implementation, 16 December 2026

Use completed worker results to distinguish skipped and blocked steps. Editor changes invalidate the overlay and late results from earlier edits are ignored. Selection alone leaves the overlay intact.

## ADR-011 implementation, 16 December 2026

Failure navigation resolves the first failed node by ID and reuses execution history guidance. It preserves the draft and test input.

## ADR-004 and ADR-011 implementation, 16 December 2026

Trace blocked steps back through active dependencies. Deduplicate causes by step ID at joins and retain failure completion order. Global navigation cycles through all failures independently of the selected branch.

## ADR-008, ADR-013 and ADR-014 implementation, 16 December 2026

Reuse the scheduler parser for read-only previews. Use a separate local encryption key for owner-scoped credential storage and revision checks for replacement and revocation. Keep private material outside workflow definitions. Optional autosave reuses draft revision checks and serializes writes in each editor.

## ADR-015 and ADR-016 implementation, 17 December 2026

Telegram v1 is simulation only. Preserve this behavior for saved workflows. Introduce live delivery as an explicit version with separate authorization and recovery rules.

## 17 December 2026 | Telegram credential scope and send guard

ADR-016 implementation uses a committed uncertain reservation before a potential send. Any existing reservation suppresses another attempt for the same step. This trades automatic recovery for duplicate prevention within one run. Separate runs are independent.

## 17 December 2026 | Telegram delivery review

ADR-016 local drill preserves the immutable failed run and records a separate resolution. The pure retry has no external effects. Live delivery still requires a separate durable dispatch protocol and run-level review state.

## 17 December 2026 | One-time Telegram delivery

ADR-015 and ADR-016 keep v1 simulations stable. One-time Telegram delivery has a separate approval and dispatch ledger. A worker crash after claim leaves an uncertain outcome. Delivery review drills apply only to simulations.

## 17 December 2026 | Private chat lookup

ADR-008 implementation uses the existing pinned Telegram transport and scoped secret access for on-demand chat lookup. Send approval stays separate.

## 17 December 2026 | Automatic Telegram schedules

ADR-016 scope for automatic Telegram sends uses a separate encrypted approval per schedule generation. Workflow edits do not expand permission. Stopping destroys the stored policy. An already claimed request may finish.

## 17 December 2026 | Telegram editor actions

ADR-016 implementation keeps a saved chat preference separate from each authorization. Direct sends require the current credential and workflow revision. A saved chat grants no background delivery permission.

## 18 December 2026 | Telegram message fields

ADR-006 implementation uses bounded named fields and calendar placeholders with explicit instant and zone. Only calendar-enabled approvals expand scheduled placeholders.

## 18 December 2026 | Cloud callback

ADR-002, ADR-003 and ADR-010 apply to QStash. Use signed requests as scheduler wake-ups only. PostgreSQL authorizes each occurrence and owns business retries. Isolate public ingress from the local development API.

## 18 December 2026 | P7 free hosting experiment

ADR-002, ADR-003, ADR-007 and ADR-010. Keep BullMQ and Valkey locally. The opt-in cloud transport uses short-lived Redis REST lists during signed callbacks to avoid idle polling. PostgreSQL remains authoritative. This experiment cannot ensure precise execution times or prompt recovery on a sleeping host.

## 18 December 2026 | Private web staging

ADR-009 and ADR-013. Next.js forwards same-origin requests to optional authenticated Render handlers. PostgreSQL sessions remain authoritative. Staging Basic access is an extra temporary gate.

## Vercel Services | P7

ADR-009 and ADR-013. One project serves Next.js and NestJS. Only the QStash signature endpoint routes directly to NestJS. All browser commands retain the same-origin Next.js gate and use the web-to-api binding at runtime. No public wildcard API rewrite. Local Node development and the standalone Render scheduler remain supported.

### ADR-010 and ADR-017 implementation note | 19 December 2026

PostgreSQL determines retry eligibility. A bounded worker request can wait for short delays. Separate dependency readiness from process liveness. Run integration checks against disposable Compose services on pull requests to main and on manual dispatch.
