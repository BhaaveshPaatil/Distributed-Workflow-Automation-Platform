BEGIN;
CREATE TABLE workflows (
 workspace text NOT NULL, id text NOT NULL, revision integer NOT NULL DEFAULT 1,
 draft jsonb NOT NULL, PRIMARY KEY(workspace,id)
);
CREATE TABLE versions (
 workspace text NOT NULL, id uuid NOT NULL, workflow text NOT NULL, name text NOT NULL,
 graph jsonb NOT NULL, PRIMARY KEY(workspace,id),
 FOREIGN KEY (workspace,workflow) REFERENCES workflows(workspace,id)
);
CREATE TABLE runs (
 workspace text NOT NULL, id uuid NOT NULL, version uuid NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), state text NOT NULL CHECK(state IN ('Succeeded','Failed')),
 PRIMARY KEY(workspace,id), FOREIGN KEY(workspace,version) REFERENCES versions(workspace,id)
);
CREATE INDEX run_history ON runs(workspace,created DESC,id DESC);
CREATE TABLE steps (
 workspace text NOT NULL, run uuid NOT NULL, node text NOT NULL, ordinal integer NOT NULL,
 state text NOT NULL, simulated boolean NOT NULL, branch text, PRIMARY KEY(workspace,run,node),
 FOREIGN KEY(workspace,run) REFERENCES runs(workspace,id)
);
CREATE TABLE outbox (
 workspace text NOT NULL, run uuid NOT NULL, event text NOT NULL, published timestamptz,
 PRIMARY KEY(workspace,run,event), FOREIGN KEY(workspace,run) REFERENCES runs(workspace,id)
);
GRANT SELECT,INSERT ON workflows,versions,runs,steps,outbox TO relay_app;
GRANT UPDATE (draft,revision) ON workflows TO relay_app;
COMMIT;