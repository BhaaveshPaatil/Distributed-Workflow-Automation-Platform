# Security requirements

Apply [section 8](MASTER_BLUEPRINT.md) from first implementation. No runtime controls have shipped yet.

- Check membership and tenant ownership on every resource and worker action. Test cross-workspace denial.
- Validate bounded inputs at both boundaries. Permit only upstream own-property references. Reject prototype keys and executable expressions.
- Restrict HTTP to validated public destinations and pin the actual connection. Test DNS changes and redirects. Bound time and bytes.
- Keep keys outside the database. Encrypt credentials, redact logs and sanitize exports. Never commit secrets or real payloads.
- Require security review, restoration tests, incident procedures, abuse controls, retention policy and hosting approval before launch.

## Local preview boundary

Keep the web server and database on loopback. All local users share one preview workspace. Host and origin checks limit browser access but provide no user authentication. Use sample data. The application role can update draft revisions and insert history. Migration credentials are separate. Keep apps/web/.env.local private. See [Docker guide](DOCKER.md).
