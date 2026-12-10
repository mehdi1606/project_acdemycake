-- Product options (e.g. sizes or thicknesses), each with its own price:
-- [{"label": "0.3 mm", "price": 340}, ...]. Empty means the product has one price.
ALTER TABLE shop_products ADD COLUMN IF NOT EXISTS options TEXT NOT NULL DEFAULT '[]';
