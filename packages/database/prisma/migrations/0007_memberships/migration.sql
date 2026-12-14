BEGIN;
ALTER TABLE accounts ADD COLUMN display_name text NOT NULL DEFAULT '' CHECK(length(display_name)<=60);
ALTER TABLE workspaces ADD COLUMN name text NOT NULL DEFAULT 'Personal workspace' CHECK(length(name) BETWEEN 1 AND 60);
CREATE TABLE memberships(
 workspace text REFERENCES workspaces(id) NOT NULL,
 member uuid REFERENCES accounts(id) NOT NULL,
 PRIMARY KEY(workspace,member)
);
CREATE INDEX memberships_member ON memberships(member);
GRANT SELECT,INSERT,DELETE ON memberships TO relay_app;
GRANT UPDATE(display_name) ON accounts TO relay_app;
GRANT UPDATE(name) ON workspaces TO relay_app;
COMMIT;
