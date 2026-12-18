-- Seasonal pack orders (first one: the New Year box, page /ordern).
-- No online payment: the customer fills the form, the team calls back to confirm,
-- the box is paid on delivery or at pickup. The admin follows them at /admin/pack-orders.
CREATE TABLE IF NOT EXISTS pack_orders (
    id             UUID          PRIMARY KEY,
    ref            VARCHAR(16)   NOT NULL UNIQUE,
    pack           VARCHAR(40)   NOT NULL,
    quantity       INT           NOT NULL,
    unit_price     NUMERIC(10,2) NOT NULL,
    total          NUMERIC(10,2) NOT NULL,
    customer_name  VARCHAR(120)  NOT NULL,
    phone          VARCHAR(20)   NOT NULL,
    city           VARCHAR(80)   NOT NULL,
    delivery_mode  VARCHAR(16)   NOT NULL,
    address        VARCHAR(400),
    wanted_date    DATE,
    note           VARCHAR(600),
    status         VARCHAR(16)   NOT NULL DEFAULT 'NEW',
    admin_note     VARCHAR(600),
    user_id        UUID          REFERENCES users(id) ON DELETE SET NULL,
    ip_address     VARCHAR(64),
    created_at     TIMESTAMP     NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMP     NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pack_orders_created ON pack_orders (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pack_orders_ip ON pack_orders (ip_address, created_at);
