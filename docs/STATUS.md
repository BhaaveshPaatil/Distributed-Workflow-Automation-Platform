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
