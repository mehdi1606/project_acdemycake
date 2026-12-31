-- Awards a member has won (comma-separated keys, e.g. "challenge-new-year-cake-2027-winner"),
-- shown as extra badges beside their name and on their profile.
ALTER TABLE users ADD COLUMN IF NOT EXISTS awards VARCHAR(500);
-- When the winners of a challenge were crowned (badge, premium, community post): done once.
ALTER TABLE challenges ADD COLUMN IF NOT EXISTS winners_awarded_at TIMESTAMPTZ;
