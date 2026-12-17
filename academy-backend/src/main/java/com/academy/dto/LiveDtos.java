package com.academy.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

/** Request and response shapes for premium live sessions. */
public final class LiveDtos {
    private LiveDtos() {}

    /** One live as a member sees it. Times come from the server clock. */
    public record LiveCard(
            UUID id, String title, String titleAr, String description, String descriptionAr, String coverUrl,
            UUID hostId, String hostName, String hostAvatar,
            Instant startAt, Instant endAt, String status,
            /** EVERYONE, or STAFF for a test live (only staff ever receive those). */
            String audience,
            int capacity, long registered, long seatsLeft,
            /** This member holds a seat. */
            @JsonProperty("isRegistered") boolean isRegistered,
            /** The signed-in person hosts this live. */
            @JsonProperty("isHost") boolean isHost,
            /** From this moment the join button works (the server still checks). */
            Instant joinOpensAt,
            /** The member the host brought on stage, or null. */
            UUID stageGuestId,
            /** Questions sent for this live (the host prepares them before it starts). */
            long questions) {}

    /** The members' page: who is asking, and the lives. */
    public record LivesPage(
            Instant serverNow, boolean premium, boolean staff,
            List<LiveCard> upcoming, List<LiveCard> past) {}

    /** What the browser needs to connect to the LiveKit room. Issued only by the server. */
    public record JoinInfo(
            String url, String token, String roomName,
            /** HOST (camera + microphone), STAFF (moderator, watch only) or VIEWER. */
            String role, Instant expiresAt, LiveCard live) {}

    /** Admin create / edit. */
    public record LiveRequest(
            String title, String titleAr, String description, String descriptionAr, String coverUrl,
            UUID hostId, Instant startAt, Instant endAt, Integer capacity,
            /** EVERYONE (default) or STAFF (test live). */
            String audience) {}

    public record StatusRequest(String status) {}

    /** One live in the admin list. */
    public record AdminLive(
            UUID id, String title, String titleAr, String description, String descriptionAr, String coverUrl,
            UUID hostId, String hostName,
            Instant startAt, Instant endAt, String status, String audience,
            int capacity, long registered, long joined,
            Instant announcedAt, Instant reminderSentAt, Instant wentLiveAt, Instant endedAt) {}

    public record AdminRegistrant(
            UUID userId, String userName, String userEmail, String userPhone,
            LocalDateTime registeredAt, Instant firstJoinedAt, boolean premiumNow) {}

    /** A person who can host (instructors and admins). */
    public record HostOption(UUID id, String name, String role, String avatarUrl) {}

    /** Limits the admin form shows. */
    public record LiveConfig(int maxCapacity, int defaultCapacity, boolean streamingConfigured) {}

    /** A question for the chef, sent before (or during) the live. */
    /** images: addresses returned by the question photo upload (up to 3). */
    public record QuestionRequest(String text, List<String> images) {}
    public record AnsweredRequest(boolean answered) {}

    public record LiveQuestion(long id, String name, String avatarUrl, String text, List<String> images, boolean answered,
                               @JsonProperty("isMine") boolean isMine, Instant at) {}

    /**
     * The questions of one live: the host and staff see them all; everyone else sees their own
     * and whether they may still ask.
     */
    public record QuestionsView(boolean canAsk, boolean canSeeAll, int maxPerPerson, int maxLength, int maxImages,
                                long total, List<LiveQuestion> questions) {}

    /** One chat line, as sent by the browser (the id lets everyone drop a line they already have). */
    public record ChatRequest(String clientId, String kind, String text) {}

    /** One chat line from the server's copy of the live chat. */
    public record ChatLine(String clientId, String name, String text, boolean question,
                           boolean fromHost, boolean mine, Instant at) {}
}
