package com.academy.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * One vote for one cake, from an account (student 1 point, staff 10) or from a guest who gave a
 * name and email (1 point). Points are fixed when cast. Votes are final: each person (account,
 * guest device, guest email) may cast {@link Challenge#getVotesPerPerson()} of them per challenge,
 * enforced by the database trigger {@code trg_challenge_vote_allowance}.
 */
@Entity
@Table(name = "challenge_votes")
@Getter
@Setter
@NoArgsConstructor
public class ChallengeVote extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "entry_id", nullable = false)
    private ChallengeEntry entry;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "voter_id")
    private User voter;

    @Column(name = "points", nullable = false)
    private Integer points;

    @Column(name = "voter_role", nullable = false, length = 20)
    private String voterRole;

    /** The challenge of {@link #entry}, copied so a person's votes are counted with one index lookup. */
    @Column(name = "challenge_id", nullable = false)
    private java.util.UUID challengeId;

    /** Legacy raw IP: cleared at startup once hashed into {@link #ipHash}. New votes never set it. */
    @Column(name = "ip_address", length = 64)
    private String ipAddress;

    /** HMAC-SHA256 of the voter's IP with a server secret: a fraud signal, never an identity. */
    @Column(name = "ip_hash", length = 64)
    private String ipHash;

    @Column(name = "guest_first_name", length = 60)
    private String guestFirstName;

    @Column(name = "guest_last_name", length = 60)
    private String guestLastName;

    @Column(name = "guest_email", length = 255)
    private String guestEmail;

    @Column(name = "guest_email_norm", length = 255)
    private String guestEmailNorm;

    /** A guest vote waiting for its email link: not counted yet. */
    @Column(name = "pending", nullable = false)
    private Boolean pending = false;

    @Column(name = "confirm_token_hash", length = 64)
    private String confirmTokenHash;

    @Column(name = "confirm_sent_at")
    private java.time.LocalDateTime confirmSentAt;

    @Column(name = "confirm_expires_at")
    private java.time.LocalDateTime confirmExpiresAt;

    @Column(name = "confirmed_at")
    private java.time.LocalDateTime confirmedAt;

    @Column(name = "user_agent", length = 300)
    private String userAgent;

    /** SHA-256 of the guest's device cookie: one vote per device per cake. */
    @Column(name = "device_hash", length = 64)
    private String deviceHash;

    @Column(name = "voided", nullable = false)
    private Boolean voided = false;

    @Column(name = "voided_reason", length = 300)
    private String voidedReason;
}
