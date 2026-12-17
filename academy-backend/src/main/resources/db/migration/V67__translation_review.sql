-- Translations a person checked (the course owner, an admin, or a polished import)
-- are marked reviewed: they are never replaced by a machine translation. The source
-- text is kept so the correction screen can show what each translation belongs to.
ALTER TABLE content_translations ADD COLUMN IF NOT EXISTS reviewed BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE content_translations ADD COLUMN IF NOT EXISTS source_text TEXT;
