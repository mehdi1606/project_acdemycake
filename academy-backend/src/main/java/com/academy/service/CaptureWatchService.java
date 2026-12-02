package com.academy.service;

import com.academy.entity.User;
import com.academy.entity.enums.NotificationType;
import com.academy.exception.BadRequestException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.util.*;

/**
 * Screenshot attempts on protected pages, and the yellow cards the admin gives for them.
 * The site only sees computer keyboard shortcuts; the admin decides whether an attempt earns a card,
 * and can also give one for a leaked capture found elsewhere. At {@link #BAN_AT} cards the member is
 * shown to the admin as "to ban" (the admin bans; nothing is automatic).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CaptureWatchService {

    public static final int BAN_AT = 3;
    private static final Set<String> KINDS = Set.of("PRINT_SCREEN", "WIN_SHIFT_S", "MAC_SHIFT_3", "MAC_SHIFT_4", "MAC_SHIFT_5");
    private static final Set<String> SOURCES = Set.of("DETECTED", "LEAK");

    private final NamedParameterJdbcTemplate jdbc;
    private final UserService userService;
    private final NotificationService notificationService;
    private final EmailService emailService;

    // ── Member side ─────────────────────────────────────────────────────────

    /** Records one attempt. Repeats within 20 seconds (holding the keys) and floods are ignored. */
    @Transactional
    public void record(UUID userId, String kind, String path, UUID lessonId, UUID ebookId, String userAgent) {
        if (userId == null || kind == null || !KINDS.contains(kind)) return;
        MapSqlParameterSource p = new MapSqlParameterSource("u", userId);
        Integer recent = jdbc.queryForObject(
                "SELECT COUNT(*) FROM capture_events WHERE user_id = :u AND created_at > NOW() - INTERVAL '20 seconds'", p, Integer.class);
        Integer today = jdbc.queryForObject(
                "SELECT COUNT(*) FROM capture_events WHERE user_id = :u AND created_at > NOW() - INTERVAL '1 day'", p, Integer.class);
        if ((recent != null && recent > 0) || (today != null && today >= 100)) return;
        if (lessonId != null) {
            Integer exists = jdbc.queryForObject("SELECT COUNT(*) FROM course_lessons WHERE id = :l",
                    new MapSqlParameterSource("l", lessonId), Integer.class);
            if (exists == null || exists == 0) lessonId = null;
        }
        jdbc.update("""
                INSERT INTO capture_events (id, user_id, kind, page_path, lesson_id, ebook_id, user_agent)
                VALUES (:id, :u, :k, :path, :l, :e, :ua)""",
                p.addValue("id", UUID.randomUUID()).addValue("k", kind)
                        .addValue("path", cut(path, 300)).addValue("l", lessonId).addValue("e", ebookId)
                        .addValue("ua", cut(userAgent, 300)));
    }

    // ── Admin side ──────────────────────────────────────────────────────────

    /** Attempts, newest first. {@code status}: NEW (to review) or ALL. */
    public Map<String, Object> events(String status, String search, int page, int size) {
        int pageSize = Math.max(1, Math.min(100, size));
        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("limit", pageSize).addValue("offset", Math.max(0, page) * pageSize);
        StringBuilder where = new StringBuilder(" WHERE 1=1");
        if (!"ALL".equalsIgnoreCase(status)) where.append(" AND e.status = 'NEW'");
        if (search != null && !search.isBlank()) {
            p.addValue("q", "%" + search.trim().toLowerCase() + "%");
            where.append(" AND (lower(u.full_name) LIKE :q OR lower(u.email) LIKE :q)");
        }
        List<Map<String, Object>> rows = jdbc.query("""
                SELECT e.id, e.kind, e.page_path, e.user_agent, e.status, e.created_at,
                       u.id AS user_id, u.full_name, u.email, u.avatar_url, u.is_banned,
                       l.title AS lesson_title, c.title AS course_title, b.title AS ebook_title,
                       (SELECT COUNT(*) FROM capture_cards k WHERE k.user_id = u.id) AS cards
                FROM capture_events e
                JOIN users u ON u.id = e.user_id
                LEFT JOIN course_lessons l ON l.id = e.lesson_id
                LEFT JOIN course_modules m ON m.id = l.module_id
                LEFT JOIN courses c ON c.id = m.course_id
                LEFT JOIN ebooks b ON b.id = e.ebook_id
                """ + where + " ORDER BY e.created_at DESC LIMIT :limit OFFSET :offset", p, (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", rs.getObject("id"));
            m.put("kind", rs.getString("kind"));
            m.put("page", rs.getString("page_path"));
            m.put("device", device(rs.getString("user_agent")));
            m.put("status", rs.getString("status"));
            m.put("createdAt", ts(rs.getTimestamp("created_at")));
            m.put("userId", rs.getObject("user_id"));
            m.put("name", rs.getString("full_name"));
            m.put("email", rs.getString("email"));
            m.put("avatarUrl", rs.getString("avatar_url"));
            m.put("banned", rs.getBoolean("is_banned"));
            m.put("lesson", rs.getString("lesson_title"));
            m.put("course", rs.getString("course_title"));
            m.put("ebook", rs.getString("ebook_title"));
            m.put("cards", rs.getInt("cards"));
            return m;
        });
        Integer total = jdbc.queryForObject("SELECT COUNT(*) FROM capture_events e JOIN users u ON u.id = e.user_id" + where, p, Integer.class);
        Integer toReview = jdbc.queryForObject("SELECT COUNT(*) FROM capture_events WHERE status = 'NEW'", p, Integer.class);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("content", rows);
        out.put("totalElements", total == null ? 0 : total);
        out.put("toReview", toReview == null ? 0 : toReview);
        return out;
    }

    /** Members who have at least one card, most cards first, with their cards. */
    public List<Map<String, Object>> members() {
        List<Map<String, Object>> rows = jdbc.query("""
                SELECT u.id, u.full_name, u.email, u.avatar_url, u.is_banned,
                       COUNT(k.id) AS cards, MAX(k.created_at) AS last_card
                FROM capture_cards k JOIN users u ON u.id = k.user_id
                GROUP BY u.id ORDER BY u.is_banned ASC, COUNT(k.id) DESC, MAX(k.created_at) DESC LIMIT 200
                """, new MapSqlParameterSource(), (rs, i) -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("userId", rs.getObject("id"));
            m.put("name", rs.getString("full_name"));
            m.put("email", rs.getString("email"));
            m.put("avatarUrl", rs.getString("avatar_url"));
            m.put("banned", rs.getBoolean("is_banned"));
            int cards = rs.getInt("cards");
            m.put("cards", cards);
            m.put("toBan", cards >= BAN_AT && !rs.getBoolean("is_banned"));
            m.put("lastCardAt", ts(rs.getTimestamp("last_card")));
            return m;
        });
        if (rows.isEmpty()) return rows;
        List<Object> ids = rows.stream().map(r -> r.get("userId")).toList();
        Map<Object, List<Map<String, Object>>> byUser = new HashMap<>();
        jdbc.query("""
                SELECT k.user_id, k.source, k.reason, k.created_at, a.full_name AS issued_by
                FROM capture_cards k LEFT JOIN users a ON a.id = k.issued_by
                WHERE k.user_id IN (:ids) ORDER BY k.created_at DESC
                """, new MapSqlParameterSource("ids", ids), (org.springframework.jdbc.core.RowCallbackHandler) rs -> {
            Map<String, Object> c = new LinkedHashMap<>();
            c.put("source", rs.getString("source"));
            c.put("reason", rs.getString("reason"));
            c.put("createdAt", ts(rs.getTimestamp("created_at")));
            c.put("issuedBy", rs.getString("issued_by"));
            byUser.computeIfAbsent(rs.getObject("user_id"), x -> new ArrayList<>()).add(c);
        });
        rows.forEach(r -> r.put("history", byUser.getOrDefault(r.get("userId"), List.of())));
        return rows;
    }

    /**
     * Gives a yellow card: from an attempt ({@code eventId}) or for a leak found elsewhere.
     * The member gets a notification (bell + phone) and an email. Returns their card count.
     */
    @Transactional
    public Map<String, Object> giveCard(UUID adminId, UUID userId, UUID eventId, String source, String reason) {
        if (reason == null || reason.isBlank()) throw new BadRequestException("Write the reason for the card");
        if (eventId != null) {
            List<UUID> owner = jdbc.queryForList("SELECT user_id FROM capture_events WHERE id = :e",
                    new MapSqlParameterSource("e", eventId), UUID.class);
            if (owner.isEmpty()) throw new BadRequestException("This attempt no longer exists");
            userId = owner.get(0);
            source = "DETECTED";
        }
        if (userId == null) throw new BadRequestException("Choose the member");
        if (source == null || !SOURCES.contains(source)) source = "LEAK";
        User member = userService.findById(userId);

        UUID cardId = UUID.randomUUID();
        jdbc.update("INSERT INTO capture_cards (id, user_id, source, reason, issued_by) VALUES (:id, :u, :s, :r, :a)",
                new MapSqlParameterSource().addValue("id", cardId).addValue("u", userId).addValue("s", source)
                        .addValue("r", cut(reason.trim(), 1000)).addValue("a", adminId));
        if (eventId != null) {
            jdbc.update("UPDATE capture_events SET status = 'CARDED', card_id = :c WHERE id = :e",
                    new MapSqlParameterSource().addValue("c", cardId).addValue("e", eventId));
        }
        Integer cards = jdbc.queryForObject("SELECT COUNT(*) FROM capture_cards WHERE user_id = :u",
                new MapSqlParameterSource("u", userId), Integer.class);
        int n = cards == null ? 1 : cards;
        int left = Math.max(0, BAN_AT - n);

        String title = "Warning " + n + " of " + BAN_AT + ": capturing courses is not allowed";
        String message = left > 0
                ? "We recorded a screenshot or recording of our content from your account. " + left
                  + (left == 1 ? " more warning" : " more warnings") + " and your account will be banned."
                : "This is your last warning. Your account can now be banned.";
        String titleAr = "إنذار " + n + " من " + BAN_AT + ": تصوير الدروس ممنوع";
        String messageAr = left > 0
                ? "سجّلنا لقطة شاشة أو تسجيلاً لمحتوانا من حسابكم. بعد " + (left == 1 ? "إنذار واحد آخر" : left + " إنذارات أخرى") + " سيُحظر حسابكم."
                : "هذا آخر إنذار لكم. يمكن الآن حظر حسابكم.";
        try {
            notificationService.notify(member, title, message, titleAr, messageAr,
                    NotificationType.SYSTEM, "/terms-conditions", null, true);
        } catch (Exception e) {
            log.warn("Could not send the card notification to {}: {}", member.getEmail(), e.toString());
        }
        emailService.sendCaptureWarning(member, n, BAN_AT, reason.trim());
        log.info("Yellow card {} of {} for {} ({})", n, BAN_AT, member.getEmail(), source);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("cards", n);
        out.put("toBan", n >= BAN_AT && !Boolean.TRUE.equals(member.getIsBanned()));
        return out;
    }

    /** Not a capture (pressed by mistake): leaves the list without a card. */
    @Transactional
    public void dismiss(UUID eventId) {
        jdbc.update("UPDATE capture_events SET status = 'DISMISSED' WHERE id = :e AND status = 'NEW'",
                new MapSqlParameterSource("e", eventId));
    }

    private static String ts(Timestamp t) {
        return t == null ? null : t.toLocalDateTime().toString();
    }

    private static String cut(String s, int max) {
        if (s == null) return null;
        return s.length() <= max ? s : s.substring(0, max);
    }

    /** "Windows · Chrome" from the browser's user agent. */
    static String device(String ua) {
        if (ua == null) return null;
        String os = ua.contains("Windows") ? "Windows" : ua.contains("Mac OS") && !ua.contains("iPhone") && !ua.contains("iPad") ? "Mac"
                : ua.contains("Android") ? "Android" : ua.contains("iPhone") || ua.contains("iPad") ? "iPhone/iPad"
                : ua.contains("Linux") ? "Linux" : "Other";
        String browser = ua.contains("Edg/") ? "Edge" : ua.contains("OPR/") ? "Opera" : ua.contains("Firefox/") ? "Firefox"
                : ua.contains("Chrome/") ? "Chrome" : ua.contains("Safari/") ? "Safari" : "Browser";
        return os + " · " + browser;
    }
}
