-- Boutique: brands sell their products on the platform. No online payment:
--  COD          the customer orders and pays cash on delivery;
--  RESERVATION  the brand accepts or refuses first, then delivers (cash on delivery).
-- Delivery is 1 to 5 working days after confirmation. Anyone can order without an account.

CREATE TABLE IF NOT EXISTS shop_brands (
    id          UUID PRIMARY KEY,
    name        VARCHAR(120) NOT NULL,
    slug        VARCHAR(140) NOT NULL UNIQUE,
    logo_url    VARCHAR(500),
    tagline     VARCHAR(300),
    email       VARCHAR(255),              -- where new orders are emailed (besides the brand's accounts)
    phone       VARCHAR(40),
    active      BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order  INT NOT NULL DEFAULT 0,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Logins that manage a brand (users with role BRAND).
CREATE TABLE IF NOT EXISTS shop_brand_accounts (
    user_id     UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    brand_id    UUID NOT NULL REFERENCES shop_brands(id) ON DELETE CASCADE,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shop_brand_accounts_brand ON shop_brand_accounts (brand_id);

CREATE TABLE IF NOT EXISTS shop_products (
    id          UUID PRIMARY KEY,
    brand_id    UUID NOT NULL REFERENCES shop_brands(id) ON DELETE CASCADE,
    name        VARCHAR(160) NOT NULL,
    reference   VARCHAR(80),
    description TEXT NOT NULL,
    price       NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    sale_mode   VARCHAR(16) NOT NULL CHECK (sale_mode IN ('COD', 'RESERVATION')),
    images      TEXT NOT NULL DEFAULT '[]',   -- JSON array of 1 to 5 image URLs, first = cover
    active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shop_products_brand ON shop_products (brand_id, active, created_at DESC);

CREATE TABLE IF NOT EXISTS shop_orders (
    id                UUID PRIMARY KEY,
    ref               VARCHAR(20) NOT NULL UNIQUE,
    brand_id          UUID NOT NULL REFERENCES shop_brands(id) ON DELETE CASCADE,
    product_id        UUID REFERENCES shop_products(id) ON DELETE SET NULL,
    product_name      VARCHAR(160) NOT NULL,       -- copied, so the order survives product edits
    product_reference VARCHAR(80),
    unit_price        NUMERIC(10,2) NOT NULL,
    quantity          INT NOT NULL CHECK (quantity BETWEEN 1 AND 99),
    total             NUMERIC(12,2) NOT NULL,
    sale_mode         VARCHAR(16) NOT NULL CHECK (sale_mode IN ('COD', 'RESERVATION')),
    status            VARCHAR(16) NOT NULL DEFAULT 'NEW'
                      CHECK (status IN ('NEW', 'CONFIRMED', 'REFUSED', 'DELIVERED', 'CANCELLED')),
    customer_name     VARCHAR(120) NOT NULL,
    customer_phone    VARCHAR(30) NOT NULL,
    customer_city     VARCHAR(80) NOT NULL,
    customer_address  VARCHAR(400) NOT NULL,
    note              VARCHAR(600),
    source            VARCHAR(10) NOT NULL DEFAULT 'WEB' CHECK (source IN ('WEB', 'MANUAL')),
    user_id           UUID REFERENCES users(id) ON DELETE SET NULL,   -- set when a member ordered
    created_by        UUID REFERENCES users(id) ON DELETE SET NULL,   -- brand/admin who typed a manual order
    ip_address        VARCHAR(64),
    created_at        TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shop_orders_brand ON shop_orders (brand_id, sale_mode, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shop_orders_ip ON shop_orders (ip_address, created_at DESC);

-- Platform switches. The boutique starts on hold (brand boxes + "coming soon") until the brands
-- have added their products and the admin opens it.
INSERT INTO app_settings (setting_key, setting_value) VALUES
    ('platform.maintenance', 'false'),
    ('boutique.on_hold', 'true')
ON CONFLICT (setting_key) DO NOTHING;
