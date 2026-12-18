BEGIN;
CREATE TABLE telegram_destination (
 workspace text NOT NULL, workflow text NOT NULL, node text NOT NULL,
 credential uuid NOT NULL, revision integer NOT NULL, target bytea NOT NULL,
 PRIMARY KEY(workspace,workflow,node),
 FOREIGN KEY(workspace,workflow) REFERENCES workflows(workspace,id) ON DELETE CASCADE,
 FOREIGN KEY(workspace,credential) REFERENCES credentials(workspace,id)
);
GRANT SELECT,INSERT,DELETE ON telegram_destination TO relay_app;
GRANT UPDATE(credential,revision,target) ON telegram_destination TO relay_app;
COMMIT;
