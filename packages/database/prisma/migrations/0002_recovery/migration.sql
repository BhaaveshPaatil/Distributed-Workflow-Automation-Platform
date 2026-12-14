BEGIN;
ALTER TABLE runs DROP CONSTRAINT runs_state_check,
 ADD CONSTRAINT runs_state_check CHECK(state IN ('Created','Running','Succeeded','Failed')),
 ADD COLUMN checkpoint bytea, ADD COLUMN finished timestamptz,
 ADD COLUMN fingerprint text;
ALTER TABLE steps ADD COLUMN token integer NOT NULL DEFAULT 0,
 ADD COLUMN lease_until timestamptz;
CREATE TABLE step_attempts (
 workspace text NOT NULL, run uuid NOT NULL, node text NOT NULL,
 token integer NOT NULL, started timestamptz NOT NULL DEFAULT clock_timestamp(),
 ended timestamptz, state text NOT NULL CHECK(state IN ('Running','Expired','Failed','Succeeded')),
 PRIMARY KEY(workspace,run,node,token),
 FOREIGN KEY(workspace,run,node) REFERENCES steps(workspace,run,node)
);
CREATE TABLE edge_states (
 workspace text NOT NULL, run uuid NOT NULL, edge text NOT NULL,
 state text NOT NULL CHECK(state IN ('Active','Inactive','Unresolved')),
 PRIMARY KEY(workspace,run,edge),
 FOREIGN KEY(workspace,run) REFERENCES runs(workspace,id)
);
CREATE INDEX runnable ON runs(workspace,created) WHERE state IN ('Created','Running');
CREATE INDEX pending_dispatch ON outbox(workspace,run) WHERE published IS NULL;
CREATE INDEX cleanup ON runs(finished) WHERE checkpoint IS NOT NULL;
GRANT SELECT, INSERT ON step_attempts,edge_states TO relay_app;
GRANT UPDATE(state,ended) ON step_attempts TO relay_app;
GRANT UPDATE(state) ON edge_states TO relay_app;
GRANT UPDATE(state,checkpoint,finished) ON runs TO relay_app;
GRANT UPDATE(state,simulated,branch,token,lease_until) ON steps TO relay_app;
GRANT UPDATE(published) ON outbox TO relay_app;
COMMIT;