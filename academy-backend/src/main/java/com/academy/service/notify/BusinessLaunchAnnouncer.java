package com.academy.service.notify;

import com.academy.entity.enums.NotificationType;
import com.academy.repository.UserRepository;
import com.academy.service.NotificationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** My Business opens: everyone who pre-registered gets it in their bell and on their phone, once. */
@Slf4j
@Component
@RequiredArgsConstructor
public class BusinessLaunchAnnouncer {

    private final NamedParameterJdbcTemplate jdbc;
    private final UserRepository users;
    private final NotificationService notifications;

    @Async
    public void announce() {
        List<UUID> ids = jdbc.queryForList("SELECT user_id FROM business_waitlist WHERE notified_at IS NULL", Map.of(), UUID.class);
        int n = 0;
        for (UUID id : ids) {
            try {
                users.findById(id).ifPresent(u -> notifications.notify(u,
                        "My Business is open", "Your business workspace is ready: costing, pricing, quotations and production. Open it now.",
                        "مشروعي مفتوح الآن", "مساحة مشروعك جاهزة: التكلفة والتسعير وعروض الأسعار والإنتاج. افتحها الآن.",
                        NotificationType.SYSTEM, "/business", "business-launch", true));
                jdbc.update("UPDATE business_waitlist SET notified_at = NOW() WHERE user_id = :u", Map.of("u", id));
                n++;
            } catch (Exception e) {
                log.warn("Could not tell {} that My Business opened: {}", id, e.toString());
            }
        }
        log.info("My Business launch announced to {} pre-registered members", n);
    }
}
