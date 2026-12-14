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
