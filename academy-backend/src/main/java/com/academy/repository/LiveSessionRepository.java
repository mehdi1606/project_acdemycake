package com.academy.repository;

import com.academy.entity.LiveSession;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LiveSessionRepository extends JpaRepository<LiveSession, UUID> {

    /** Row lock (SELECT … FOR UPDATE) so two last-seat registrations are serialised. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM LiveSession s WHERE s.id = :id")
    Optional<LiveSession> findByIdForUpdate(@Param("id") UUID id);

    @Query("SELECT s FROM LiveSession s JOIN FETCH s.host ORDER BY s.startAt DESC")
    List<LiveSession> findAllForAdmin();

    /** Upcoming and running lives (members' page), soonest first. */
    @Query("SELECT s FROM LiveSession s JOIN FETCH s.host WHERE s.status IN ('SCHEDULED', 'LIVE') AND s.endAt > :now ORDER BY s.startAt ASC")
    List<LiveSession> findOpen(@Param("now") Instant now);

    /** Recently finished lives, newest first (members' page "past lives"). */
    @Query("SELECT s FROM LiveSession s JOIN FETCH s.host WHERE (s.status = 'ENDED' OR (s.status <> 'CANCELLED' AND s.endAt <= :now)) AND s.startAt > :since ORDER BY s.startAt DESC")
    List<LiveSession> findPast(@Param("now") Instant now, @Param("since") Instant since);

    @Query("SELECT s FROM LiveSession s JOIN FETCH s.host WHERE s.host.id = :hostId AND s.status IN ('SCHEDULED', 'LIVE') AND s.endAt > :now ORDER BY s.startAt ASC")
    List<LiveSession> findOpenForHost(@Param("hostId") UUID hostId, @Param("now") Instant now);

    /** Lives still scheduled whose reminder has not gone out (job). */
    @Query("SELECT s FROM LiveSession s WHERE s.status = 'SCHEDULED' AND s.reminderSentAt IS NULL AND s.startAt <= :before AND s.startAt > :now")
    List<LiveSession> findNeedingReminder(@Param("now") Instant now, @Param("before") Instant before);

    /** Lives for everyone that were never announced to premium members (job). Test lives are never announced. */
    @Query("SELECT s FROM LiveSession s WHERE s.status = 'SCHEDULED' AND s.audience = 'EVERYONE' AND s.announcedAt IS NULL AND s.startAt > :now")
    List<LiveSession> findNeedingAnnouncement(@Param("now") Instant now);

    /** Lives left running or scheduled long after their end (job closes them). */
    @Query("SELECT s FROM LiveSession s WHERE s.status IN ('SCHEDULED', 'LIVE') AND s.endAt < :cutoff")
    List<LiveSession> findOverdue(@Param("cutoff") Instant cutoff);
}
