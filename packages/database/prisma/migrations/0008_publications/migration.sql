BEGIN;
ALTER TABLE versions ADD COLUMN publication integer, ADD COLUMN revision integer, ADD COLUMN published timestamptz,
ADD CONSTRAINT published_fields CHECK ((publication IS NULL AND revision IS NULL AND published IS NULL) OR (publication IS NOT NULL AND publication>0 AND revision IS NOT NULL AND revision>0 AND published IS NOT NULL)),
ADD CONSTRAINT publication_number UNIQUE(workspace,workflow,publication),
ADD CONSTRAINT publication_revision UNIQUE(workspace,workflow,revision);
COMMIT;
