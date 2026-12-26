package com.academy.repository;

import com.academy.entity.User;
import com.academy.entity.enums.SubscriptionStatus;
import com.academy.entity.enums.UserRole;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserRepository extends JpaRepository<User, UUID> {

    /** Row lock on a user — serialises money operations such as payout requests. */
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM User u WHERE u.id = :id")
    Optional<User> findByIdForUpdate(@Param("id") UUID id);

    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);

    boolean existsByEmailIgnoreCase(String email);

    Optional<User> findByEmailVerificationToken(String token);

    Optional<User> findByPasswordResetToken(String token);

    List<User> findByRole(UserRole role);

    Page<User> findByRole(UserRole role, Pageable pageable);

    // ── Admin user-management listings: exclude soft-deleted users ─────────────
    Page<User> findByIsDeletedFalse(Pageable pageable);

    Page<User> findByRoleAndIsDeletedFalse(UserRole role, Pageable pageable);

    List<User> findByIsDeletedFalse();

    List<User> findByRoleAndIsDeletedFalse(UserRole role);

    long countByIsDeletedFalse();

    @Query("SELECT u FROM User u WHERE u.subscriptionStatus = :status AND u.subscriptionEndDate < :date")
    List<User> findExpiredSubscriptions(
            @Param("status") SubscriptionStatus status,
            @Param("date") LocalDateTime date
    );

    @Query("SELECT u FROM User u WHERE u.subscriptionStatus = 'ACTIVE' AND u.subscriptionEndDate BETWEEN :start AND :end")
    List<User> findSubscriptionsExpiringBetween(
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end
    );

    @Modifying
    @Query("UPDATE User u SET u.subscriptionStatus = :status WHERE u.id = :userId")
    void updateSubscriptionStatus(@Param("userId") UUID userId, @Param("status") SubscriptionStatus status);

    @Query("SELECT u FROM User u WHERE u.isDeleted = false AND " +
            "(LOWER(u.fullName) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
            "LOWER(u.email) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<User> searchUsers(@Param("search") String search, Pageable pageable);

    @Query("SELECT u FROM User u WHERE u.role = :role AND u.isDeleted = false AND " +
            "(LOWER(u.fullName) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
            "LOWER(u.email) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<User> searchUsersByRole(@Param("role") UserRole role, @Param("search") String search, Pageable pageable);

    @Query("SELECT COUNT(u) FROM User u WHERE u.role = :role AND u.isDeleted = false")
    long countByRole(@Param("role") UserRole role);

    @Query("SELECT COUNT(u) FROM User u WHERE u.subscriptionStatus = 'ACTIVE' AND u.isDeleted = false")
    long countActiveSubscriptions();

    @Query("SELECT COUNT(u) FROM User u WHERE u.createdAt >= :since AND u.isDeleted = false")
    long countNewUsersSince(@Param("since") LocalDateTime since);

    /** Sign-up timestamps since a date (non-deleted users) - bucketed per day for the analytics chart. */
    @Query("SELECT u.createdAt FROM User u WHERE u.createdAt >= :since AND u.isDeleted = false")
    List<LocalDateTime> findCreatedAtSince(@Param("since") LocalDateTime since);
}
