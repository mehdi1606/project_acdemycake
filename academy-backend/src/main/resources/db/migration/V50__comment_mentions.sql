-- People tagged in a community comment: [{"id":"<uuid>","name":"Full Name"}, ...]
ALTER TABLE community_comments ADD COLUMN IF NOT EXISTS mentions_json TEXT;

-- Finds a recent identical notification quickly (likes are not repeated within a day).
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications (user_id, created_at DESC);
