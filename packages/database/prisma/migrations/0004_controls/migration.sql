BEGIN;
ALTER TABLE runs DROP CONSTRAINT runs_state_check,
 ADD CONSTRAINT runs_state_check CHECK(state IN ('Created','Running','Succeeded','Failed','Cancelled','TimedOut')),
 ADD COLUMN deadline timestamptz NOT NULL DEFAULT (now()+interval '60 seconds'),
 ADD COLUMN scenario text NOT NULL DEFAULT 'normal',
 ADD COLUMN origin text NOT NULL DEFAULT 'Manual',
 ADD COLUMN reason text;
ALTER TABLE steps ADD COLUMN retry_at timestamptz;
ALTER TABLE step_attempts DROP CONSTRAINT step_attempts_state_check,
 ADD CONSTRAINT step_attempts_state_check CHECK(state IN ('Running','Expired','Failed','Succeeded','Cancelled','TimedOut','Transient'));
CREATE TABLE schedules(
 workspace text NOT NULL, workflow text NOT NULL, cron text NOT NULL, zone text NOT NULL,
 graph jsonb NOT NULL, next_at timestamptz NOT NULL, enabled boolean NOT NULL,
 PRIMARY KEY(workspace,workflow),
 FOREIGN KEY(workspace,workflow) REFERENCES workflows(workspace,id)
);
CREATE TABLE occurrences(
 workspace text NOT NULL,workflow text NOT NULL,instant timestamptz NOT NULL,run uuid NOT NULL,
 PRIMARY KEY(workspace,workflow,instant),
 FOREIGN KEY(workspace,workflow) REFERENCES schedules(workspace,workflow),
 FOREIGN KEY(workspace,run) REFERENCES runs(workspace,id)
);
CREATE TABLE dead_letters(
 workspace text NOT NULL,run uuid NOT NULL,reason text NOT NULL,created timestamptz NOT NULL DEFAULT now(),
 reviewed timestamptz,PRIMARY KEY(workspace,run),
 FOREIGN KEY(workspace,run) REFERENCES runs(workspace,id)
);
CREATE INDEX schedule_due ON schedules(workspace,next_at) WHERE enabled;
CREATE INDEX run_deadlines ON runs(workspace,deadline) WHERE state IN ('Created','Running');
GRANT UPDATE(reason) ON runs TO relay_app;
GRANT UPDATE(retry_at) ON steps TO relay_app;
GRANT SELECT,INSERT ON schedules,occurrences,dead_letters TO relay_app;
GRANT UPDATE(enabled,cron,zone,next_at,graph) ON schedules TO relay_app;
GRANT UPDATE(reviewed) ON dead_letters TO relay_app;
COMMIT;