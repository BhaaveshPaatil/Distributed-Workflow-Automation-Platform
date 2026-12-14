BEGIN;
CREATE TABLE recovery_tokens (
 account uuid PRIMARY KEY REFERENCES accounts(id),
 digest text UNIQUE NOT NULL,
 expires timestamptz NOT NULL
);
GRANT SELECT, INSERT, UPDATE, DELETE ON recovery_tokens TO relay_app;
GRANT UPDATE(hash,salt) ON accounts TO relay_app;
COMMIT;
