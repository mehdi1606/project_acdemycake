package com.academy.service.impl;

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
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * "We are live" notice (bell + phone, English and Arabic), sent once when the host presses Go live.
 * A live for everyone: every member with an active membership (and anyone registered).
 * A test live: instructors and admins only; members are never told.
 * Runs in the background so the host's button answers at once.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class LiveBroadcastNotifier {

    private final LiveSessionRepository sessions;
    private final LiveRegistrationRepository registrations;
    private final UserRepository users;
    private final NotificationService notifications;
    private final JdbcTemplate jdbc;

    @Async
    @Transactional
    public void liveStarted(UUID sessionId) {
        try {
            LiveSession s = sessions.findById(sessionId).orElse(null);
            if (s == null) return;
            UUID hostId = s.getHost().getId();
            Set<UUID> ids = new LinkedHashSet<>();
            if (s.isStaffOnly()) {
                ids.addAll(jdbc.queryForList(
                        "SELECT id FROM users WHERE role IN ('ADMIN', 'INSTRUCTOR') AND NOT is_deleted AND NOT is_banned",
                        UUID.class));
            } else {
                ids.addAll(jdbc.queryForList(
                        "SELECT id FROM users WHERE subscription_status = 'ACTIVE' AND subscription_end_date > now()"
                                + " AND NOT is_deleted AND NOT is_banned AND role = 'STUDENT'", UUID.class));
            }
            registrations.findAllWithUser(sessionId).forEach(r -> ids.add(r.getUser().getId()));
            ids.remove(hostId);

            String host = LiveSessionService.displayName(s.getHost());
            String link = "/lives/" + sessionId + "/watch";
            String test = s.isStaffOnly() ? "[TEST] " : "";
            String testAr = s.isStaffOnly() ? "[تجربة] " : "";
            List<User> people = users.findAllById(ids);
            for (User u : people) {
                notifications.notify(u,
                        test + "We are live: " + s.getTitle(),
                        host + " has started the live. Join now.",
                        testAr + "البث المباشر بدأ: " + LiveSessionService.arTitle(s),
                        host + " بدأ البث المباشر. انضموا الآن.",
                        NotificationType.SYSTEM, link, "live-now-" + sessionId, true);
            }
            log.info("Live {} started: {} people told", sessionId, people.size());
        } catch (Exception e) {
            log.warn("Live {} start notice: {}", sessionId, e.getMessage());
        }
    }
}
