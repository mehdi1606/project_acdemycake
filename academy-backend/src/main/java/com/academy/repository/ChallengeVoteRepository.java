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
 * A vote counts when it is not voided and not pending (a guest vote whose email link was not clicked yet).
 * Account votes are never pending.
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

    /** Guest votes (counted or waiting) already sent for this cake from one connection. */
    @Query("select count(v) from ChallengeVote v where v.entry.id = :entryId and v.ipAddress = :ip " +
           "and v.voter is null and v.voided = false")
    long countGuestVotesFromIp(@Param("entryId") UUID entryId, @Param("ip") String ip);

    /** Guest vote requests from one connection since a moment (any cake), to slow down scripts. */
    @Query("select count(v) from ChallengeVote v where v.ipAddress = :ip and v.voter is null " +
           "and v.createdAt > :since")
    long countGuestRequestsFromIpSince(@Param("ip") String ip, @Param("since") java.time.LocalDateTime since);
}
