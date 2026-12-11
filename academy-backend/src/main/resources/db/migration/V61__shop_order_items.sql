-- Boutique basket: one order can hold several products of the same brand.
-- items = the order's lines [{productId, name, reference, unitPrice, quantity, total}],
-- NULL for a one-product order (product_id / unit_price / quantity describe it as before).
-- product_name then holds a readable summary, e.g. "Wafer Paper · 0.3 mm × 2 + Cake Paper × 1".
ALTER TABLE shop_orders ADD COLUMN IF NOT EXISTS items JSONB;
