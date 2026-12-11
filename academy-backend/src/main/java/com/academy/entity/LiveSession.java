package com.academy.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/** A premium live session streamed with LiveKit, hosted by one instructor. */
@Entity
@Table(name = "live_sessions")
@Getter
@Setter
@NoArgsConstructor
public class LiveSession extends BaseEntity {

    public static final String SCHEDULED = "SCHEDULED";
    public static final String LIVE = "LIVE";
    public static final String ENDED = "ENDED";
    public static final String CANCELLED = "CANCELLED";

    /** Members with an active membership. */
    public static final String AUDIENCE_EVERYONE = "EVERYONE";
    /** A test live: only instructors and admins see, book and join it; members are never told. */
    public static final String AUDIENCE_STAFF = "STAFF";

    @Column(nullable = false, length = 200)
    private String title;

    @Column(name = "title_ar", length = 200)
    private String titleAr;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "description_ar", columnDefinition = "TEXT")
    private String descriptionAr;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "host_id", nullable = false)
    private User host;

    @Column(name = "start_at", nullable = false)
    private Instant startAt;

    @Column(name = "end_at", nullable = false)
    private Instant endAt;

    @Column(nullable = false)
    private Integer capacity = 300;

    @Column(nullable = false, length = 20)
    private String status = SCHEDULED;

    /** LiveKit room name; never changes once created. */
    @Column(name = "room_name", nullable = false, unique = true, length = 80)
    private String roomName;

    @Column(nullable = false, length = 20)
    private String audience = AUDIENCE_EVERYONE;

    @Column(name = "cover_url", length = 500)
    private String coverUrl;

    @Column(name = "announced_at")
    private Instant announcedAt;

    @Column(name = "reminder_sent_at")
    private Instant reminderSentAt;

    @Column(name = "live_notified_at")
    private Instant liveNotifiedAt;

    @Column(name = "went_live_at")
    private Instant wentLiveAt;

    @Column(name = "ended_at")
    private Instant endedAt;

    /** The one member the host brought on stage (may publish camera and microphone), or null. */
    @Column(name = "stage_guest_id")
    private java.util.UUID stageGuestId;

    public boolean isStaffOnly() {
        return AUDIENCE_STAFF.equals(audience);
    }

    /** Finished or cancelled: nobody can register or join any more. */
    public boolean isClosed() {
        return ENDED.equals(status) || CANCELLED.equals(status);
    }
}
