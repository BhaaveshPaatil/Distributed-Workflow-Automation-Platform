BEGIN;
CREATE TABLE telegram_review (
 workspace text NOT NULL, run uuid NOT NULL, node text NOT NULL,
 actor uuid NOT NULL REFERENCES accounts(id),
 decision text NOT NULL CHECK(decision IN ('confirm','retry')),
 recorded timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace,run,node),
 FOREIGN KEY(workspace,run,node) REFERENCES telegram_dispatch(workspace,run,node)
);
GRANT SELECT,INSERT ON telegram_review TO relay_app;
COMMIT;
