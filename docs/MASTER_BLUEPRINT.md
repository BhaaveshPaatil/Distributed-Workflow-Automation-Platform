MASTER PROJECT BLUEPRINT v0.2
Distributed Workflow Automation Platform — Product requirements, architecture and delivery plan
Version 0.2 | ADRs accepted in principle; revised baseline awaiting final approval | 14 December 2026
Purpose
Build an original visual automation SaaS with a durable execution engine, real customers and demonstrable distributed systems engineering. Develop locally at zero incremental software cost; validate demand before committing to commercial hosting. The product is not a clone or wrapper of n8n.
Success criteria
A user can create, publish and run a workflow, inspect results, recover from failures and safely connect external services. The system can add workers without redesigning the engine. All CV claims must be supported by measured evidence.
Document control
Owner: Bhavesh Patil. Product name and target market remain undecided. All features are planned, not implemented. This document is the baseline; keep the repository documentation and decision log synchronized with it.
Contents
2  Product scope and user journey
3–5  Functional feature catalog
6–7  Execution semantics and reliability
8  Security and privacy
9  Architecture and repository
10  Data and API contracts
11  Resources and budget
12  Testing and production gates
13  Delivery roadmap
14  Growth and CV evidence
15  Project tracking and open decisions
2 / Product scope and user journey
Target users and positioning
Initial hypothesis: small businesses, agencies and developers who need dependable webhook-to-application automation. Interview prospective users before choosing a niche. Differentiate through transparent execution history, dependable recovery and simple templates; these are hypotheses, not validated competitive advantages.
Primary journey
Discover template → register → create workspace → create workflow → configure nodes and credentials → validate → test → publish immutable version → trigger execution → inspect run → resolve failures → reuse or share sanitized template.
Release boundaries
MVP: manual/webhook/scheduled triggers, HTTP and transformation actions, branching and joins, persistent execution, retries, history, authentication, isolation, quotas and a visual editor. Public launch additionally requires security, operational and privacy gates.
Next release: Google Sheets, Telegram, Discord, bounded For Each, richer templates and collaboration. Later: JSONata if safe, subscriptions, advanced integrations, Kubernetes and infrastructure automation. No arbitrary user code, unrestricted loops, AI dependency, Kafka or service mesh in MVP.
Example workflow
A signed enquiry webhook receives JSON. A mapping node extracts name and email. An IF node checks required fields. The true branch sends an approved HTTP request; the false branch records a validation result. A join resolves active branches and the run records its outcome. No real email or third-party account is required for local tests.
Roles
Owner/member roles initially; platform administrator is separate and audited. Workspace membership controls every resource. Public visitors can view sanitized templates only. Proposed role granularity is subject to approval.
3 / Functional features — workspace and builder
F01  Accounts and workspaces
Behavior: Register, sign in, sign out, recover account; create isolated workspace.
Benefit: Protect user data and ownership  |  Implementation: NestJS, Passport, password hashing, secure sessions
Acceptance: Unauthenticated and cross-workspace access denied; recovery tokens expire.
F02  Dashboard
Behavior: List workflows, recent runs, success/failure counts and status; filter and paginate.
Benefit: Fast operational visibility  |  Implementation: Next.js, PostgreSQL queries
Acceptance: Counts match stored runs; no other tenant data.
F03  Visual editor
Behavior: Drag nodes, connect typed ports, edit settings, delete, save drafts and validate.
Benefit: No-code authoring  |  Implementation: React Flow, Zod contracts
Acceptance: Invalid ports, cycles and missing settings rejected by server.
F04  Workflow lifecycle
Behavior: Create, rename, duplicate, archive, publish and disable workflows; draft separate from published version.
Benefit: Safe editing and reproducibility  |  Implementation: Immutable version records
Acceptance: Existing runs retain their original definition; disabled triggers cannot start new runs.
F05  Templates and import/export
Behavior: Import validated JSON, duplicate reusable templates and publish sanitized definitions.
Benefit: Reuse and organic discovery  |  Implementation: Versioned schemas and secret stripping
Acceptance: Invalid schema rejected; no credentials, private payloads or secret references in public exports.
4 / Functional features — triggers and nodes
F06  Manual trigger
Behavior: Run selected version with supplied test JSON; distinguish test and production runs.
Benefit: Quick debugging  |  Implementation: API and engine
Acceptance: Valid input creates a traceable run; test mode clearly warns about real side effects.
F07  Webhook trigger
Behavior: Unique endpoint, authentication/signature option, payload limits and deduplication where event ID exists.
Benefit: Event-driven integration  |  Implementation: NestJS, HMAC, rate limits
Acceptance: Invalid signatures rejected; repeated event IDs do not create duplicate runs.
F08  Schedule trigger
Behavior: Cron and timezone configuration, enable/disable, explicit missed-run policy.
Benefit: Recurring automation  |  Implementation: Database scheduler and unique occurrence key
Acceptance: Two schedulers create one run per occurrence; DST behavior tested.
F09  HTTP action
Behavior: Configure method, URL, approved headers, body, timeout and credential reference; return bounded response.
Benefit: Connect arbitrary permitted APIs  |  Implementation: HTTP client with SSRF guard
Acceptance: Private destinations and unsafe redirects blocked; timeout and response caps enforced.
F10  Mapping and conditions
Behavior: Resolve approved JSON property paths, map typed values, compare values and select true/false port.
Benefit: Flexible automation without code execution  |  Implementation: Restricted resolver, Zod
Acceptance: Missing paths produce explicit errors; prototype access and arbitrary expressions rejected.
5 / Functional features — execution and integrations
F11  Execution history and debugging
Behavior: Show run and step states, timestamps, attempts, sanitized input/output, errors and correlation ID.
Benefit: Explain and diagnose failures  |  Implementation: PostgreSQL, structured logs
Acceptance: History survives restart; pagination and retention work.
F12  Run controls
Behavior: Cancel, inspect failures and explicitly retry eligible steps or rerun a version.
Benefit: Operational control  |  Implementation: State machine, cancellation signal
Acceptance: No new steps start after cancellation; uncertain external actions require review.
F13  Credentials
Behavior: Create, update, revoke and reference secrets without returning plaintext to UI.
Benefit: Safe integrations  |  Implementation: Authenticated encryption and scoped references
Acceptance: Secrets never appear in export, logs or ordinary API responses.
F14  Integration registry
Behavior: Versioned node handlers with typed configuration, output, credential requirements and retry classification.
Benefit: Extensible integrations  |  Implementation: Standalone nodes package
Acceptance: Unknown node/version rejected; contract tests pass.
F15  Future integrations and iteration
Behavior: Google Sheets via OAuth; Telegram and Discord via scoped tokens; bounded For Each with item identity and concurrency.
Benefit: Useful real-world workflows  |  Implementation: Provider APIs and versioned nodes
Acceptance: Mock tests first; provider quotas and terms verified; bounded iteration resumes without duplicate internal state.
5A / Additional feature catalog
F16–F28 are MVP requirements; F29–F30 are launch requirements.
F16 — Draft revision control
Benefit: Reject stale saves using optimistic revision checks. Implementation and acceptance: Conditional database update; conflicting revision returns conflict.
F17 — Payload limits
Benefit: Bound memory and storage consumption. Implementation and acceptance: Validate input/output sizes at API and worker; oversized data rejected.
F18 — Execution deadlines
Benefit: Prevent indefinite work. Implementation and acceptance: Persist run/attempt deadlines; timeout tests distinguish uncertain effects.
F19 — Quotas
Benefit: Protect shared capacity. Implementation and acceptance: Atomic workspace reservations; concurrent claims cannot exceed cap.
F20 — Webhook replay protection
Benefit: Prevent repeated unauthorized events. Implementation and acceptance: HMAC over raw body with timestamp window and event deduplication; replay tests.
F21 — Credential usage tracking
Benefit: Identify affected workflows. Implementation and acceptance: Scoped references and usage queries; revocation prevents new use.
F22 — Dead-letter inspection
Benefit: Diagnose exhausted or undeliverable work. Implementation and acceptance: Durable failed delivery records and audited redrive; no blind side-effect replay.
F23 — Retention cleanup
Benefit: Bound database growth. Implementation and acceptance: Scheduled batched cleanup; preserve active runs and required audit records.
F24 — Graceful shutdown
Benefit: Reduce interrupted executions. Implementation and acceptance: Stop claims, drain within deadline, recover unresolved leases; shutdown test.
F25 — Health and readiness
Benefit: Enable safe deployments. Implementation and acceptance: Separate liveness and dependency readiness; outage tests.
F26 — Version history
Benefit: Reproduce and restore definitions. Implementation and acceptance: Publish old definition as new immutable version; existing runs unchanged.
F27 — Usage accounting
Benefit: Support quotas and future billing. Implementation and acceptance: Deduplicated usage events; reconcile totals against runs and attempts.
F28 — Uncertain outcome resolution
Benefit: Avoid duplicate external effects. Implementation and acceptance: Audited manual reconciliation or explicitly authorized replay; stale workers rejected.
F29 — Node documentation
Benefit: Improve onboarding. Implementation and acceptance: Launch: versioned examples and configuration guidance; examples tested.
F30 — Feedback
Benefit: Validate product demand. Implementation and acceptance: Launch: feedback channel and issue triage; no sensitive payload collection by default.
6 / Execution model — graph and state
Graph contract
A published workflow is a directed acyclic graph (DAG), with one trigger initially, stable node and edge IDs, typed ports, node versions and configuration. Validate uniqueness, endpoint existence, reachability, required settings and acyclicity. Use topological sorting for validation; runtime readiness is dependency-driven, not merely a fixed sorted list.
Branching and joins
Track edge resolution separately: unresolved, active or inactive. A node becomes ready when all incoming edges are resolved, at least one is active, and all active prerequisites succeeded. A node with no active incoming edge is skipped and propagates inactive edges. Failed active dependencies block downstream execution by default. IF activates exactly one output port. Fan-out allows independent steps to run concurrently within limits.
Step lifecycle
PENDING → QUEUED → RUNNING → SUCCEEDED / RETRY_WAIT / FAILED / UNCERTAIN. RETRY_WAIT returns to QUEUED when due. PENDING may become SKIPPED, BLOCKED or CANCELLED; queued work may be cancelled. Running cancellation is cooperative and cannot undo external effects. Terminal states cannot be overwritten by stale workers.
Run lifecycle
CREATED → RUNNING → SUCCEEDED / FAILED / CANCELLED / NEEDS_REVIEW. Aggregate only after all relevant steps resolve. A cancellation request stops new work; in-flight effects may complete or become uncertain. Failed dependencies are marked BLOCKED with a reason; intentional inactive branches are SKIPPED.
Transition contract (proposed detail)
From	Allowed next states PENDING	QUEUED, SKIPPED, BLOCKED, CANCELLED QUEUED	RUNNING, CANCELLED RUNNING	SUCCEEDED, FAILED, RETRY_WAIT, UNCERTAIN, CANCELLED (only when safe) RETRY_WAIT	QUEUED, CANCELLED UNCERTAIN	Audited resolution only; exact resolution contract pending
Other terminal states are immutable. Retry an attempt, resume an execution and create a new run are distinct operations. MVP reruns create a new run; failed-step resume requires an explicit safety contract. Concurrent predecessor completions must evaluate readiness atomically. Failed active edges propagate blocking; inactive edges propagate skipping. A skipped output reference fails explicitly. Run aggregation and cancellation/uncertainty precedence must be specified and tested before P1/P2 integration.
Mapping and iteration
Use typed whole-value references such as {{steps.validate.output.status}} and {{trigger.body.name}}. Permit own-property lookups only, reject prototype keys and restrict references to upstream outputs. Define missing/null behavior explicitly. For Each is deferred; reserve an iteration path in step identity and cap item count, nesting and concurrency before implementation.
7 / Execution model — durability and recovery
PostgreSQL as source of truth
Persist run, step, attempt and edge state. In one transaction create the run and outbox event; after each committed step result, persist successor readiness and new outbox events atomically. A dispatcher publishes pending events to BullMQ and marks publication. Duplicate publication is expected. A reconciliation process detects missing queue work, expired leases and overdue retries.
Delivery and side effects
At-least-once delivery. Unique step identity = run ID + node ID + iteration path. Stable external idempotency key across retries when provider supports it. Do not promise exactly-once external effects. If a worker crashes after an external action but before commit, classify uncertain outcomes and avoid automatic replay of non-idempotent actions.
Worker leases and fencing
Claim a step atomically with a lease and monotonically increasing fencing token; heartbeat while running. Commit only if the token still matches. Expired leases can be reclaimed subject to side-effect policy. Fencing protects database writes, not external services.
Retries and scheduler
Retry transient errors with bounded exponential backoff and jitter; respect provider Retry-After. Permanent validation/auth errors fail without blind retries. Store attempt history. Unique (schedule ID, scheduled UTC instant) prevents duplicate schedule occurrences. Define timezone, DST and catch-up policy before enabling schedules.
Delivery protocol and recovery
PostgreSQL exclusively owns business retries, attempts, next retry time and execution authorization. BullMQ transports work; queue stalls or redelivery never independently authorize an external action. Use stable dispatch identities, atomic claims and conditional commits; duplicate/obsolete deliveries exit without executing. Dispatcher claims and publication are recoverable; reconciliation repairs runnable steps even after queue data loss. Use database time for leases and conditional heartbeats. Pure computation and known safe reads may retry; provider-idempotent writes use a stable key; non-idempotent or unknown writes with ambiguous outcomes enter UNCERTAIN. HTTP method alone is not proof of safety. Fencing cannot protect external effects. Exact dispatch generation, reconciliation cadence and manual resolution transaction are pending design details.
Limits and cancellation
Enforce workspace concurrency atomically, queue fairness, run and step deadlines, payload sizes and attempt caps. Release leases and capacity after terminal outcomes. Cancellation is cooperative and recorded durably. Proposed numeric limits are set after baseline load testing.
8 / Security, privacy and abuse prevention
HTTP node threat model
Allow HTTP/HTTPS only; block loopback, private, link-local, metadata and other non-public destinations for IPv4 and IPv6. Resolve and validate all candidate addresses, constrain actual socket connection to validated address, revalidate redirects, cap redirects, time and response bytes. Apply network egress controls as defense in depth. Test DNS rebinding, alternate IP encodings and redirects.
Identity and tenant boundaries
Hash passwords using a suitable modern password hashing algorithm; secure session cookies, CSRF controls where applicable, rate limits, reset token expiry and audit events. Every resource query and worker action checks workspace ownership. Never trust a workspace ID supplied by the client alone.
Secrets and data
Use authenticated encryption with a master key outside the database; plan key rotation and backups. Redact headers, tokens and sensitive payload fields; minimize retained data. Public templates contain placeholders only. Never commit .env files or credentials. Define deletion/export and retention policies before public launch.
Untrusted workflows
No eval, vm or arbitrary code. Restricted mapping and typed node settings. JSONata deferred until sandbox/resource limits are assessed. Validate on API and worker boundaries. Enforce quotas, request size, timeout, output size, concurrency and rate limits.
Authentication and credentials — proposed implementation details
Server-managed sessions in PostgreSQL; Argon2id password hashing, secure HttpOnly cookies, CSRF protection, session invalidation and expiring single-use recovery tokens. Local email testing via Mailpit is optional pending compatibility/license checks. AES-256-GCM authenticated encryption with unique nonce, tag and key version; keys outside database, rotation and recovery tested. Credentials remain revocable across immutable versions. Disable HTTP redirects initially; never forward authorization across origins. Tenant-aware repositories and database constraints are mandatory; evaluate row-level security later.
Operational security
Least-privilege database roles, TLS in production, private database and queue, dependency and image scanning, secret scanning, backup restoration tests and incident response. Public launch blocked until critical vulnerabilities are resolved. Proposed tools: Trivy, dependency audit and GitHub Actions; exact versions pending.
9 / Architecture and repository
Component responsibilities
Browser → Next.js web → NestJS API → PostgreSQL. Scheduler and outbox dispatcher use PostgreSQL; dispatcher → BullMQ/Valkey → workers → node handlers → approved external APIs. Workers persist results to PostgreSQL. Telemetry spans API, dispatcher and workers. Start on one machine; scale worker processes independently.
Architectural style
Modular monolith with independently scalable worker processes. Scheduler, dispatcher and reconciler are distinct logical roles, initially co-located where practical. Create packages progressively. Use parameterized raw SQL for concurrency operations not adequately expressed by Prisma (atomic claims, conditional updates, SKIP LOCKED). Configure database connection pool limits; defer PgBouncer until measured need. Use bounded per-workspace dispatch and concurrency; avoid per-tenant queues.
Monorepo layout
apps/web — editor, dashboard and public pages
apps/api — auth, REST endpoints, workflow management
apps/worker — queue consumer, scheduler and dispatcher initially
packages/engine — pure TypeScript graph/state decisions, no I/O
packages/contracts — shared Zod schemas and types
packages/nodes — versioned handlers and integrations
packages/database — Prisma schema, migrations and repositories
packages/security — SSRF, encryption and redaction utilities
packages/config — validated environment configuration
infrastructure/ — Compose and later OpenTofu
tests/ — integration, end-to-end and load fixtures
docs/ — architecture, execution model, security, roadmap, ADRs
.github/workflows/ — CI/CD
Dependency boundaries
Engine depends on contracts, not NestJS, Prisma or queue clients. Node handlers receive explicit execution context and scoped credential access. API and worker use database adapters. Frontend consumes contracts, never database or secret modules. Use pnpm workspaces; defer Turborepo.
Technology choices
TypeScript, Next.js, Tailwind, shadcn/ui, React Flow, NestJS, Zod, PostgreSQL, Prisma, BullMQ and proposed Valkey. Vitest, Playwright, Testcontainers, k6, Docker Compose, GitHub Actions, OpenTelemetry, Prometheus and Grafana. OpenTofu and Kubernetes later. Verify licenses and compatible versions before installation.
10 / Data model and API contracts
Proposed relational entities
users, workspaces, memberships — identity and roles. workflows, workflow_versions — drafts and immutable published definitions. runs — version, trigger, status, timestamps and workspace. steps — run/node/iteration identity, state, lease, fencing token and result. step_attempts — timing, error and retry details. edge_states — branch resolution. outbox_events — pending publication. schedules — cron, timezone and next occurrence. webhook_events — deduplication. credentials — encrypted secret and metadata. audit_events — security and administrative actions.
Additional persistence requirements
Sessions, schedule occurrences and usage events require explicit durable representation. Draft revision number supports optimistic concurrency. Published definitions include schema and handler versions; define compatibility/migration policy. Store execution state and lease metadata in relational columns; use bounded JSONB for definitions and payloads. Define tenant-aware foreign keys, deletion rules and transaction isolation before migrations.
Constraints and indexing
Unique step identity, unique schedule occurrence, unique webhook event within trigger scope where available. Foreign keys and tenant-aware queries. Index pending outbox events, due schedules, expired leases and run history by workspace/time. Migrations reviewed and tested; avoid unbounded JSON payload storage.
Proposed REST surface
POST /auth/register, /auth/login, /auth/logout; GET /workspaces; GET/POST /workflows; GET/PATCH /workflows/:id; POST /workflows/:id/validate, /publish, /runs; GET /runs/:id and /runs/:id/steps; POST /runs/:id/cancel; POST /runs/:id/retry; POST /webhooks/:token; CRUD /credentials and /schedules; GET /templates. Exact paths, auth and request schemas finalized before API implementation.
Contract rules
Version workflow and node schemas; return stable error codes, request IDs and paginated lists. Validate request and response contracts. Never expose credential plaintext. Use explicit idempotency for run creation where supported. Document APIs with OpenAPI.
Configuration
Validate DATABASE_URL, queue connection, encryption key, session secret, allowed origins and runtime limits at startup. Keep .env.example with placeholders only. Separate local/test/production settings.
11 / Resources, costs and environment
Known environment (user selections, not command-verified)
Windows laptop; 16 GB RAM; 50 GB+ available disk; Docker Desktop reported working; development environment undecided; strict zero budget. Recommended local development with Docker Compose for PostgreSQL and queue, subject to verification. No new installations until OS, shell, versions and resource allocation are checked.
Required resources
Git and GitHub account; Node.js supported LTS and pnpm; editor; Docker Engine/Desktop and Compose; PostgreSQL and Valkey containers; browser; local test fixtures. External provider accounts are optional until integration phase. No mandatory AI API, domain or cloud account.
Free-first constraints
Local software cost target: zero, subject to license verification (including Docker Desktop commercial eligibility). GitHub Actions and hosted services have usage limits. AWS credits are account-dependent; free public hosting may sleep or lack durable workers. Do not assume eligibility or current pricing.
Public hosting and domain are not approved expenses. Earlier planning estimates of INR 500–1,500/month hosting and INR 500–1,500/year domain are illustrative only, not verified quotes. If no suitable free host exists, retain a local demo until owner approves a budget.
Compatibility checklist
Confirm Node/pnpm/Next/Nest/Prisma compatibility, BullMQ with chosen Valkey version and stalled-job behavior, React Flow and UI licenses, Docker licensing, CI runner limits and third-party API terms. Pin versions and commit lockfile. Record findings in ADRs.
Proposed development defaults (not measured or separately approved)
Limit	Initial proposal Nodes / edges per workflow	50 / 200 Input / HTTP response	256 KB / 1 MB HTTP timeout / run deadline	30 seconds / 10 minutes Retries / total attempts	3 / 4 Workspace concurrent runs / steps	5 / 10 Minimum schedule interval	1 minute History retention	7 days Redirects	Disabled
All limits configurable and subject to testing and approval. Define cumulative output, request rate and global capacity before public exposure.
Cost controls
No paid APIs by default. Set resource quotas, retention and execution caps. Before cloud provisioning, estimate compute, database, queue, storage, bandwidth and backups; configure billing alerts and obtain approval.
12 / Testing, operations and launch gates
Testing strategy
Unit: graph validation, cycles, joins, dead paths, mapping, state transitions and retry classification. Integration: real PostgreSQL and queue via Testcontainers, transactions, duplicate jobs, leases, scheduler races, tenant isolation and migrations. End-to-end: Playwright authoring, publishing, running and inspecting workflows. Security: SSRF, credential redaction, authorization, malformed payloads and quotas.
Failure injection
Kill worker before claim, during execution and after external effect; restart dispatcher after publish but before marking sent; duplicate queue messages; simulate database/queue outages; expire leases and test stale commits; run two schedulers simultaneously. Verify no lost durable work and explicit uncertain outcomes.
Observability and deployment
Structured logs with correlation IDs; metrics for queue depth, lag, run latency, success rate, retries and stalled jobs; OpenTelemetry traces; Prometheus/Grafana dashboards. CI: lint, typecheck, unit/integration tests, build, dependency and image scans. Deploy with health checks, migrations, rollback plan, TLS and private dependencies.
Definition of done
Each feature has reviewed code, acceptance tests, documentation, security review and reproducible verification evidence. Public launch additionally requires backups/restoration, incident runbook, privacy/retention policy, abuse controls and approved hosting.
Proposed targets (not achieved)
100,000 daily executions; 1,000 concurrent executions; 85%+ core engine coverage; 10+ integration types; 100+ genuine users; 99.9% availability. Establish workload, hardware, time window, p95 latency and error budget before measuring. These are long-term aspirations, not MVP release requirements.
13 / Delivery roadmap and phase gates
Internal milestones
A: engine proof (JSON, manual trigger, mapping, IF, joins, durable state, queue and tests). B: usable application (identity, editor, publishing, secure HTTP and webhooks). C: private beta (scheduling, quotas, recovery controls, templates, backups and monitoring). D: public launch (approved hosting, privacy, onboarding and SEO). These are milestones within P0–P8, not replacements for phase gates. Start Git, lint, typecheck and unit CI in P1; add integration and security checks as components appear. Introduce telemetry progressively; dashboards and load tests later.
P0 — Planning
Verify environment, licenses and dependencies; approve scope, execution semantics, data model and initial niche. Gate: baseline and ADRs approved.
P1 — Pure engine
Contracts, DAG validation, node registry, branch/join logic and unit tests. Gate: deterministic fixture workflows pass without infrastructure.
P2 — Durable execution
Database migrations, immutable versions, step state and transactional outbox. Gate: restart and transaction failure tests pass.
P3 — Distributed execution
Queue, workers, leases, retries, scheduler, quotas and cancellation. Gate: duplicate and crash recovery tests pass.
P4 — API and identity
Auth, tenant isolation, credentials and documented endpoints. Gate: authorization and secret handling tests pass.
P5 — Visual builder
Editor, drafts, publishing, dashboard and execution history. Gate: end-to-end workflow succeeds.
P6 — Nodes and integrations
Manual, webhook, schedule, HTTP, mapping and IF; selected provider integrations after core. Gate: node contracts and SSRF tests pass.
P7 — Production readiness
Compose, CI/CD, telemetry, load and failure tests, backups and deployment plan. Gate: security and operational checklist approved.
P8 — Launch and growth
Public templates, SEO, onboarding and feedback. Gate: hosting approval and real-user validation.
14 / Growth, business and CV evidence
Organic acquisition
Validate niche with interviews and competitor/keyword research. Publish genuinely useful template pages for webhook-to-Sheets, API-to-Telegram, enquiry routing and scheduled API requests. Provide clear examples and shareable sanitized templates. Track search impressions, signup conversion, activation (first successful run), retention and support issues. No claim of proven demand yet.
Monetization hypothesis
Free tier with bounded executions and retention; paid tiers for higher limits, teams and advanced integrations after demand validation. Pricing and billing provider undecided. Avoid building billing before validating willingness to pay.
CV and interview portfolio
Demonstrate original execution engine, transactional outbox, at-least-once processing, idempotency, DAG algorithms, tenant isolation, SSRF defenses, CI/CD, observability and horizontal scaling. Maintain architecture diagrams, ADRs, benchmark scripts, failure test reports, deployment runbooks and demo recordings.
Example future CV bullet (fill only verified metrics): Designed and implemented a durable workflow automation engine using TypeScript, PostgreSQL and a distributed job queue; processed [measured workload] with [measured latency/error rate] under [documented test environment].
Risks and mitigation
Crowded market: validate niche before expanding. Scope creep: phase gates and deferred backlog. External API changes: versioned adapters and mocks. Zero budget: local-first and explicit hosting gate. Data leakage: security tests and minimal retention. Reliability complexity: deterministic engine first and fault injection. Learning overload: one verified task at a time.
15 / Project tracking and decision register
Current status
Planning only. No repository, dependency installation, code implementation or test result has been verified for this project. All 20 ADRs accepted in principle on 14 December 2026. Next action: owner approves v0.2, then verify environment. No commands or installations have been performed.
Decision register
ADR-001: engine-first, pure TypeScript — accepted in principle.
ADR-002: PostgreSQL durable truth and transactional outbox — accepted in principle.
ADR-003: at-least-once delivery and uncertain external outcomes — accepted in principle.
ADR-004: DAG and active-edge join semantics — accepted in principle.
ADR-005: pnpm monorepo and shared Zod contracts — accepted in principle.
ADR-006: restricted mapping; JSONata deferred — accepted in principle.
ADR-007: local-first zero budget; Valkey compatibility pending — accepted in principle.
ADR-008: security inside node handlers from first implementation — accepted in principle.
ADR-009: Modular monolith with independent workers — accepted in principle.
ADR-010: PostgreSQL owns business retry policy — accepted in principle.
ADR-011: Explicit BLOCKED state and transition matrix — accepted in principle.
ADR-012: Parameterized raw SQL where Prisma is insufficient — accepted in principle.
ADR-013: Server-managed authentication sessions — accepted in principle.
ADR-014: Optimistic draft revision control — accepted in principle.
ADR-015: Versioned node-handler compatibility — accepted in principle.
ADR-016: Side-effect-aware execution recovery — accepted in principle.
ADR-017: Progressive observability and CI/CD — accepted in principle.
ADR-018: Workspace fairness and bounded concurrency — accepted in principle.
ADR-019: Incremental internal MVP milestones — accepted in principle.
ADR-020: Explicit execution usage and retention controls — accepted in principle.  
Open decisions / blockers
Product name, customer niche, development shell, exact versions and licenses, auth/session details, numeric limits, scheduler DST/catch-up rules, retention period, hosting eligibility and production budget. Resolve each before its dependent phase.
Working agreement
Assistant supplies complete code, file paths, commands, expected results and tests; verifies environment first; asks when uncertain; explains root causes; avoids unapproved expenses. User runs local commands and shares sanitized results. Do not mark work complete without evidence.
Repeatable session handoff
Update docs/STATUS.md after each verified task: date, phase, task ID, status (planned/in progress/blocked/done), changed files, commit, commands and test evidence, blocker, next exact action. Keep docs/ROADMAP.md, EXECUTION_MODEL.md, SECURITY.md and ADRs current. Never record secrets.
Change log
v0.1 — 14 Dec 2026: consolidated initial proposal, Claude review and revised reliability/security architecture. Awaiting owner approval.
v0.2 — 14 Dec 2026: incorporated accepted ADRs, F16–F30, recovery and security refinements, milestone gates and proposed limits. Detailed contracts, compatibility, licenses and environment remain unverified.