# Development rules

Read docs/MASTER_BLUEPRINT.md and docs/STATUS.md before changes. The owner approved v0.2 and ADR-001 through ADR-020 on 14 December 2026. Preserve the historical source. Track changes in docs/adr and keep the roadmap, security and execution documents synchronized.

- Use Node 24 and pnpm 11.9.0. Run `pnpm install --frozen-lockfile` and `pnpm check` from the root. Format edits with `pnpm format`. Pin dependencies, review licenses and compatibility, and include lockfile changes. Ask before installing missing host tools or incurring costs.
- Keep TypeScript strict. Add packages progressively. Share versioned Zod contracts. Keep engine decisions deterministic and free of I/O, frameworks, database and queue clients. Keep server secrets and database adapters out of web code.
- Follow docs/EXECUTION_MODEL.md and docs/SECURITY.md. Test negative cases, concurrency and recovery as each component appears. Use local fixtures and mocked providers by default.
- Add acceptance tests and review code and security before declaring a feature complete. Document reproducible results, including failures. Report only measured benchmarks.
- Update docs/STATUS.md after each verified task with date, phase, task, state, files, commit, commands, evidence, blockers and next action. Never record credentials.
