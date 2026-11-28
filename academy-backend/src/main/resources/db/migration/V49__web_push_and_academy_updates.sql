-- Phone/computer notifications (Web Push) and the official "Academy updates" post in the community.

-- One row per browser/phone that allowed notifications. Visitors may subscribe too (user_id NULL).
CREATE TABLE push_subscriptions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID REFERENCES users(id) ON DELETE CASCADE,
    endpoint        TEXT         NOT NULL UNIQUE,
    p256dh          VARCHAR(200) NOT NULL,
    auth            VARCHAR(100) NOT NULL,
    lang            VARCHAR(5)   NOT NULL DEFAULT 'en',
    user_agent      VARCHAR(300),
    failures        INTEGER      NOT NULL DEFAULT 0,
    last_success_at TIMESTAMP,
    created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_push_subscriptions_user ON push_subscriptions(user_id);

-- Updates written by the admin; shown to everyone at the top of the community.
CREATE TABLE academy_updates (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title       VARCHAR(160) NOT NULL,
    body        TEXT         NOT NULL,
    title_ar    VARCHAR(160),
    body_ar     TEXT,
    link_url    VARCHAR(500),
    created_by  UUID REFERENCES users(id) ON DELETE SET NULL,
    push_sent   INTEGER      NOT NULL DEFAULT 0,
    push_failed INTEGER      NOT NULL DEFAULT 0,
    created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_academy_updates_created ON academy_updates(created_at DESC);
