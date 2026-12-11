-- Buddy details shown to the candidate on their welcome page.
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS buddy_name TEXT;
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS buddy_phone TEXT;
ALTER TABLE candidates ADD COLUMN IF NOT EXISTS buddy_email TEXT;
