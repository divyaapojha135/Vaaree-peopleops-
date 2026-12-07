-- Keep encrypted uploads and backups in Postgres so they persist on serverless hosts (Vercel).
ALTER TABLE files ADD COLUMN IF NOT EXISTS data BYTEA;
ALTER TABLE backups ADD COLUMN IF NOT EXISTS data BYTEA;
