-- My Business: each member's private workspace (pantry, preparations, recipes, products,
-- quotations, production plans, shopping lists). One row per item; the item's fields live in
-- data (JSONB) and link to other items by id, so the modules stay connected.
-- Only the owner can read or change their rows (checked in WorkspaceService).
CREATE TABLE IF NOT EXISTS workspace_items (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind        VARCHAR(24)  NOT NULL,
    data        JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_workspace_items_user_kind ON workspace_items(user_id, kind);

-- Business settings (currency, labour rate, overheads, margin, VAT, packaging...), one row per member.
CREATE TABLE IF NOT EXISTS workspace_settings (
    user_id     UUID         PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data        JSONB        NOT NULL DEFAULT '{}'::jsonb,
    updated_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);
