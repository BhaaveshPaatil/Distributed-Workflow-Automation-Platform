BEGIN;
ALTER TABLE credentials ADD COLUMN provider text NOT NULL DEFAULT 'general' CHECK(provider IN ('general','telegram'));
CREATE TABLE telegram_dispatch (
 workspace text NOT NULL, run uuid NOT NULL, node text NOT NULL, token integer NOT NULL,
 status text NOT NULL DEFAULT 'uncertain' CHECK(status IN ('uncertain','confirmed','rejected')),
 created timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace,run,node),
 FOREIGN KEY(workspace,run,node) REFERENCES steps(workspace,run,node) ON DELETE CASCADE
);
GRANT SELECT,INSERT ON telegram_dispatch TO relay_app;
GRANT UPDATE(status) ON telegram_dispatch TO relay_app;
COMMIT;
