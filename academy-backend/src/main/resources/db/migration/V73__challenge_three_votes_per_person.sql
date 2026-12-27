-- Cake challenge: every person gets 3 votes per challenge (at most one per cake), with or without
-- an account. A person is an account (voter_id), or for guests a device (device_hash = SHA-256 of
-- the server's HttpOnly cookie) and the email they type (guest_email_norm). Each of these keys
-- gets the allowance on its own, so a guest can't get more votes by changing only one of them.
-- Votes are final: every vote ever cast for the challenge counts against the allowance, including
-- votes the academy later voids.

-- 1. The allowance, per challenge (3 for the New Year Cake Challenge).
ALTER TABLE challenges ADD COLUMN votes_per_person INTEGER NOT NULL DEFAULT 3;
ALTER TABLE challenges ADD CONSTRAINT ck_challenges_votes_per_person CHECK (votes_per_person BETWEEN 1 AND 50);

-- 2. Each vote records its challenge, so a person's votes are counted with one index lookup.
ALTER TABLE challenge_votes ADD COLUMN challenge_id UUID;
UPDATE challenge_votes v SET challenge_id = e.challenge_id FROM challenge_entries e WHERE e.id = v.entry_id;
ALTER TABLE challenge_votes ALTER COLUMN challenge_id SET NOT NULL;
ALTER TABLE challenge_votes ADD CONSTRAINT fk_challenge_votes_challenge
    FOREIGN KEY (challenge_id) REFERENCES challenges(id) ON DELETE CASCADE;

CREATE INDEX idx_challenge_votes_person_user   ON challenge_votes (challenge_id, voter_id)         WHERE voter_id IS NOT NULL;
CREATE INDEX idx_challenge_votes_person_device ON challenge_votes (challenge_id, device_hash)      WHERE device_hash IS NOT NULL;
CREATE INDEX idx_challenge_votes_person_email  ON challenge_votes (challenge_id, guest_email_norm) WHERE guest_email_norm IS NOT NULL;

-- 3. IP addresses are kept only as a keyed hash (HMAC-SHA256 with a server secret), used as a
--    fraud signal, never as an identity. Existing rows are hashed at the next start by
--    ChallengeVoteIpHasher, which then clears ip_address.
ALTER TABLE challenge_votes ADD COLUMN ip_hash VARCHAR(64);
CREATE INDEX idx_challenge_votes_ip_hash ON challenge_votes (ip_hash, created_at) WHERE ip_hash IS NOT NULL;

-- 4. Votes cast before this rule: each person keeps their first 3 (by time). Later ones stay in
--    the table, set aside with a reason, so the history is preserved but no longer counted.
WITH ranked AS (
    SELECT id, row_number() OVER (
               PARTITION BY challenge_id,
                            COALESCE('u:' || voter_id::text, 'd:' || device_hash, 'e:' || guest_email_norm)
               ORDER BY created_at, id) AS rn
      FROM challenge_votes)
UPDATE challenge_votes v
   SET voided = TRUE, voided_reason = 'Over the 3-vote limit: only the first 3 votes of each person count', updated_at = now()
  FROM ranked r
 WHERE r.id = v.id AND r.rn > 3 AND v.voided = FALSE;

-- The same guest email used from several devices is one person too.
WITH ranked AS (
    SELECT id, row_number() OVER (PARTITION BY challenge_id, guest_email_norm ORDER BY created_at, id) AS rn
      FROM challenge_votes
     WHERE voter_id IS NULL AND guest_email_norm IS NOT NULL)
UPDATE challenge_votes v
   SET voided = TRUE, voided_reason = 'Over the 3-vote limit: only the first 3 votes of each person count', updated_at = now()
  FROM ranked r
 WHERE r.id = v.id AND r.rn > 3 AND v.voided = FALSE;

-- 5. The database itself refuses a vote beyond the allowance. Each key of the new vote is locked
--    (transaction-scoped advisory lock, always in the order device, email, user) before counting,
--    so simultaneous requests for the same person are counted one after the other and can never
--    add up to more than the allowance. ChallengeService takes the same locks first, in the same
--    order, to give a clear message; this trigger is the guarantee.
CREATE OR REPLACE FUNCTION challenge_vote_allowance() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    allowance INTEGER;
    used      INTEGER;
    k         TEXT;
BEGIN
    SELECT votes_per_person INTO allowance FROM challenges WHERE id = NEW.challenge_id;

    FOR k IN SELECT key FROM unnest(ARRAY[
                 CASE WHEN NEW.device_hash      IS NOT NULL THEN 'd:' || NEW.device_hash END,
                 CASE WHEN NEW.guest_email_norm IS NOT NULL THEN 'e:' || NEW.guest_email_norm END,
                 CASE WHEN NEW.voter_id         IS NOT NULL THEN 'u:' || NEW.voter_id::text END
             ]) WITH ORDINALITY AS t(key, ord)
             WHERE key IS NOT NULL ORDER BY ord
    LOOP
        PERFORM pg_advisory_xact_lock(hashtextextended(NEW.challenge_id::text || '|' || k, 0));
    END LOOP;

    IF NEW.device_hash IS NOT NULL THEN
        SELECT count(*) INTO used FROM challenge_votes
         WHERE challenge_id = NEW.challenge_id AND device_hash = NEW.device_hash;
        IF used >= allowance THEN
            RAISE EXCEPTION 'vote allowance used up for this device' USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_challenge_vote_allowance';
        END IF;
    END IF;
    IF NEW.guest_email_norm IS NOT NULL THEN
        SELECT count(*) INTO used FROM challenge_votes
         WHERE challenge_id = NEW.challenge_id AND guest_email_norm = NEW.guest_email_norm;
        IF used >= allowance THEN
            RAISE EXCEPTION 'vote allowance used up for this email' USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_challenge_vote_allowance';
        END IF;
    END IF;
    IF NEW.voter_id IS NOT NULL THEN
        SELECT count(*) INTO used FROM challenge_votes
         WHERE challenge_id = NEW.challenge_id AND voter_id = NEW.voter_id;
        IF used >= allowance THEN
            RAISE EXCEPTION 'vote allowance used up for this account' USING ERRCODE = 'check_violation', CONSTRAINT = 'ck_challenge_vote_allowance';
        END IF;
    END IF;
    RETURN NEW;
END
$$;

CREATE TRIGGER trg_challenge_vote_allowance
    BEFORE INSERT ON challenge_votes
    FOR EACH ROW EXECUTE FUNCTION challenge_vote_allowance();
