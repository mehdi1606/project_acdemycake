package com.academy.service.push;

import com.academy.exception.BadRequestException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.*;

/**
 * The official "Academy updates" shown to everyone at the top of the community.
 * Publishing one can also send it as a notification to every phone/computer that allowed it.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AcademyUpdateService {

    private final NamedParameterJdbcTemplate jdbc;
    private final WebPushService push;
    private final PushDispatcher dispatcher;

    public record Update(UUID id, String title, String body, String titleAr, String bodyAr, String linkUrl,
                         LocalDateTime createdAt, int pushSent, int pushFailed) {}

    public record Draft(String title, String body, String titleAr, String bodyAr, String linkUrl, Boolean sendNotification) {}

    public List<Update> latest(int limit) {
        return jdbc.query("SELECT * FROM academy_updates ORDER BY created_at DESC LIMIT :n",
                new MapSqlParameterSource("n", Math.max(1, Math.min(limit, 50))), (rs, i) -> new Update(
                        (UUID) rs.getObject("id"), rs.getString("title"), rs.getString("body"),
                        rs.getString("title_ar"), rs.getString("body_ar"), rs.getString("link_url"),
                        rs.getTimestamp("created_at").toLocalDateTime(), rs.getInt("push_sent"), rs.getInt("push_failed")));
    }

    public Update publish(Draft d, UUID adminId) {
        String title = trim(d.title(), 160), body = trim(d.body(), 4000);
        if (title == null || body == null) throw new BadRequestException("Title and text are required");
        String link = cleanLink(d.linkUrl());
        UUID id = UUID.randomUUID();
        LocalDateTime now = LocalDateTime.now();
        jdbc.update("""
                INSERT INTO academy_updates (id, title, body, title_ar, body_ar, link_url, created_by, created_at)
                VALUES (:id, :t, :b, :ta, :ba, :l, :u, :c)
                """, new MapSqlParameterSource("id", id).addValue("t", title).addValue("b", body)
                .addValue("ta", trim(d.titleAr(), 160)).addValue("ba", trim(d.bodyAr(), 4000))
                .addValue("l", link).addValue("u", adminId).addValue("c", Timestamp.valueOf(now)));
        if (d.sendNotification() == null || d.sendNotification()) {
            dispatcher.sendUpdate(id, new WebPushService.Message(title, body, trim(d.titleAr(), 160), trim(d.bodyAr(), 4000),
                    link != null && link.startsWith("/") ? link : "/blog/blog-grid?update=" + id, "update-" + id));
        }
        return latest(50).stream().filter(u -> u.id().equals(id)).findFirst().orElseThrow();
    }

    public void delete(UUID id) {
        jdbc.update("DELETE FROM academy_updates WHERE id = :id", new MapSqlParameterSource("id", id));
    }

    /** Sends a sample notification to the admin's own devices. */
    public WebPushService.Result test(UUID adminId) {
        return push.send(new WebPushService.Message("SARALÖWE Academy", "Notifications work on this device.",
                "أكاديمية سارالووي", "الإشعارات تعمل على هذا الجهاز.", "/blog/blog-grid", "test"), adminId);
    }

    /** Site links ("/courses") or https links only. */
    static String cleanLink(String l) {
        String s = trim(l, 500);
        if (s == null) return null;
        if (s.startsWith("/") && !s.startsWith("//")) return s;
        if (s.startsWith("https://")) return s;
        throw new BadRequestException("The link must start with / or https://");
    }

    private static String trim(String s, int max) {
        if (s == null) return null;
        String t = s.trim();
        if (t.isEmpty()) return null;
        return t.length() > max ? t.substring(0, max) : t;
    }

    /** Separate bean so the broadcast runs in the background (@Async needs a proxy call). */
    @Service
    @RequiredArgsConstructor
    public static class PushDispatcher {
        private final WebPushService push;
        private final NamedParameterJdbcTemplate jdbc;

        @Async
        public void sendUpdate(UUID updateId, WebPushService.Message msg) {
            try {
                WebPushService.Result r = push.send(msg, null);
                jdbc.update("UPDATE academy_updates SET push_sent = :s, push_failed = :f WHERE id = :id",
                        new MapSqlParameterSource("s", r.sent()).addValue("f", r.failed()).addValue("id", updateId));
            } catch (Exception e) {
                log.error("Sending update {} as notifications failed", updateId, e);
            }
        }
    }
}
