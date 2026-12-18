BEGIN;
ALTER TABLE schedules ADD COLUMN approval uuid, ADD COLUMN telegram bytea,
 ADD CONSTRAINT telegram_policy_pair CHECK ((approval IS NULL)=(telegram IS NULL));
ALTER TABLE occurrences ADD COLUMN approval uuid;
ALTER TABLE telegram_manual ADD COLUMN approval uuid;
CREATE INDEX occurrence_lookup ON occurrences(workspace,run);
GRANT UPDATE(approval,telegram) ON schedules TO relay_app;
COMMIT;
