# 14 December 2026

Owner approved v0.2 and [all 20 ADRs](adr/README.md). The pasted [source](MASTER_BLUEPRINT.md) retains its historical status. Both tasks belong to the initial local repository setup.

## P0 Task 1 — Environment verification done

No host installation required. PowerShell 5.1.26100.10248 on Windows 11 Home Single Language x64 build 26300. Node os and fs.statfsSync reported 15.27 GiB usable RAM, 5.92 GiB free before Docker startup and 3.72 GiB after. Free disk in GiB was 81.99 on C, 85.76 on D and 72.48 on E.

Verified with `git --version`, `node -v`, `npm.cmd -v` and `pnpm.cmd -v`. Results were Git 2.52.0.windows.1, Node 24.13.0, npm 11.8.0 and pnpm 11.9.0. Started Docker Desktop 4.102.0.247973. `docker version`, `docker info` and `docker compose version` confirmed client and Linux amd64 engine 29.10.1, 12 CPUs, 7.40 GiB and Compose 5.8.1. No project files changed during verification.

## P1 Task 2 — Repository initialization done

Git initialized on main. Files include root tooling and ignore rules, pnpm lockfile, contracts and engine manifests, tests/workspace.test.ts, AGENTS.md and docs. Commit reference is the root commit on main.

- `pnpm install --frozen-lockfile` resolved three workspace projects.
- `pnpm check` passed strict TypeScript, ESLint, Prettier and one Vitest manifest test.
- `pnpm audit` reported no known vulnerabilities.

No local setup blocker. No runtime feature or remote CI run verified. Next implement versioned workflow contracts and invalid graph fixtures in packages/contracts and packages/engine.

## 14 December 2026 · Web preview 01 · Done

Owner requested a website first. This early P5 preview leaves P1 engine work open. Changes are uncommitted in apps/web, root scripts, TypeScript and ignore settings, pnpm-lock.yaml and docs. Run `pnpm dev` and open http://127.0.0.1:3000. Relay is a temporary name.

Frozen installation, pnpm check, pnpm audit and pnpm build passed. Browser verification covered creating a Manual and HTTP draft, refreshing, reopening both steps and moving it to Trash. Six sample workflows remain. No setup blocker.

Storage is local to the browser. Keep secrets out of draft names. The three-step previews have no execution, authentication or external connections. Next connect draft editing to versioned workflow contracts and graph validation.

## 14 December 2026 · Web preview 02 · Done

P5 visual editor preview, uncommitted. Updated apps/web package, lockfile, page, flow, editor styles and component, graph helpers and tests. React Flow 13.1.0 is MIT licensed. pnpm audit reported no known vulnerabilities. pnpm check passed including four tests. In the browser, moved the trigger, dropped HTTP, drew a connection, saved Manual HTTP request, reloaded and verified the visible edge and successful validation. The initial invisible connection was fixed by giving the edge SVG a nonzero viewport.

No editor setup blocker. Existing lists open as paths. Version 1 local drafts may be incomplete. Dashboard previews show the first three step icons. Validation covers graph structure only. Next add shared versioned settings schemas and server validation before enabling execution.

## 14 December 2026 | Local test runner 03 | Done

P1 engine increment with P5 preview. Uncommitted changes in packages/contracts, packages/engine, apps/web (editor, runner, graph and manifest), pnpm-lock.yaml and docs. Zod 4.6.7 is MIT licensed. Frozen install, pnpm audit, pnpm check (9 tests) and pnpm build passed. Browser verification on Daily email digest extracted message, blocked Gmail on missing input and succeeded again with corrected JSON.

No local runner blocker. Condition requires both outputs, including on the unfinished Payment notifications example. Results live only in the test dialog. No publishing, server execution or real integration calls. Next implement immutable workflow snapshots and transactional run storage with restart tests.

## 14 December 2026 | P2 storage increment 04 | Done

Uncommitted changes in infrastructure, packages/database, packages/contracts, web workspace API and editor, pnpm manifests and documentation. Follow [Docker and PostgreSQL](DOCKER.md) for local setup and inspection.

Prisma validation and migration deployment succeeded. Frozen installation and audit passed. With RELAY_DB_TEST=1, pnpm check passed 10 tests including rollback, concurrent draft revision checks, isolation and snapshot immutability. Production build succeeded. Seven active drafts loaded in the browser. A Manual HTTP request test retained the same run ID and two step outcomes in SQL and the history dialog after docker restart relay-preview-db-1.

No local storage blocker. Completed test history only. Single shared local workspace, simulated integrations, no background workers or retained input/output. Next persist run creation and pending work before execution, add step attempts and edge state, and test interrupted-run recovery before introducing queue delivery.

## 14 December 2026 | P2 recovery increment 05 | Done for simulated tests

Uncommitted changes in apps/worker, web API and editor, contracts, engine, database migration 0002_recovery, infrastructure setup, workspace manifests and docs. Prisma validation and migration, frozen offline install, pnpm check with RELAY_DB_TEST=1 (11 tests), pnpm build and local API verification passed.

[Recovery exercise](RECOVERY.md) uses the saved test run. Submitted while the worker was offline, committed the trigger and exited after claiming HTTP. A new worker resumed after lease expiry. SQL and the history API showed one successful trigger attempt, one expired HTTP attempt and one successful HTTP retry. A second normal test passed. Automated coverage includes duplicate submission, competing claims, stale completion rejection, branch recovery, failure propagation and checkpoint cleanup.

No local blocker. The app and worker are running separately. PostgreSQL polling, simulated external calls and the single workspace remain preview limits. Next check BullMQ with Valkey and implement recoverable queue dispatch with duplicate and queue-loss tests.

## 14 December 2026 | P3 queue increment 06 | Done for local test runs

Uncommitted changes in apps/worker, web history and API, database package and migration 0003_workers, contracts, infrastructure, workspace settings and docs. Both containers, the web server and two worker processes started. See [Queue walkthrough](QUEUE.md) for commands, evidence and pgAdmin exercise.

Prisma validated and deployed the migration. Frozen offline install, audit, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (12 tests) and production build passed. The isolated queue restored a lost job and recovered a stalled delivery. Duplicate and late jobs produced no second execution across eight runs. With Valkey stopped two live simulated tests remained Created. Restarting it led to both succeeding on separate workers with one attempt per step.

No local blocker. Single-machine deployment, one active step per run, simulated integrations and a shared local workspace remain preview limits. Next add durable cancellation and deadlines with tests for in-flight claims, then bounded retries, schedules and quotas.

## 14 December 2026 | P3 controls 07 and P4 identity 08 | Local preview

Uncommitted. Changed apps/web/app (dashboard, runner, accounts and API), apps/worker, packages/contracts, packages/database (migrations 0004 and 0005, controls tests), infrastructure/verify-preview.mjs, workspace dependencies and docs.

Run pnpm db:up with Docker Desktop running. In two terminals run pnpm workers and pnpm dev. Open http://127.0.0.1:3000 and choose Sign in or register. New accounts start empty. Choose Templates, save a copy and run Wait 6 seconds with a 2 second deadline. Open Executions to see TimedOut. Use Fail once, then recover for an automatic retry. Docker runs PostgreSQL on host port 55432 and Valkey on 16379. The web app and workers run on Windows.

All five migrations applied. With RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1, pnpm check passed including 14 tests in seven files. pnpm build passed. Live node infrastructure/verify-preview.mjs passed registration, login, logout, rejected stale cookie and guest access, recovery, exhaustion, cancellation and deadline expiry. Each invocation leaves a synthetic local account with a test draft and four runs.

Next implement expiring single-use recovery tokens and tests, then move local routes to NestJS. Shared demo data remains shared. External actions are simulated. Full quota accounting, memberships and production readiness remain open.

## 14 December 2026 | P4 task 09 | Local API and recovery done

Uncommitted changes in apps/api, apps/web (proxy, account dialog and manifest), packages/contracts, packages/database (identity tests, Prisma schema and migration 0006), root scripts, lockfile and docs. Follow [API startup and recovery](API.md). The separate pnpm api process is now required.

Prisma validation and deployment passed. Frozen offline install, pnpm audit (no known vulnerabilities), pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (15 tests in eight files) and pnpm build passed. The installer reported a deprecated indirect node-abort-controller dependency. Live node infrastructure/verify-preview.mjs passed via the proxy. Separate synthetic requests rejected a foreign origin and produced one 200 and one 400 for concurrent reset, then rejected the old password and accepted the new one. Test accounts remain local. Browser interaction and interactive terminal entry have not been verified.

Local operator recovery only. Next add authenticated account management and role checks, then OpenAPI documentation. No external provider account required yet.

## 14 December 2026 | P4 task 10 | Local account settings and permissions done

Uncommitted files in apps/api, apps/web/app (settings, page, styles, api/openapi), packages/contracts, packages/database (identity tests, schema, migration 0007) and docs. Prisma validate and migrate passed. pnpm install --offline --frozen-lockfile, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (16 tests across eight files), and pnpm build passed. Live HTTP requests verified both documented paths, profile persistence, grant, rejected owner edits, blocked foreign draft reads and revocation. Synthetic accounts remain in the local database. The dialog was not exercised in a browser.

No external accounts needed. Member views are limited to summary data. OpenAPI success response schemas remain broad. Next record account security events and let users revoke other sessions. Google login remains deferred.

## 14 December 2026 | P5 tasks 11 and 12 | Local publishing and portable templates done

Uncommitted changes in apps/web/app (editor, versions, history, page, portable, styles and graph tests), apps/api/workspace.ts, packages/contracts, packages/database (schema, migration 0008, controls tests and index), docs and example-workflow.json. Prisma validate and migrate passed. Offline frozen install, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (18 tests, eight files), and pnpm build passed after moving test pool cleanup to afterAll and renaming a helper that conflicted with Next.js template routing.

Live API checks in synthetic accounts published two versions, ran v1, rejected stale revision, restored v1 as v3 and verified prior history still showed v1. Accounts and fixtures remain local. Browser checks opened account settings, verified unsaved publication guard and imported the two-step sample without saving. Download and complete publish flows were not browser-tested. No external actions. Next improve node configuration and validation feedback. Session controls, Google login and audit events remain deferred.

## 14 December 2026 | P5 task 13 | Builder editing and conditions done locally

Uncommitted changes in apps/web/app (editor, edits, graph, graph tests, runner, page), packages/contracts, packages/engine and docs. Frozen offline install, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (21 tests across eight files) and pnpm build passed. Restarted API and worker pair after confirming no active user runs. Live synthetic runs routed 75 to Priority and 50 to Standard. The isolated test account and runs remain local. Browser verified focused validation, undo, keyboard redo and the [Order routing template](BUILDER.md) with sample input. No user draft saved. Mobile layouts remain unverified.

Next improve dashboard run summaries and mobile layouts. External actions remain simulated.

## 14 December 2026 | P5 task 14 | Local dashboard and navigation done

Uncommitted changes in apps/web/app (dashboard, page, editor, monitor), apps/api/workspace.ts, packages/contracts and packages/database (summary queries and controls tests), API, execution and roadmap docs. No migration. Frozen offline install, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (21 tests, eight files) and pnpm build passed. Both 7 and 30 day API results matched one success and one intentional failure in a separate synthetic workspace retained locally. Tests also verified cancellation, timeouts, publication, schedules and empty workspace isolation.

Browser checks covered demo chart selection, private empty state, date range switching and a 375px viewport for navigation, templates and the editor. Physical phones remain untested. Workflows remains the default. Next add execution search and workflow filtering. External integrations remain simulated.
