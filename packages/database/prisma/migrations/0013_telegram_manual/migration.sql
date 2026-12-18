BEGIN;
CREATE TABLE telegram_manual (
 workspace text NOT NULL, run uuid NOT NULL, node text NOT NULL,
 credential uuid NOT NULL, revision integer NOT NULL, actor uuid NOT NULL REFERENCES accounts(id),
 target bytea, created timestamptz NOT NULL DEFAULT clock_timestamp(),
 status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','uncertain','sent','rejected','expired','limited')),
 PRIMARY KEY(workspace,run,node),
 FOREIGN KEY(workspace,run,node) REFERENCES steps(workspace,run,node) ON DELETE CASCADE,
 FOREIGN KEY(workspace,credential) REFERENCES credentials(workspace,id)
);
CREATE INDEX telegram_pending ON telegram_manual(created) WHERE status='queued';
GRANT SELECT,INSERT ON telegram_manual TO relay_app;
GRANT UPDATE(status,target) ON telegram_manual TO relay_app;
COMMIT;
