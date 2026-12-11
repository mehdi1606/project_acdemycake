-- Premium lives: one guest on stage at a time, chosen by the host (like a guest on Instagram Live).
-- The server grants and revokes that person's publish permission through the LiveKit API.
ALTER TABLE live_sessions
    ADD COLUMN stage_guest_id UUID REFERENCES users(id) ON DELETE SET NULL;
