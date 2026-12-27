package com.academy.dto;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/** Request and response shapes for the cake challenge. */
public final class ChallengeDtos {
    private ChallengeDtos() {}

    /** Public summary: dates, phase (decided by the server clock) and counters. */
    public record ChallengeView(
            String slug, String phase, Instant serverNow,
            Instant submissionsOpenAt, Instant submissionsCloseAt,
            Instant votingOpenAt, Instant votingCloseAt, Instant resultsAt, Instant bannerUntil,
            int minPhotos, int maxPhotos, int minVoters,
            /** Votes each person may cast in this challenge (one per cake). */
            int votesPerPerson,
            long registrations, long approvedEntries, long totalVotes, long voters) {}

    /** An approved cake in the public gallery, with its live score. */
    public record EntryCard(
            UUID id, String title, String description, List<String> photos,
            String authorName, String authorAvatar,
            long points, long voters, int rank, boolean eligible, LocalDateTime approvedAt,
            /** Opens the author's member profile. */
            UUID authorId) {}

    /** What the signed-in person can do and what they have done. */
    public record MyStatus(
            boolean registered, boolean emailVerified, String role, boolean canEnter,
            MyEntry entry, List<UUID> votedEntryIds,
            /** Votes already cast in this challenge (final) and the allowance: shows "2/3". */
            int votesUsed, int votesLimit) {}

    public record MyEntry(
            UUID id, String title, String description, List<String> photos,
            boolean certified, boolean publicationConsent,
            String status, String adminNote, LocalDateTime updatedAt) {}

    public record SaveEntryRequest(
            String title, String description, List<String> photos,
            Boolean certified, Boolean publicationConsent) {}

    public record StatusRequest(String status, String note) {}

    public record VoidRequest(Boolean voided, String reason) {}

    /** Admin view of a registered member, with or without an entry yet. */
    public record AdminRegistration(
            UUID userId, String userName, String userEmail, String userPhone, String avatarUrl,
            LocalDateTime registeredAt, String entryStatus, int photos) {}

    /** Admin view of an entry, any status. */
    public record AdminEntry(
            UUID id, String title, String description, List<String> photos,
            boolean certified, boolean publicationConsent,
            String status, String adminNote, LocalDateTime createdAt, LocalDateTime updatedAt,
            UUID userId, String userName, String userEmail, LocalDateTime userCreatedAt,
            long points, long voters, int rank, long flaggedVotes) {}

    /** Admin view of one vote, with the signals that help spot fake accounts. */
    public record AdminVote(
            UUID id, String voterName, String voterEmail, String voterRole, int points,
            LocalDateTime accountCreatedAt, boolean newAccount, boolean emailVerified,
            String ipAddress, long sameIpVotes, boolean voided, String voidedReason,
            LocalDateTime createdAt,
            /** A guest vote whose email link was not clicked yet (not counted). */
            boolean pending) {}

    /**
     * A vote from someone without an account. {@code website} is a hidden field only bots fill.
     * {@code challengeToken}/{@code challengeSolution}: the proof-of-work answer, when the server asked for one.
     */
    public record GuestVoteRequest(String firstName, String lastName, String email, String website,
                                   String challengeToken, String challengeSolution) {}

    /** An account's vote; the body is optional and only carries a proof-of-work answer when one was asked. */
    public record VoteRequest(String challengeToken, String challengeSolution) {}

    /**
     * The result of a vote or of a status check, for accounts and guests alike.
     * status: VOTED, ALREADY_VOTED (a repeated request, nothing changed), STATUS (no vote sent), or
     * CHALLENGE (nothing counted yet: solve {@code challengeToken} at {@code challengeDifficulty} bits and send again).
     */
    public record VoteResult(String status, List<UUID> votedEntryIds, int votesUsed, int votesLimit,
                             /** Guests: the email the vote was recorded with, masked. */
                             String email,
                             String challengeToken, Integer challengeDifficulty) {}

    public record ConfirmVoteRequest(String token) {}
}
