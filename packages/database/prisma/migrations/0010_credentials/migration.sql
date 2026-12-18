BEGIN;
CREATE TABLE credentials (
 workspace text NOT NULL REFERENCES workspaces(id),
 id uuid NOT NULL,
 label text NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
 revision integer NOT NULL DEFAULT 1 CHECK (revision>0),
 key_version integer NOT NULL CHECK (key_version>0),
 sealed bytea,
 updated timestamptz NOT NULL DEFAULT now(),
 revoked boolean NOT NULL DEFAULT false,
 PRIMARY KEY(workspace,id),
 CHECK ((revoked AND sealed IS NULL) OR (NOT revoked AND sealed IS NOT NULL AND octet_length(sealed) BETWEEN 29 AND 4124))
);
CREATE UNIQUE INDEX credential_active_label ON credentials(workspace,lower(label)) WHERE NOT revoked;
GRANT SELECT,INSERT ON credentials TO relay_app;
GRANT UPDATE(label,revision,key_version,sealed,updated,revoked) ON credentials TO relay_app;
COMMIT;
