package com.academy.service.impl;

import com.academy.entity.LiveRegistration;
import com.academy.entity.LiveSession;
import com.academy.entity.User;
import com.academy.entity.enums.NotificationType;
import com.academy.repository.LiveRegistrationRepository;
import com.academy.repository.LiveSessionRepository;
import com.academy.repository.UserRepository;
import com.academy.service.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

/**
 * Live notices, each sent once (in English and Arabic, bell + phone):
 *  - a new live is announced to every member with an active membership, a few minutes after
 *    the admin last edited it (so a quick typo fix is not announced twice);
 *  - registrants get a reminder one hour before the start;
 *  - lives left open long after their end are closed.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class LiveNoticeJob {

    private static final Duration REMINDER_BEFORE = Duration.ofMinutes(60);
    private static final Duration ANNOUNCE_QUIET = Duration.ofMinutes(5);
    private static final ZoneId MOROCCO = ZoneId.of("Africa/Casablanca");
    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final LiveSessionRepository sessions;
    private final LiveRegistrationRepository registrations;
    private final UserRepository users;
    private final NotificationService notifications;
    private final JdbcTemplate jdbc;

    @Scheduled(initialDelay = 60_000, fixedDelay = 60_000)
    @Transactional
    public void run() {
        Instant now = Instant.now();
        try {
            announce(now);
        } catch (Exception e) {
            log.warn("Live announcements: {}", e.getMessage());
        }
        try {
            remind(now);
        } catch (Exception e) {
            log.warn("Live reminders: {}", e.getMessage());
        }
        try {
            for (LiveSession s : sessions.findOverdue(now.minus(Duration.ofHours(2)))) {
                s.setStatus(LiveSession.ENDED);
                if (s.getEndedAt() == null) s.setEndedAt(s.getEndAt());
                sessions.save(s);
            }
        } catch (Exception e) {
            log.warn("Closing overdue lives: {}", e.getMessage());
        }
    }

    private void announce(Instant now) {
        LocalDateTime quietSince = LocalDateTime.now().minus(ANNOUNCE_QUIET);
        List<User> members = null;
        for (LiveSession s : sessions.findNeedingAnnouncement(now)) {
            LocalDateTime edited = s.getUpdatedAt() != null ? s.getUpdatedAt() : s.getCreatedAt();
            if (edited != null && edited.isAfter(quietSince)) continue;
            s.setAnnouncedAt(now);
            sessions.save(s);
            if (members == null) members = premiumMembers();
            String when = WHEN.format(s.getStartAt().atZone(MOROCCO));
            String host = LiveSessionService.displayName(s.getHost());
            for (User u : members) {
                notifications.notify(u,
                        "New live with " + host + ": " + s.getTitle(),
                        when + " (Morocco time). Places are limited: book your seat.",
                        "بث مباشر جديد مع " + host + ": " + LiveSessionService.arTitle(s),
                        when + " (بتوقيت المغرب). المقاعد محدودة: احجز مقعدك.",
                        NotificationType.SYSTEM, "/lives", "live-announce-" + s.getId(), true);
            }
            log.info("Live {}: announced to {} members", s.getId(), members.size());
        }
    }

    private void remind(Instant now) {
        for (LiveSession s : sessions.findNeedingReminder(now, now.plus(REMINDER_BEFORE))) {
            s.setReminderSentAt(now);
            sessions.save(s);
            String when = WHEN.format(s.getStartAt().atZone(MOROCCO));
            for (LiveRegistration r : registrations.findAllWithUser(s.getId())) {
                notifications.notify(r.getUser(),
                        "Starting soon: " + s.getTitle(),
                        "Your live starts at " + when + " (Morocco time). The room opens 15 minutes before.",
                        "قريبا: " + LiveSessionService.arTitle(s),
                        "البث المباشر يبدأ على " + when + " (بتوقيت المغرب). الغرفة تفتح قبل 15 دقيقة.",
                        NotificationType.SYSTEM, "/lives/" + s.getId() + "/watch",
                        "live-reminder-" + s.getId() + "-" + s.getStartAt().getEpochSecond(), true);
            }
            User host = s.getHost();
            notifications.notify(host,
                    "You are live soon: " + s.getTitle(),
                    "Your studio opens now. Test your camera and sound, then press Go live at " + when + ".",
                    "بثك المباشر قريب: " + LiveSessionService.arTitle(s),
                    "الاستوديو مفتوح الآن. جرب الكاميرا والصوت، ثم اضغط على بدء البث على " + when + ".",
                    NotificationType.SYSTEM, "/lives/" + s.getId() + "/watch",
                    "live-host-reminder-" + s.getId() + "-" + s.getStartAt().getEpochSecond(), true);
        }
    }

    private List<User> premiumMembers() {
        List<UUID> ids = jdbc.queryForList(
                "SELECT id FROM users WHERE subscription_status = 'ACTIVE' AND subscription_end_date > now()"
                        + " AND NOT is_deleted AND NOT is_banned AND role = 'STUDENT'", UUID.class);
        return users.findAllById(ids);
    }
}
