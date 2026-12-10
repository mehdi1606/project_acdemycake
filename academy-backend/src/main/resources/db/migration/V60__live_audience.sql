-- Premium lives: audience (EVERYONE = members with an active membership, STAFF = a test live
-- that only instructors and admins see, book and join), and the 300-seat hard cap.
ALTER TABLE live_sessions
    ADD COLUMN audience VARCHAR(20) NOT NULL DEFAULT 'EVERYONE';

ALTER TABLE live_sessions
    ADD CONSTRAINT ck_live_sessions_audience CHECK (audience IN ('EVERYONE', 'STAFF'));

-- Lives still to come keep their seats but never above the new cap.
UPDATE live_sessions SET capacity = 300
 WHERE capacity > 300 AND status IN ('SCHEDULED', 'LIVE');
