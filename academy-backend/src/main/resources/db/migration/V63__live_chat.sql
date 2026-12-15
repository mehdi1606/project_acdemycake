-- Live chat is kept on the server, so a host or viewer who leaves (a phone call, a reload)
-- gets every message back when they return, including those sent while they were away.
CREATE TABLE live_chat_messages (
    id          BIGSERIAL PRIMARY KEY,
    session_id  UUID        NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
    user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id   VARCHAR(64) NOT NULL,
    kind        VARCHAR(10) NOT NULL,
    text        VARCHAR(300) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_live_chat_client UNIQUE (session_id, client_id)
);
CREATE INDEX idx_live_chat_session ON live_chat_messages (session_id, id);
