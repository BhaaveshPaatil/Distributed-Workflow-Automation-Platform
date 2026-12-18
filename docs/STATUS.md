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

## 15 December 2026 | P5 task 15 | Execution search and debugging done locally

Uncommitted on 0033ae4. Changed apps/api/workspace.ts, web monitor, history and run-details, contracts, database queries and controls tests, API, security, execution model, roadmap and ADR notes. No migration. Started Docker Desktop, existing PostgreSQL and Valkey containers, API, two workers and web. Used cached pnpm 11.9.0. Frozen offline install passed. Fixed initial strict typing errors for optional filters and nullable worker IDs. pnpm format, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (21 tests in eight files) and pnpm build passed.

Live synthetic Manual to Map run failed as intended on missing message after 745 ms. Combined name, workflow, status and date filters located the run. Invalid ranges returned 400. Browser verified search, clearing filters and attempt details on existing demo runs. Test account and synthetic run remain local. No blocker. Next implement a signed local webhook with payload limits and replay tests.

## 15 December 2026 | P6 task 16 | Signed local webhooks done

Uncommitted on 0033ae4. Changed apps/api, apps/web/app (Versions, editor, help and OpenAPI), packages/contracts, packages/database (migration 0009, Prisma schema, webhook test and delivery logic), infrastructure/send-webhook.ps1 and docs. Used pnpm 11.9.0. Frozen offline install, Prisma validate and migrate, pnpm format, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (22 tests in nine files), pnpm build and git diff --check passed.

Live PowerShell checks in synthetic accounts created one successful two-step run per event, reused its ID for a duplicate, rejected a bad signature with 401 and disabled test endpoints. Corrected the simulated trigger annotation and verified the updated workers. Accounts and runs remain local. Browser key copying and load limits have not been tested. See [sender walkthrough](WEBHOOKS.md). No external account required. Next implement bounded HTTP action settings and destination checks with mock tests.

## 15 December 2026 | P6 task 17 | Local HTTP actions verified

Uncommitted on 0033ae4. Changed apps/web/app editor, HTTP fields, graph, template, runner, versions and run details, apps/worker, packages/{contracts,database,engine,nodes}, pnpm-lock.yaml and HTTP, API, execution, security, roadmap and ADR documentation.

Node 24 and pnpm 11.9.0. Frozen install, pnpm format, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (25 tests across 10 files) and pnpm build passed. Browser validation confirmed the connected template and HTTP controls. Six local API and worker runs under a separate test account reproduced the [walkthrough](HTTP.md). GET and POST returned 200 and mapped 75. A 503, redirect, oversized response and timeout each blocked Map.

External HTTPS remains unverified with no destinations configured. Next implement F14 handler registration and reject unsupported versions in contract tests.

## 16 December 2026 | P6 task 18 | F14 built-in registry verified

Uncommitted on 0033ae4. Updated packages/contracts, packages/engine, packages/nodes and registry.test.ts, apps/worker/queue.ts, web portable.ts and graph.test.ts, API, execution, security, roadmap and ADR-015 notes.

Node 24.13.0 and pnpm 11.9.0. Ran pnpm install --frozen-lockfile --offline and pnpm format. Initial sandbox tests timed out connecting to PostgreSQL and Valkey. With local Docker access and RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1, pnpm check passed all 30 tests in 11 files, including v1 defaults, invalid settings, unknown versions, legacy simulated triggers and HTTP fixture dispatch. pnpm build passed.

No blocker for local mapping. External providers remain simulated and live HTTPS remains unverified. Next add named upstream output selection to Map and test missing, skipped and inaccessible fields.

## 16 December 2026 | P6 task 19 | Advanced mapping verified locally

Uncommitted on 0033ae4. Changed packages/contracts and engine, apps/web/app editor, styles, runner, map-fields, graph, page and mapping.test.ts. Updated API, execution model, security, roadmap and ADR-006 notes.

Node 24.13.0 and pnpm 11.9.0. Ran pnpm install --frozen-lockfile --offline, pnpm format, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (35 tests across 12 files) and pnpm build successfully. Tests covered JSON round trips, typed outputs, inaccessible sources, skipped paths, missing fields and unsafe keys. Browser validation passed for Templates > Order summary. The picker showed Manual message and Fetch sample order body.order.total. Verified combined output in engine tests with a fixture response. No user draft saved.

No local blocker. Next add a sample output preview inside Map settings.

## 16 December 2026 | P6 task 20 | Live Map preview verified

Uncommitted on 0033ae4. Updated apps/web/app preview.ts, map-fields.tsx, editor.tsx, editor.css and mapping.test.ts, shared fixture in packages/contracts and packages/nodes, execution model, security, roadmap and ADR notes.

pnpm 11.9.0 install --frozen-lockfile --offline, pnpm format, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (38 tests across 12 files) and pnpm build passed. Browser verified Templates > Order summary > Map > Sample input. Editing the message updated output with total 75. Invalid JSON displayed an error and reset restored the original. No draft saved or run created by the preview.

Local samples only. No blocker. Next preview the selected Condition branch using the same engine.

## 16 December 2026 | P6 task 21 | Condition preview verified

Uncommitted on 0033ae4. Updated apps/web/app editor.tsx, editor.css, preview.ts, step-preview.tsx, map-fields.tsx and mapping.test.ts plus roadmap, execution model, security and ADR notes.

pnpm install --frozen-lockfile --offline, pnpm format, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (40 tests across 12 files) and pnpm build passed. In Templates > Order routing > Order over 50 the browser showed Priority for 75 and Standard for 50. Empty JSON object cleared the selected edge and reported missing order.total. Automated tests also covered fan-out. No draft saved or workflow launched.

No local blocker. Next show completed test outcomes on the canvas and clear stale results after edits.

## 16 December 2026 | P6 task 22 | Completed test badges verified

Uncommitted on 0033ae4. Changed apps/web/app editor.tsx, editor.css, runner.tsx, test-trace.ts and test-trace.test.ts plus execution, security, roadmap and ADR notes.

pnpm install --frozen-lockfile --offline and pnpm format completed. First check caught an exact optional property mismatch when clearing the overlay. Fixed the type and reran pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (43 tests in 13 files passed). pnpm build passed.

Saved Order routing in the shared local demo and left two worker runs in history. Default input showed three successes and one skip via View on canvas. Empty object failed Order over 50 with missing order.total and blocked both successors. Selecting the node showed the failure note. An unsaved label edit cleared badges.

No blocker. Badges are local to the editor and appear after a complete test. Next add navigation to the first failed node.

## 16 December 2026 | P6 task 23 | Failure navigation verified

Uncommitted on 0033ae4. Changed apps/web/app editor.tsx, editor.css, runner.tsx, run-details.tsx, test-trace.ts and test-trace.test.ts plus roadmap, security, execution model and ADR notes.

pnpm install --frozen-lockfile --offline, pnpm format, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (45 tests across 13 files) and pnpm build passed. Browser tested the saved shared demo Order routing draft with an empty object. Both test dialog and blocked Standard step focused Order over 50 and explained missing order.total. Restoring a message and numeric order total of 75 passed and hid failure navigation. Two additional local runs remain in history. No draft edits.

Navigation selects the first reported failure across all branches. Next add navigation between failures and resolve branch-specific blockers.

## 16 December 2026 | P6 task 24 | Multi-error navigation verified

Uncommitted on 0033ae4. Changed apps/web/app editor.tsx, editor.css, graph.ts, page.tsx, test-trace.ts and test-trace.test.ts plus roadmap, execution, security and ADR notes.

pnpm install --frozen-lockfile --offline, pnpm format, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (47 tests in 13 files) and pnpm build passed. In the shared demo, saved Parallel order checks and ran it with {}. Verified Previous and Next, one cause for Message output and two for Combine results. Followed Read total from the join. Retesting with message and order.total of 75 passed all six steps. The draft and two runs remain local.

No local blocker. Current editor tests only. The owner deferred historical execution debugging. Remind them before closing P6 to revisit failure inspection against the original workflow version. Suggested next feature pending selection is a visual schedule builder.

## 16 December 2026 | P6 tasks 25 to 27 | Local verification complete

Uncommitted on 0033ae4. Node 24.13.0 and pnpm 11.9.0. Ran pnpm install --frozen-lockfile --offline, pnpm format, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1, and pnpm build. Initial lint flagged missing explicit Node imports in vault-init.mjs. Fixed and reran successfully. Final result 52 tests in 16 files with lint, types, formatting and build passing.

- 25. Updated web monitor, schedule fields, styles, schedule tests, contracts, API workspace commands and database controls tests. Browser verified daily India time, weekly Mondays and monthly day 31 skipping February. No new schedule enabled.
- 26. Updated root db:up, infrastructure/vault-init.mjs, database Prisma schema and migration 0010_credentials, vault module and tests, database exports, contracts, workspace API and web credentials, account styles and page. Prisma validate and migrate deploy passed. Initialized the ignored local key. Verified synthetic create, replace and revoke in browser and signed out. Synthetic local accounts and revoked test rows remain. Integration tests verified ciphertext authentication, owner isolation, conflicting replacements and revocation.
- 27. Updated web editor, styles, autosave helper and tests. Browser verified opt-in autosave, reloading a temporary demo rename and restoring Parallel order checks to its original name. API, security, execution model, roadmap and ADR notes updated.

Next implement mocked Telegram delivery with scoped references and explicit handling for ambiguous writes before enabling any live provider. No real key required for mock tests. Historical execution debugging remains deferred.

## 17 December 2026 | P6 task 28 | Telegram simulation verified locally

Uncommitted on 0033ae4. Updated packages/contracts, engine, database and nodes tests, apps/api/workspace.ts, apps/web/app editor, template, preview, results and tests, plus API, execution, security, roadmap and ADR notes.

Ran pnpm install --frozen-lockfile --offline, pnpm format, pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 (55 tests passed across 17 files including credential isolation and revocation), and pnpm build. Saved Telegram message demo in Shared demo and ran all three steps successfully in the browser. Preview and worker returned Hello from Relay with delivered=false. No provider call.

Live delivery remains disabled. Next add credential usage tracking, Telegram-specific credential checks and durable handling of uncertain sends before connecting a real bot.

## 17 December 2026 | Telegram credential scope and send guard

P6 task 29 verified locally, uncommitted on 0033ae4. Updated packages/contracts, packages/database (migration 0011_telegram, vault, guard and vault tests), apps/api/workspace.ts, web credentials and Telegram picker, API, security, execution, roadmap and ADR notes. Node 24.13 and pnpm 11.9.0. Frozen offline install and pnpm format passed. Sandbox Prisma engine failed, then pnpm --filter @workflow/database migrate succeeded outside sandbox. RELAY_DB_TEST=1 RELAY_QUEUE_TEST=1 pnpm check passed 55 tests across 17 files including competing sends and lost acknowledgements. Reloaded API and workers. UI not manually tested. Next surface uncertain sends in run review and implement audited resolution. Live transport disabled.

## 17 December 2026 | P6 task 30 | Local Telegram recovery drill verified

Uncommitted on 0033ae4. Updated packages/contracts, packages/database (0012_telegram_review, index and vault tests), apps/api/workspace.ts, apps/web/app editor, runner, run-details, history and monitor, plus API, execution, security, roadmap and ADR notes. Ran pnpm install --offline --frozen-lockfile, pnpm --filter @workflow/database migrate, pnpm format and pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1. All 55 tests across 17 files passed including concurrent review, revoked key and workspace denial. Reloaded API and worker pair. Old child processes exited with their parent before individual stop requests. Browser interaction unverified. Next test the signed-in interface and develop the isolated Telegram adapter with mock responses. Live sends remain disabled.

## 17 December 2026 | One-time Telegram delivery

P6 tasks 31 and 32, adapter and one-time approval path, implemented locally on 0033ae4, uncommitted. Changed packages/nodes and tests, contracts, database index, vault and tests, migration 0013_telegram_manual, apps/api/workspace, worker index, web runner, credentials, Telegram fields and send, history and monitor, and related docs. Frozen offline pnpm install, pnpm format, pnpm --filter @workflow/database migrate and RELAY_DB_TEST=1 RELAY_QUEUE_TEST=1 pnpm check passed (57 tests in 18 files). Reloaded API and two workers. Provider responses mocked. Signed-in browser path and real send unverified. Use isolated test services for the synthetic dispatch race to avoid competition from running workers. Next verify with a private bot and owner-approved chat. No real token or delivery used.

## 17 December 2026 | P6 task 33 | Telegram paste validation

Uncommitted on 0033ae4. Updated apps/web/app/credentials.tsx, packages/contracts/index.ts and credentials.test.ts, packages/nodes/index.ts and security notes. Frozen offline install, format and pnpm check ran. Type checks, lint and formatting passed. Initial test checked internal Zod metadata instead of the displayed error. Corrected the assertion and reran both credential tests and vitest run --no-isolate (50 passed, 9 integration tests skipped). API restarted. Next verify private token save locally. No real key inspected.

## 17 December 2026 | P6 task 34 | Private Telegram chat discovery

Uncommitted on 0033ae4. Updated apps/api workspace and manifest, pnpm-lock.yaml, packages/contracts, database and nodes, Telegram tests, apps/web/app/telegram-send.tsx and related docs. Sandbox denied pnpm symlink creation. Offline workspace link and frozen install succeeded outside sandbox. pnpm format and pnpm check passed (51 tests passed, 9 integration tests skipped). Reloaded API. Only mock provider responses tested. Next verify Find my chat from a private normal test using the owner bot. No message sent.

## 17 December 2026 | P6 task 35 | Telegram review visibility fixed

Uncommitted on 0033ae4. Scoped editor panel positioning in apps/web/app/editor.css and moved review above collapsed steps in runner.tsx and runner.css. Frozen offline install, pnpm format and pnpm check passed (51 passed, 9 integration tests skipped). Browser verified the review button below Test passed with all three steps collapsed. No external request or message. Next verify owner chat lookup within a fresh test window.

## 17 December 2026 | P6 task 36 | Private chat ID validation

Uncommitted on 0033ae4. Updated apps/web/app/telegram-send.tsx and packages/contracts/credentials.test.ts. No manual send recorded for the selected credential. Reused recipient schema in UI and explained invalid usernames. Offline frozen install, pnpm format and pnpm check passed with 52 tests and 9 integration skips. No external send or live verification. Next use Find my chat after messaging the bot with a fresh code.

## 17 December 2026 | P6 task 37 | Credential clarity and draft repair

Uncommitted on 0033ae4. Changed apps/web/app credentials, account.css, editor, telegram-fields and run-details. Frozen offline install, pnpm format and pnpm check passed with 52 tests and 9 integration skips. Browser showed removed credential, selected the only active Telegram credential and verified the new save action persisted the draft. All three simulated steps passed and the send review appeared. No live lookup or send. Next owner verifies the selected bot in review.

## 17 December 2026 | P6 task 38 | Automatic Telegram schedules

Uncommitted on 0033ae4. Updated packages/contracts, packages/database migration 0014_telegram_schedule, index and vault tests, apps/api/workspace, web telegram-send, schedule-fields, monitor and runner.css, execution, API, security, roadmap and ADR notes. Offline frozen install, database migrate, pnpm format and pnpm check with RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1 passed all 61 tests across 19 files. Initial fixture bypassed handler version normalization and was correctly rejected. Fixed fixture, verified scheduler concurrency, exactly one mock callback for an occurrence, and stop before claim. API and worker pair reloaded. Owner reported earlier one-time delivery. No live schedule enabled or automatic message sent. Next verify the owner's chosen schedule and inspect the receipt.

## 18 December 2026 | P6 tasks 39–40 | One-click controls and dynamic text

Uncommitted on 0033ae4. Task 39 added migration 0015, API and database destination and direct execution support, editor bar, runner and schedule controls. All 61 tests passed on 17 December. Task 40 added packages/contracts Telegram template helper and tests, database calendar handling and vault test, web Telegram bar and schedule preview, API, security, execution, ADR and roadmap updates. Docker Desktop, pnpm db:up, offline frozen install and pnpm format succeeded. Fixed optional calendar type after typecheck failure. RELAY_DB_TEST=1 RELAY_QUEUE_TEST=1 pnpm check passed all 63 tests across 20 files. Started dev, api and workers. No browser or live Telegram verification for these controls yet. Next verify a user-chosen message from the saved workflow.

## 18 December 2026 | P6 task 41 | Credentials navigation

Uncommitted on 0033ae4. Updated apps/web/app page, credentials, runner, telegram-fields, account.css and dashboard.css. Offline frozen install and format ran. Fixed a redundant condition caught by TypeScript. pnpm check passed with 54 tests and 9 integration skips. Browser verified the signed-out Credentials link, sidebar navigation and demo banner. Private view awaits user login. Next sign in with the existing Relay account and open the saved workflow.

## 18 December 2026 | P7 task 42 | Neon schema ready

Done on 5dfc3da, log uncommitted. Only docs/STATUS.md changed in Git. Confirmed git check-ignore .env.neon.local. Initial sandbox DNS lookup failed. Node pg TLS checks with network access verified pooled and direct PostgreSQL 18.7 connections, zero public tables and a writable primary. Created relay_app NOLOGIN for grants. Ran prisma migrate deploy from packages/database with a process-only direct MIGRATION_URL. Exit 0, 15 completed migrations, zero incomplete, 25 public tables including migration history. No local data copied or runtime switched. Next provision a restricted runtime login and verify permissions before cloud deployment. Project and branch mapping not independently checked in the Neon console.

## 18 December 2026 | P7 task 43 | Upstash REST client

Done, uncommitted on 5dfc3da. Added lib/redis.ts, tests/redis.test.ts and ignored root .env, updated package.json, pnpm-lock.yaml, tsconfig.json and this log. Verified MCP database identity and git check-ignore .env. Pinned MIT @upstash/redis 1.41.1. Node with --env-file=.env returned PONG via the client. Sandbox pnpm symlink failed, retry outside sandbox passed pnpm install --offline --frozen-lockfile, pnpm format and pnpm check (56 passed, 9 integration skips) with available pnpm 11.25.0. No queue or rate limit changes. Next verify hosted worker transport and free-tier command budget before changing local BullMQ.

## 18 December 2026 | P7 task 44 | QStash client verified

Done, uncommitted on 5dfc3da. Updated ignored .env, package.json, pnpm-lock.yaml, lib/qstash.ts, tests/qstash.test.ts and this log. EU Central free plan, MIT @upstash/qstash 2.13.0. Node --env-file=.env authenticated schedules.list() returned zero schedules. pnpm install --offline --frozen-lockfile, pnpm format and pnpm check passed with pnpm 11.25.0 (59 passed, 9 skipped). Tested missing key, unsafe endpoint and forged signature. No jobs published. Next implement and deploy an authenticated HTTPS callback with database-backed duplicate protection before enabling cloud schedules.

## 18 December 2026 | P7 task 45 | Cloud scheduler ingress

Implemented and locally verified, uncommitted on 5dfc3da. Changed apps/api/{cloud,callback}.ts, package.json, packages/database/{index,controls.test}.ts, tests/callback.test.ts, security, execution model, roadmap and ADR notes. Docker Desktop started for local PostgreSQL. Offline frozen install and format ran with pnpm 11.25.0. Fixed test lint and documentation formatting failures during pnpm check. Typecheck and lint passed, RELAY_DB_TEST=1 pnpm test passed 69 with one queue test skipped, pnpm format:check passed. Tested signed HTTP requests, rejection, retry and database scheduler races. No cloud deployment, remote schedules or live delivery. Next implement budget-aware wake-ups and test hosted worker transport before activation.

## 18 December 2026 | P7 task 46 | Callback worker prepared

Locally verified, uncommitted on 5dfc3da. Changed apps/worker queue and cloud, apps/api cloud and wake scripts, lib/qstash modules, database index, vault and vault tests, tests/wakes and qstash, package.json, render.yaml and tracking, ADR, execution and security docs. Offline frozen install and format succeeded. RELAY_DB_TEST=1 RELAY_QUEUE_TEST=1 pnpm check passed 72 tests in 24 files with installed pnpm 11.25.0. Live Upstash fixture push, pop and empty check passed. Daily 03:30 UTC preview succeeded. Duplicate deliveries tested with mock Telegram. Docker db and queue running. No Render deployment, schedule creation or real send. Next provision restricted Neon access and validate Render with a fixture before enabling schedules.

## 18 December 2026 | P7 task 47 | Render environment staged

Verified remote main 378cc82 with git ls-remote. Local changes only to this log and ignored .env.render.local. Neon rolled back the initial password setup. Confirmed NOLOGIN before retrying over verified TLS. Restricted relay_app login and pooled schedules SELECT LIMIT 0 passed. Node --env-file=.env.render.local loaded cloud configuration, signing receiver, Redis and worker. git check-ignore confirmed. Next match RELAY_PUBLIC_ORIGIN to the actual Render hostname, deploy the scheduler only and check health. No remote service or live schedules created.

## 18 December 2026 | P7 task 48 | Private web staging

Verified locally on 378cc82 in this commit. Render scheduler previously answered HTTP 204. Added private API routes, shared account handler, Vercel proxy, staging access controls and frontend/backend tests. Local environment files ignored and matching key verified. Fixed TS1295 and TS1287 by separating the web and API tests under their own TypeScript configurations. Offline frozen install, format, RELAY_DB_TEST=1 RELAY_QUEUE_TEST=1 pnpm check (74 tests, 26 files) and pnpm build passed with installed pnpm 11.25.0. Next add the web key to Render, rebuild main and deploy apps/web to Vercel. Hosted login and workflow execution unverified.

## 18 December 2026 | P7 task 49 | Vercel Services repository configuration

Verified locally in this commit on fc26d7c. Root vercel.json and ignore rules, API main and shared handlers, web forwarding, OpenAPI and version UI, services and staging tests, execution, security, roadmap and ADR updates. CLI 69.5.0 failed to create builder symlinks on Windows. Temporary JS CLI 65.0.0 ran vercel dev --local on loopback with fixtures. Fixed forwarded development host mismatch. Verified 200 authenticated root and account via binding, 401 protected pages and unsigned callback, 403 cross-origin and 400 invalid workspace action. Stopped temporary server. Offline frozen install, format, RELAY_DB_TEST=1 RELAY_QUEUE_TEST=1 pnpm check and pnpm build passed with available pnpm 11.25.0 (76 tests, 27 files). Ignored .env.vercel-project.local prepared. Next deploy from repository root, validate the hosted service and test a signed fixture before enabling any live schedule. Render unchanged.

## 19 December 2026 | P7 task 50 | Preview session after password prompt

Verified locally in this commit on b572188. Updated web proxy, staging session, API forwarding, staging tests and security notes. Separate an invalid service key from denied preview access. Offline frozen install, format, pnpm check (67 passed, 9 integration skips) and pnpm build passed. Built Next.js loopback test with mock API verified 401 challenge, secure cookie and cookie-only API 200. Hosted access still requires Vercel sign-in. Next verify newest production deployment using the Relay preview username and password, then check workspace loading.

## 19 December 2026 | P7 task 51 | Isolate QStash receiver setup

Verified locally on df8cfa4 in this commit. Updated API main, callback and cloud handlers, web client, forwarding and tests, QStash libraries and tests. Vercel logs showed an endpoint check aborting startup. A local NestJS fixture with an invalid URL and absent signing keys returned 200 for the account check and 503 on the callback path. Two initial QStash tests timed out. Final pnpm check passed 68 with 9 integration skips, production build passed. Next confirm hosted account and workspace access on the new deployment.

## 19 December 2026 | P7 task 52 | Production access restored

Operational change on f24b341. Local log only. Verified saved Neon and Redis connections, restored nine missing production variables through Vercel CLI, and redeployed the existing production build. Vercel reported Ready. Verified the production alias relay-automation-ashen.vercel.app returned HTTP 401 before authentication, then 200 for the preview, account who, workspace load and statuses. Next verify a signed-in cloud workflow with a fixture.

## 19 December 2026 | P7 task 53 | Six-character minimum

On f24b341 in this commit. Updated web account form, contracts, database registration and recovery, boundary and identity tests, API and security notes. Frozen install, format, pnpm check (72 passed, 9 skipped) and production build passed. Started Docker and PostgreSQL for the separate password and identity suite (6 passed). Next verify hosted registration.

## 19 December 2026 | P7 task 54 | Retry recovery, dependency readiness and CI

Local implementation done in this commit on fae61e1. Changed apps/worker/cloud.ts, packages/database/index.ts and controls.test.ts, API callback, cloud-handlers, private-web and readiness, web app/api/ready, tests/readiness.test.ts, .github/workflows/checks.yml and the roadmap, execution, security, ADR and status notes.

Ran pnpm install --offline --frozen-lockfile and pnpm format. Fixed a relative import caught by typecheck. With RELAY_DB_TEST=1 and RELAY_QUEUE_TEST=1, pnpm check passed 83 tests in 29 files including retry recovery, queue loss and simulated dependency failures. pnpm build passed with a dynamic readiness route. GitHub Actions and hosted readiness remain unverified. Next verify authenticated GET /api/ready and run a synthetic hosted workflow through save, publish, execution and history. Long delays still require another wake.

## 19 December 2026 | P7 task 55 | Repository guide and screenshots

Done locally in this documentation commit on fe41ac0. Added README.md and docs/images/{order,templates,condition,parallel}.png. Rendered the existing production web build with synthetic workspace responses in isolated headless Chrome profiles. Reviewed all four screenshots. Node checks verified local links, section anchors, 1440 by 820 PNG dimensions, routing at 75 and 50, blocked branches for missing totals, parallel join output and summary mapping with a fixture HTTP response. Ran pnpm exec prettier --check README.md docs/STATUS.md and git diff --cached --check. No live webhook, provider or deployment test. Next verify the hosted workflow lifecycle from draft through history.
