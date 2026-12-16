-- Questions for the chef, sent as soon as a live is announced, so the host can prepare the answers.
-- Separate from the live chat: a clean list the host reads before the live and ticks off during it.
CREATE TABLE live_questions (
    id          BIGSERIAL PRIMARY KEY,
    session_id  UUID         NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
    user_id     UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    text        VARCHAR(600) NOT NULL,
    answered    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_live_questions_session ON live_questions (session_id, id);
