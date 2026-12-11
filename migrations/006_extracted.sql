-- Details read from the candidate's uploaded documents (sensitive values are stored encrypted).
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS extracted JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS portal_started_at TIMESTAMPTZ;
