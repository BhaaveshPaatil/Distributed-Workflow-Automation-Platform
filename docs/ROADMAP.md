# Delivery gates

P0 baseline approved. P1 local test engine available. P2 recovery verified for simulated runs. P3 local queue delivery supports multiple workers. P3 local controls include cancellation, deadlines, retries, schedules and a two-run concurrency cap. P4 local accounts and private workspaces are available. NestJS handles preview requests and local operator recovery. Profile settings, owner and read-only member permissions and OpenAPI request schemas are available. The editor now supports local publication, version testing and restoration. Local JSON templates support sanitized export and validated import. Builder history, focused validation and numeric and text comparisons are available. Dashboard summaries, workflow indicators and phone navigation are available. Execution history supports workflow and date filters, run search and attempt timing. Local signed webhook delivery is available. [Local HTTP actions](HTTP.md) passed fixture tests. The F14 registry supports version 1 of each built-in step. Map supports upstream selection and named outputs. Map previews sample data locally. Condition preview highlights the selected output. Completed draft tests show results on the canvas. Failure navigation focuses the first failed step and shows corrective guidance. Multi-error navigation and branch-specific failure links are available. Deferred at the owner's request: revisit historical execution debugging using each run's original workflow version before closing P6. Visual schedules, owner-only local key storage and optional draft autosave are available. Google login, audit events and session management remain deferred.

## Next integrations

Telegram v1 supports simulated text and optional local credential references. Before live sends, add provider-specific restrictions, usage tracking and durable uncertain-outcome handling. Then proceed to Discord, Google Sheets and expanded dashboard analytics. Keep real account setup separate from fixture tests.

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

## 17 December 2026 | Telegram credential scope and send guard

Credential scope, usage display and a PostgreSQL send guard tested with fake callbacks are in place. Next connect uncertain outcomes to run review and audited resolution before enabling a separate live Telegram version.

## 17 December 2026 | Telegram delivery review

Local Telegram recovery drill added to signed-in test runs. Next implement a separately versioned live adapter with mocked provider responses, secret redaction and failure classification before requesting a real bot.

## 17 December 2026 | One-time Telegram delivery

One-time Telegram delivery from an approved test is implemented locally with mock transport tests. Pending live verification with an owner-controlled bot. Automated workflow sends remain disabled. Next add private chat discovery or proceed to Discord simulation.

## 17 December 2026 | Private chat lookup

Private Telegram chat discovery added. Live owner verification remains pending.

## 17 December 2026 | Automatic Telegram schedules

Opt-in scheduled Telegram sends for fixed messages are implemented locally. Verify a user-chosen schedule and check its live receipt. Dynamic payloads and automatic webhook delivery remain outside this approval.

## 17 December 2026 | Telegram editor actions

Editor provides a dedicated Telegram bar for one-click delivery, saved private chat and direct scheduling. Broader graph types keep existing test and review controls.

## 18 December 2026 | Telegram message fields

Telegram message fields, calendar placeholders and next-occurrence preview added. Existing schedules remain unchanged. Live verification pending.

## P7 | Cloud callback

Dedicated signed scheduler ingress implemented locally. Before activation provision a restricted Neon login, verify worker transport and budget, test HTTPS delivery and failure recovery with fixtures, and check free usage. One request per minute would require 1,440 daily messages before retries. Do not enable that cadence on a 1,000-message daily allowance.

## P7 | Callback worker staging

Render free blueprint, Redis REST transport, daily UTC wake planner and opt-in Telegram dispatch prepared. Next provision a restricted Neon runtime role, deploy a private fixture, measure cold starts, and test retry and loss before allowing real sends. Full cloud API, editor schedule synchronization, reliable backlog draining and public launch remain open.

## P7 | Private web staging

Private Vercel to Render bridge ready for deployment checks. Verify the access prompt, cloud account, draft save and manual run before testing further integrations.

## P7 | Vercel Services

Use the root vercel.json for web and api. Next verify the hosted access prompt, sign-in, private workflow and signed callback with a synthetic fixture. Verify capacity, delays and recovery before any live cutover. Render remains available until the Vercel deployment is validated.

## Remaining work before opening the hosted application

1. Verify registration, draft save, publishing, manual runs and history in one hosted browser test. Test expired sessions and cross-workspace denial.
2. Automate scheduler wake-ups and recovery after interrupted batches. Exercise duplicate callbacks, queue loss and expired leases before enabling hosted schedules.
3. Validate signed webhooks, restricted outbound HTTP and scoped credentials end to end before opening live integrations.
4. Complete workspace quota enforcement, usage reconciliation, retention cleanup and self-service account recovery.
5. Prove backup restoration, monitor failures, run load and security tests and review privacy and hosting limits before public access.

Google sign-in and provider integrations such as Sheets and Discord can follow these checks.
