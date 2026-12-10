-- New Year 2027 offer email (Arabic, coupon SARALOWE30) for members without an active membership.
INSERT INTO email_campaigns (key) VALUES ('new-year-offer-2027') ON CONFLICT (key) DO NOTHING;
