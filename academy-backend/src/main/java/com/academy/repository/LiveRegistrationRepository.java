package com.academy.repository;

import com.academy.entity.LiveRegistration;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LiveRegistrationRepository extends JpaRepository<LiveRegistration, UUID> {

    long countBySessionId(UUID sessionId);

    long countBySessionIdAndFirstJoinedAtIsNotNull(UUID sessionId);

    boolean existsBySessionIdAndUserId(UUID sessionId, UUID userId);

    Optional<LiveRegistration> findBySessionIdAndUserId(UUID sessionId, UUID userId);

    /** Everyone registered, oldest first, with the member loaded. */
    @Query("SELECT r FROM LiveRegistration r JOIN FETCH r.user WHERE r.session.id = :sessionId ORDER BY r.createdAt ASC")
    List<LiveRegistration> findAllWithUser(@Param("sessionId") UUID sessionId);

    /** Ids of the sessions (among the given ones) this member registered for. */
    @Query("SELECT r.session.id FROM LiveRegistration r WHERE r.user.id = :userId AND r.session.id IN :sessionIds")
    List<UUID> findRegisteredSessionIds(@Param("userId") UUID userId, @Param("sessionIds") Collection<UUID> sessionIds);

    /** Seat counts for several sessions at once: rows of [sessionId, count]. */
    @Query("SELECT r.session.id, COUNT(r) FROM LiveRegistration r WHERE r.session.id IN :sessionIds GROUP BY r.session.id")
    List<Object[]> countBySessionIds(@Param("sessionIds") Collection<UUID> sessionIds);
}
