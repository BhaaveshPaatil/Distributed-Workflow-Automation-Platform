BEGIN;
CREATE TABLE webhooks(
 workspace text NOT NULL, version uuid NOT NULL, endpoint uuid NOT NULL UNIQUE,
 enabled boolean NOT NULL DEFAULT true,
 PRIMARY KEY(workspace,version),
 FOREIGN KEY(workspace,version) REFERENCES versions(workspace,id)
);
CREATE TABLE webhook_events(
 workspace text NOT NULL, version uuid NOT NULL, event text NOT NULL,
 fingerprint text NOT NULL, run uuid NOT NULL, received timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace,version,event),
 FOREIGN KEY(workspace,version) REFERENCES webhooks(workspace,version),
 FOREIGN KEY(workspace,run) REFERENCES runs(workspace,id)
);
CREATE INDEX webhook_rate ON webhook_events(workspace,version,received);
GRANT SELECT,INSERT ON webhooks,webhook_events TO relay_app;
GRANT UPDATE(enabled,endpoint) ON webhooks TO relay_app;
CREATE FUNCTION deactivate_webhooks() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.draft->>'trash'='true' THEN
 UPDATE webhooks h SET enabled=false FROM versions v WHERE h.workspace=NEW.workspace AND v.workspace=h.workspace AND v.id=h.version AND v.workflow=NEW.id AND h.enabled;
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER trash_webhooks AFTER UPDATE OF draft ON workflows FOR EACH ROW EXECUTE FUNCTION deactivate_webhooks();
COMMIT;
