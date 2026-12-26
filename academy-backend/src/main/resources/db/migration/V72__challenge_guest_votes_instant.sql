-- Guest votes now count as soon as the form is sent (no email link any more).
-- A second safeguard besides the email: one vote per device per cake.
ALTER TABLE challenge_votes ADD COLUMN device_hash VARCHAR(64);
CREATE UNIQUE INDEX uq_challenge_vote_device ON challenge_votes (entry_id, device_hash) WHERE device_hash IS NOT NULL;

-- Votes still waiting for their email link: count them, unless the same person already
-- voted for that cake with an account (same email) - then the guest copy is set aside.
UPDATE challenge_votes g SET voided = TRUE, voided_reason = 'Same email already voted with an account'
 WHERE g.pending = TRUE AND g.voter_id IS NULL AND g.voided = FALSE
   AND EXISTS (SELECT 1 FROM challenge_votes a JOIN users u ON u.id = a.voter_id
                WHERE a.entry_id = g.entry_id AND a.voided = FALSE AND lower(u.email) = lower(g.guest_email));

UPDATE challenge_votes SET pending = FALSE, confirmed_at = COALESCE(confirmed_at, created_at)
 WHERE pending = TRUE AND voided = FALSE;
