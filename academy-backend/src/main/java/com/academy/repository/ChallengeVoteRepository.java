package com.academy.repository;

import com.academy.entity.ChallengeVote;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * A vote counts in the ranking when it is not voided and not pending (pending only exists on old guest
 * votes from the email-link era). Every vote cast, voided or not, uses one of the person's allowance.
 */
public interface ChallengeVoteRepository extends JpaRepository<ChallengeVote, UUID> {
    Optional<ChallengeVote> findByEntryIdAndVoterId(UUID entryId, UUID voterId);

    Optional<ChallengeVote> findByEntryIdAndGuestEmailNorm(UUID entryId, String guestEmailNorm);

    boolean existsByEntryIdAndDeviceHash(UUID entryId, String deviceHash);

    Optional<ChallengeVote> findByConfirmTokenHash(String confirmTokenHash);

    @EntityGraph(attributePaths = "voter")
    List<ChallengeVote> findByEntryIdOrderByCreatedAtDesc(UUID entryId);

    /** Rows of [entryId, points, voters] for every counted vote in a challenge. */
    @Query("select v.entry.id, coalesce(sum(v.points), 0), count(v) from ChallengeVote v " +
           "where v.entry.challenge.id = :challengeId and v.voided = false and v.pending = false group by v.entry.id")
    List<Object[]> tally(@Param("challengeId") UUID challengeId);

    @Query("select count(v) from ChallengeVote v where v.entry.challenge.id = :challengeId and v.voided = false and v.pending = false")
    long countVotes(@Param("challengeId") UUID challengeId);

    /** Different people who voted: accounts plus guest emails. */
    @Query(value = "select count(distinct coalesce(cast(v.voter_id as varchar), 'g:' || v.guest_email_norm)) " +
                   "from challenge_votes v join challenge_entries e on e.id = v.entry_id " +
                   "where e.challenge_id = :challengeId and v.voided = false and v.pending = false", nativeQuery = true)
    long countVoters(@Param("challengeId") UUID challengeId);

    @Query("select v.entry.id from ChallengeVote v " +
           "where v.voter.id = :voterId and v.entry.challenge.id = :challengeId and v.voided = false")
    List<UUID> votedEntryIds(@Param("voterId") UUID voterId, @Param("challengeId") UUID challengeId);

    // ── the 3-votes-per-person allowance ──────────────────────────────────────

    /**
     * Locks one person key ("d:&lt;device&gt;", "e:&lt;email&gt;" or "u:&lt;user&gt;", prefixed with the challenge id)
     * until the transaction ends: the same lock the database trigger takes, so two requests for the
     * same person are counted one after the other.
     */
    @Query(value = "select count(*) from (select pg_advisory_xact_lock(hashtextextended(:key, 0))) l", nativeQuery = true)
    long lockPerson(@Param("key") String key);

    /** Votes cast by an account in a challenge, voided ones included (votes are final). */
    long countByChallengeIdAndVoterId(UUID challengeId, UUID voterId);

    /** Votes cast from a guest device in a challenge, voided ones included. */
    long countByChallengeIdAndDeviceHash(UUID challengeId, String deviceHash);

    /** Votes cast with a guest email in a challenge, voided ones included. */
    long countByChallengeIdAndGuestEmailNorm(UUID challengeId, String guestEmailNorm);

    @Query("select v.entry.id from ChallengeVote v " +
           "where v.challengeId = :challengeId and v.deviceHash = :deviceHash and v.voided = false")
    List<UUID> votedEntryIdsByDevice(@Param("challengeId") UUID challengeId, @Param("deviceHash") String deviceHash);

    @Query("select v.entry.id from ChallengeVote v " +
           "where v.challengeId = :challengeId and v.guestEmailNorm = :emailNorm and v.voided = false")
    List<UUID> votedEntryIdsByEmail(@Param("challengeId") UUID challengeId, @Param("emailNorm") String emailNorm);

    // ── fraud signals from the hashed IP (never used alone to refuse a vote) ───

    /** Votes sent from one connection since a moment (any challenge, accounts and guests). */
    long countByIpHashAndCreatedAtAfter(String ipHash, java.time.LocalDateTime since);

    /** Different people (guest devices and accounts) who voted from one connection since a moment. */
    @Query(value = "select count(distinct coalesce(device_hash, cast(voter_id as varchar))) from challenge_votes " +
                   "where ip_hash = :ipHash and created_at > :since", nativeQuery = true)
    long countPeopleFromIpSince(@Param("ipHash") String ipHash, @Param("since") java.time.LocalDateTime since);

    /** Votes one cake received from one connection. */
    long countByEntryIdAndIpHash(UUID entryId, String ipHash);
}
