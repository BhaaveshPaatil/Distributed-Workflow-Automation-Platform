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
