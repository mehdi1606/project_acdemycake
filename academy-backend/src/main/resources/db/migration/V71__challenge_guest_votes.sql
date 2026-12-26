-- Cake challenge: people without an account can vote with their first name, last name and email.
-- A guest vote only counts once its email link is clicked (pending = false), so one person = one
-- real inbox = one vote per cake. Existing account votes are untouched (pending defaults to false).

ALTER TABLE challenge_votes ALTER COLUMN voter_id DROP NOT NULL;

ALTER TABLE challenge_votes
    ADD COLUMN guest_first_name   VARCHAR(60),
    ADD COLUMN guest_last_name    VARCHAR(60),
    ADD COLUMN guest_email        VARCHAR(255),
    -- lower-case, without "+tag" (and without dots for Gmail): the key that stops a second vote
    ADD COLUMN guest_email_norm   VARCHAR(255),
    ADD COLUMN pending            BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN confirm_token_hash VARCHAR(64),
    ADD COLUMN confirm_sent_at    TIMESTAMP,
    ADD COLUMN confirm_expires_at TIMESTAMP,
    ADD COLUMN confirmed_at       TIMESTAMP,
    ADD COLUMN user_agent         VARCHAR(300);

-- Every vote belongs either to an account or to a guest email, never to nobody.
ALTER TABLE challenge_votes
    ADD CONSTRAINT ck_challenge_vote_owner CHECK (voter_id IS NOT NULL OR guest_email_norm IS NOT NULL);

-- One vote per email per cake, enforced by the database.
CREATE UNIQUE INDEX uq_challenge_vote_guest ON challenge_votes (entry_id, guest_email_norm)
    WHERE guest_email_norm IS NOT NULL;
CREATE UNIQUE INDEX uq_challenge_vote_token ON challenge_votes (confirm_token_hash)
    WHERE confirm_token_hash IS NOT NULL;
CREATE INDEX idx_challenge_votes_ip ON challenge_votes (entry_id, ip_address);
