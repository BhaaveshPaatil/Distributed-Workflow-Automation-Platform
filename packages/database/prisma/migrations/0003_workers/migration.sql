BEGIN;
ALTER TABLE step_attempts ADD COLUMN worker text;
CREATE TABLE worker_status (
 workspace text NOT NULL, worker text NOT NULL,
 seen timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace,worker)
);
GRANT SELECT,INSERT,UPDATE(seen) ON worker_status TO relay_app;
CREATE INDEX dispatch_age ON outbox(workspace,published) WHERE event LIKE 'ready:%';
COMMIT;