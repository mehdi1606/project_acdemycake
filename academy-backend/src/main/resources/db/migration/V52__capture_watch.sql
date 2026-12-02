-- Screenshot attempts on protected pages (course lessons, ebooks), and the yellow cards the admin gives.
-- A website only sees computer keyboard shortcuts (Print Screen, Win+Shift+S, Cmd+Shift+3/4/5);
-- a card can also be given by hand for a leaked capture found elsewhere (the watermark names the member).

CREATE TABLE IF NOT EXISTS capture_cards (
    id          UUID PRIMARY KEY,
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source      VARCHAR(16) NOT NULL,              -- DETECTED (from an attempt) or LEAK (found elsewhere)
    reason      TEXT NOT NULL,
    issued_by   UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_capture_cards_user ON capture_cards (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS capture_events (
    id          UUID PRIMARY KEY,
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind        VARCHAR(32) NOT NULL,              -- PRINT_SCREEN, WIN_SHIFT_S, MAC_SHIFT_3, MAC_SHIFT_4, MAC_SHIFT_5
    page_path   VARCHAR(300),
    lesson_id   UUID REFERENCES course_lessons(id) ON DELETE SET NULL,
    ebook_id    UUID,
    user_agent  VARCHAR(300),
    status      VARCHAR(16) NOT NULL DEFAULT 'NEW', -- NEW, CARDED, DISMISSED
    card_id     UUID REFERENCES capture_cards(id) ON DELETE SET NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_capture_events_status ON capture_events (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_capture_events_user ON capture_events (user_id, created_at DESC);
