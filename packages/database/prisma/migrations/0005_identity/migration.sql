BEGIN;
CREATE TABLE accounts (
 id uuid PRIMARY KEY, email text UNIQUE NOT NULL, salt bytea NOT NULL, hash bytea NOT NULL
);
CREATE TABLE workspaces (
 id text PRIMARY KEY, owner uuid UNIQUE NOT NULL REFERENCES accounts(id)
);
CREATE TABLE sessions (
 digest text PRIMARY KEY, account uuid NOT NULL REFERENCES accounts(id), expires timestamptz NOT NULL
);
CREATE INDEX session_expiry ON sessions(expires);
CREATE TABLE login_limits (
 bucket text PRIMARY KEY, started timestamptz NOT NULL, attempts int NOT NULL
);
GRANT SELECT,INSERT ON accounts,workspaces,sessions,login_limits TO relay_app;
GRANT DELETE ON sessions TO relay_app;
GRANT UPDATE(started,attempts) ON login_limits TO relay_app;
COMMIT;