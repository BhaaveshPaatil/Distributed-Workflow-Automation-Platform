# Security requirements

Apply [section 8](MASTER_BLUEPRINT.md) from first implementation. No runtime controls have shipped yet.

- Check membership and tenant ownership on every resource and worker action. Test cross-workspace denial.
- Validate bounded inputs at both boundaries. Permit only upstream own-property references. Reject prototype keys and executable expressions.
- Restrict HTTP to validated public destinations and pin the actual connection. Test DNS changes and redirects. Bound time and bytes.
- Keep keys outside the database. Encrypt credentials, redact logs and sanitize exports. Never commit secrets or real payloads.
- Require security review, restoration tests, incident procedures, abuse controls, retention policy and hosting approval before launch.

## Local preview boundary

Keep the web server and database on loopback. All local users share one preview workspace. Host and origin checks limit browser access but provide no user authentication. Use sample data. The application role can update draft revisions and insert history. Migration credentials are separate. Keep apps/web/.env.local private. See [Docker guide](DOCKER.md).

## Recovery data

The app role can update run and attempt state. AES-256-GCM checkpoints use random nonces, a local key outside PostgreSQL and workspace plus run identity as authenticated data. Keep the generated key private. Active checkpoints persist until completion. Completed checkpoint access expires after five minutes. The worker sweeps every 30 seconds. History excludes payloads. Only use synthetic data in the shared local workspace.

## Queue

The local Valkey service binds to 127.0.0.1 on port 16379. Keep RELAY_QUEUE_PASSWORD private. The queue holds delivery identifiers and expected step tokens. Workers obtain workflow data only after a database claim. The desktop Docker administrator can inspect container configuration. Keep this preview on a trusted machine.

## Local account boundary

Guests share local-preview. Anyone with local access can change those drafts. Keep all demo input synthetic. Each registration creates one owner workspace. A PostgreSQL session lookup determines the workspace. The browser also sends its expected workspace to reject stale tabs after sign-in or logout. Queue messages can carry a registered workspace identifier. The database claim checks ownership and the step token.

Passwords use salted Argon2id (64 MiB, three passes). Session cookies are HttpOnly, SameSite Strict and expire after 12 hours. Local HTTP requests require the matching loopback origin. PostgreSQL stores token digests. Login and registration share a 15-attempt budget per email per five minutes. Before deployment add TLS, verified email, email-based recovery, broader abuse controls, membership checks and audit coverage.

## Recovery and API isolation

NestJS owns both command endpoints on loopback port 3100. The same-origin web proxy listens on port 3000. Only a trusted local operator can issue a reset code via the CLI. Local machine access grants recovery authority across all accounts. Never publish this setup. Store only the SHA-256 digest of a random 32-byte code per account. A successful reset consumes the unexpired row, replaces the salted password hash and deletes all existing account sessions in one transaction. Login locks and rechecks the hash before issuing a session. See [operator instructions](API.md).

## Owner and member permissions

The owner can manage access to their own workspace. The settings transaction matches the session digest, expiry and workspace owner and locks the owner workspace row. Membership permits only a read-only list of workflow names and step types through the member's own settings. Members cannot select another workspace for draft, run or schedule commands. Display names and workflow names are visible to others where shared. Keep sensitive information out of names. Removal blocks subsequent reads. Previously displayed information can remain visible until the dialog is reopened.

Published versions inherit workspace access. Publication does not make a workflow public. Version retrieval requires both the workflow and workspace. Tests of published versions use the server-stored graph. Shared demo content remains shared.

Portable JSON templates are limited to 256 KiB on import. The graph is validated and rebuilt from step types, trigger flags, bounded rounded coordinates and connections with new sequential IDs. Custom labels, paths and unknown fields are excluded. Import opens an unsaved editor copy. Review the structure before sharing.

Map and Condition field paths reject empty components and prototype keys at validation and lookup. Comparison operators are fixed options. Portable templates omit paths and comparison settings, so review imported conditions before testing.

Execution search binds literal name, ID, status and time parameters to the authenticated workspace. Attempt logs contain operational metadata. No checkpoint, payload or credential is selected for execution search.

## Webhook boundary

Only private workspace owners can manage webhook URLs. Endpoint-specific signing keys are derived with HKDF-SHA256 from the local checkpoint key using the endpoint UUID and a dedicated context. Keep this master key outside the database. A key change affects existing endpoints. Store sender keys privately. Verify HMAC over raw bytes before parsing. Do not expose the preview to the internet. Public launch still requires TLS, managed rotation, distributed throttling and retention controls. See [sender instructions](WEBHOOKS.md).

## HTTP worker policy

[HTTP actions](HTTP.md) restrict external reads to approved URLs. Workers screen all DNS answers for non-public addresses and pin the connection to a checked IP while preserving TLS hostname checks. Redirects are rejected. Only controlled fixtures use loopback. Add network egress enforcement before deployment.

## Registered handlers

Workflow JSON selects a built-in handler by name and version. Workers validate node settings before HTTP dispatch. No handler accepts credentials. Provider previews never contact a provider. Registry retry classifications describe safety only. PostgreSQL continues to authorize attempts.

## Mapping boundaries

Validation and execution restrict Map references to graph ancestors. Each segment must be an own property. Prototype keys and empty segments are forbidden. Named outputs enforce depth and size checks. Suggestions are transient and portable export strips field settings and source references.

## Preview isolation

Map preview uses local JSON and pure functions without HTTP transport, credentials, storage or queue access. Use synthetic input. The UI shortens JSON displays after 4,000 characters while evaluation retains the engine limits.

Condition uses the same isolated preview as Map. Sample overrides and route styling stay in the editor. No sample is sent to a provider or saved to the draft by previewing.

The canvas retains only step status, display text and notes in editor memory. It does not copy payloads into the workflow definition. Use synthetic data for tests. Clear test results dismisses the overlay and leaves execution history intact.

Failure navigation uses the current editor trace and static guidance. It neither submits input nor retries a step. Users explicitly start a new test.

Blocked step links use the current graph and completed step states in memory. No input or output payload is needed to identify failed ancestors.

## Credential manager

Use only synthetic keys in this local preview. The owner session determines workspace scope. The shared demo has no vault. Credential names are visible metadata. Keep secrets out of names, drafts, URLs and test inputs. No provider currently receives stored keys.

The API encrypts with AES-256-GCM, a fresh 12-byte nonce, authentication tag and associated data binding workspace, ID, revision and key version. Credentials use a dedicated 32-byte key in infrastructure/vault-v1.key outside PostgreSQL. The Git-ignored key is local to this machine. Keep a separate encrypted backup before relying on the vault. Never share or commit it. Anyone with both the key and database can decrypt stored entries. Local file permissions depend on the host. Production requires managed key storage, rotation, restore testing, TLS and auditing.

pnpm db:up initializes the key after migrations. If the key is missing with active credentials, restore the original key from backup. Never generate a substitute. Replacing a provider key does not rotate the vault master key. Revocation clears the active ciphertext and prevents new lookups. Database backups may contain earlier ciphertext. Historical use and in-flight provider calls require independent controls.

## Telegram simulation

The simulated node accepts an optional credential ID. Draft saves and worker execution check active credentials in the current workspace. The demo workspace cannot use private references. No secret is decrypted and no provider call occurs. Portable export strips the Telegram settings. Use synthetic text because the message is visible in test results. Live delivery requires provider-scoped credentials, usage tracking, explicit destination approval and durable treatment of uncertain outcomes.

## 17 December 2026 | Telegram credential scope and send guard

Existing keys remain general. Telegram references now require an active same-workspace telegram key. Recreate legacy simulation references with synthetic Telegram keys or use Demo bot. Service selection does not validate a bot token. Use synthetic values only.

## 17 December 2026 | Telegram delivery review

Owner-only sessions supply the workspace. The database records the owner ID, run, step, decision and timestamp. The application may insert and read review records only. Retry checks the original reference under a shared lock and never decrypts credentials. No external delivery.

## 17 December 2026 | One-time Telegram delivery

For the separate manual action only, store a Telegram bot token locally under Telegram bot. Never put it in workflow inputs or URLs. The worker checks provider, revision and revocation before decrypting. It posts to a validated public address for api.telegram.org over TLS with no redirects, an eight-second timeout, disabled link previews and a 64 KiB response limit. Avoid request-path logging. Confirm the private chat ID yourself. Relay cannot verify the recipient owns that chat.

Telegram paste handling removes whitespace and invisible formatting before checking token syntax. General keys retain internal characters. Errors omit secret values. Successful storage alone does not verify a bot with Telegram.

## 17 December 2026 | Private chat lookup

The user initiates lookup from private send review. The adapter checks up to 20 pending updates in memory for an exact random code from a direct private message. It excludes forwarded messages, conflicting matches and bots. No names or message histories are returned. The code assists selection only. Manual entry remains possible.

## 17 December 2026 | Automatic Telegram schedules

A recurring approval binds a saved workflow snapshot, bot revision, node, actor, chat and exact message. The policy is encrypted with authenticated workspace, workflow and generation context. Only Manual or Schedule triggers, Map and one Telegram action qualify. Schedule and manual review are separate opt-ins. Removing a key or changing its revision prevents subsequent use. Stop schedules before rotating keys. Stopping cannot retract a send already claimed.

## 17 December 2026 | Telegram editor actions

A destination is encrypted and bound to workspace, workflow, node, bot and key revision. The signed-in owner can see the saved chat ID. Forgetting a destination does not cancel independent schedule approvals. A one-click Run & send is an explicit live action. Test only never authorizes this action.

## 18 December 2026 | Telegram message fields

Template fields are plain text. No expressions, property traversal or recursive substitutions. Custom values stay in the editor until submission. Approved text, including substituted values, follows existing encrypted checkpoint and schedule handling. Keep secrets out of fields.

The Credentials page is visible in navigation even when signed out. Only a private workspace loads credential metadata. Existing 12-hour sessions remain unchanged. Session expiry does not revoke saved bot credentials.

## Cloud scheduler callback

Run only the dedicated callback process with `pnpm cloud:callback` behind HTTPS. It binds to all interfaces on PORT (default 3101). GET /healthz is liveness only. Startup checks database access. Local account, webhook and workspace routes are absent. Keep the service disabled until a worker can drain the outbox.

Inject secrets through the host. Set RELAY_PUBLIC_ORIGIN to the exact HTTPS origin without a trailing slash, DATABASE_URL to the restricted Neon relay_app login with sslmode=verify-full, and RELAY_CHECKPOINT_KEY to a persistent 32-byte lowercase hex secret shared with the cloud API and workers. Use the EU QSTASH_URL, QSTASH_CURRENT_SIGNING_KEY and QSTASH_NEXT_SIGNING_KEY. Keep QSTASH_TOKEN on the provisioning machine only. Set the Upstash Redis REST URL and token on the server. The free Render blueprint disables Telegram. Enabling it requires RELAY_CLOUD_TELEGRAM=enabled, RELAY_CLOUD_WORKER=enabled and a distinct persistent RELAY_VAULT_KEY (32 random bytes encoded as 64 lowercase hex characters). Use the same vault key for the API that stores the cloud credentials. Never rotate it without a migration plan. Never supply the database owner URL. Keep the local environment files private.

POST /api/qstash/tick accepts exactly `{}` with Upstash-Signature. Verification uses the configured URL and raw body, both rotation keys, expiry and an issue time under 60 seconds old with five seconds of forward skew. Limit traffic at ingress. Never pass tenant IDs, destination URLs or messages in the callback.

## Private web staging

Only enable the Render account and workspace routes with a distinct random 32-byte hex RELAY_WEB_KEY. Share it with the Vercel server only. The web proxy checks a separate Basic password (RELAY_STAGING_PASSWORD, 16 random bytes in hex, username relay) and exact same-origin HTTPS requests on vercel.app. Only the Relay session cookie crosses the proxy. Keep keys out of browser variables, logs and Git. Import .env.render-web.local as an addition to Render and .env.vercel.local into Vercel. Never expose the shared preview to untrusted visitors. Live sends, new credentials, scheduling and webhook activation are blocked through this staging interface.

## Vercel Services staging (supersedes the Render web proxy)

The preview password prompt issues an eight-hour signed, HTTP-only session cookie. The cookie is limited to the current host and requires HTTPS in production. It lets browser API calls reuse preview access when the browser omits the Basic header. Changing the preview password invalidates existing preview cookies. The NestJS service receives only the Relay account cookie and the server key.

Import the repository root as one project. Use Node 24.x, with system environment variables enabled. For production staging only, import the ignored .env.vercel-project.local via the Vercel environment editor. It contains the restricted database connection, checkpoint key, Redis REST settings, QStash verification settings, worker flags, service key and preview password. It deliberately excludes the QStash management token, owner login, vault key and Render hostname. Keep all values server-only. Never define RELAY_API_URL manually. Keep preview deployments isolated from production data.

The only direct public API route is POST /api/qstash/tick. Its signature is bound to the production URL from VERCEL_PROJECT_PRODUCTION_URL, or a trusted explicit RELAY_PUBLIC_ORIGIN when using a custom domain. Keep this endpoint accessible to QStash without removing the signature check. All other requests go through the web preview gate. The username is relay. Browser requests to the Next.js account and workspace routes must match the origin. NestJS independently verifies the service credential. Keep live Telegram disabled. Both services share the project environment.

QStash signing keys load only on callback requests. Missing verifier configuration returns 503 before execution. The local outbound management client validates QSTASH_URL. Platform errors surface as safe status messages.

Private staging accepts new account passwords of 6 to 128 characters. Review password strength and abuse controls before public launch.

## Readiness access

GET /api/ready requires preview access on Vercel. The web server authenticates to the internal API with the existing service key. Return uncached booleans only. Never forward provider diagnostics or connection strings. CI uses fresh local Compose credentials and read-only repository permissions.
