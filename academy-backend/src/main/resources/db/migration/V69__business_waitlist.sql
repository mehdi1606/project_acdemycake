-- My Business pre-registration: members who asked to be told the moment it opens.
-- notified_at is set when the launch announcement reaches them (once).
CREATE TABLE IF NOT EXISTS business_waitlist (
    user_id      UUID       PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    created_at   TIMESTAMP  NOT NULL DEFAULT NOW(),
    notified_at  TIMESTAMP
);
