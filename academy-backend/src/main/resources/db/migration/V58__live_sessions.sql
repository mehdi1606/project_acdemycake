-- Premium live sessions streamed with LiveKit (self-hosted).
-- Admin schedules a live and picks the instructor who hosts it. Only members with an
-- active membership can register, up to the session's capacity; only registered members
-- (and staff) receive a join token, issued by the backend shortly before the start.
-- Dates are absolute instants (TIMESTAMPTZ).

CREATE TABLE live_sessions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title               VARCHAR(200) NOT NULL,
    title_ar            VARCHAR(200),
    description         TEXT,
    description_ar      TEXT,
    host_id             UUID NOT NULL REFERENCES users(id),
    start_at            TIMESTAMPTZ  NOT NULL,
    end_at              TIMESTAMPTZ  NOT NULL,
    capacity            INTEGER      NOT NULL DEFAULT 300,
    status              VARCHAR(20)  NOT NULL DEFAULT 'SCHEDULED',
    room_name           VARCHAR(80)  NOT NULL UNIQUE,
    cover_url           VARCHAR(500),
    announced_at        TIMESTAMPTZ,
    reminder_sent_at    TIMESTAMPTZ,
    live_notified_at    TIMESTAMPTZ,
    went_live_at        TIMESTAMPTZ,
    ended_at            TIMESTAMPTZ,
    created_at          TIMESTAMP    NOT NULL DEFAULT now(),
    updated_at          TIMESTAMP,
    CONSTRAINT ck_live_sessions_dates CHECK (end_at > start_at),
    CONSTRAINT ck_live_sessions_capacity CHECK (capacity > 0),
    CONSTRAINT ck_live_sessions_status CHECK (status IN ('SCHEDULED', 'LIVE', 'ENDED', 'CANCELLED'))
);

CREATE INDEX idx_live_sessions_start ON live_sessions (start_at);
CREATE INDEX idx_live_sessions_host ON live_sessions (host_id);

CREATE TABLE live_registrations (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id       UUID NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
    user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    first_joined_at  TIMESTAMPTZ,
    created_at       TIMESTAMP NOT NULL DEFAULT now(),
    updated_at       TIMESTAMP,
    CONSTRAINT uq_live_registration UNIQUE (session_id, user_id)
);

CREATE INDEX idx_live_registrations_user ON live_registrations (user_id);
