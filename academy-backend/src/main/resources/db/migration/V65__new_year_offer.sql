-- New Year offer 2026: the Annual plan costs 1329 MAD (-30% on 1899) until 31 December 2026
-- (Morocco, UTC+1). From 1 January 2027 the normal Annual price becomes 2299 MAD.
INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES
  ('promo.id',           'newyear-2026',              now()),
  ('promo.theme',        'newyear',                   now()),
  ('promo.yearly_price', '1329',                      now()),
  ('promo.starts_at',    '2026-12-17T00:00:00+01:00', now()),
  ('promo.ends_at',      '2027-01-01T00:00:00+01:00', now()),
  ('subscription.yearly_price_next',    '2299',                      now()),
  ('subscription.yearly_price_next_at', '2027-01-01T00:00:00+01:00', now())
ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = now();

-- The offer price applies by itself, so the SARALOWE30 code is switched off (it would give
-- 30% off the new 2299 price after 31 December).
UPDATE coupons SET is_active = false WHERE code = 'SARALOWE30';
