-- Chef Sara's Instagram, copied into the community: posts and live stories.
-- Files are downloaded to {upload-dir}/instagram/ because Instagram's media links expire.
CREATE TABLE instagram_connection (
    id                INTEGER PRIMARY KEY,
    access_token      TEXT,
    ig_user_id        VARCHAR(64),
    username          VARCHAR(120),
    token_expires_at  TIMESTAMP,
    last_sync_at      TIMESTAMP,
    last_error        VARCHAR(500),
    stories_available BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE instagram_media (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ig_id          VARCHAR(64)  NOT NULL UNIQUE,
    kind           VARCHAR(10)  NOT NULL,          -- POST | STORY
    media_type     VARCHAR(20)  NOT NULL,          -- IMAGE | VIDEO | CAROUSEL_ALBUM
    caption        TEXT,
    permalink      VARCHAR(500),
    media_path     VARCHAR(300),                   -- image (or video file for stories)
    thumb_path     VARCHAR(300),                   -- poster image for videos
    extra_paths    TEXT,                           -- carousel images, JSON array
    like_count     INTEGER,
    comments_count INTEGER,
    taken_at       TIMESTAMP    NOT NULL,
    expires_at     TIMESTAMP,                      -- stories: taken_at + 24h
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_instagram_media_kind_taken ON instagram_media (kind, taken_at DESC);
