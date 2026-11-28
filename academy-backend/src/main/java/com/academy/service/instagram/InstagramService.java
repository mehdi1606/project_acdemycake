package com.academy.service.instagram;

import com.academy.exception.BadRequestException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.*;

/**
 * Chef Sara's Instagram inside the community.
 *
 * Uses the Instagram API with Instagram Login (graph.instagram.com) and a long-lived token
 * pasted once by an admin. Every 15 minutes it copies her newest posts and her live stories
 * (files downloaded locally, Instagram's links expire), removes stories older than 24 hours,
 * and refreshes the token well before its 60-day expiry.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class InstagramService {

    private static final String API = "https://graph.instagram.com";
    private static final int KEEP_POSTS = 60;

    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10)).followRedirects(HttpClient.Redirect.NORMAL).build();

    @Value("${app.file.upload-dir}")
    private String uploadDir;

    // ── public reads ──────────────────────────────────────────────────────────

    public record Media(String id, String kind, String mediaType, String caption, String permalink,
                        String mediaPath, String thumbPath, List<String> extraPaths,
                        Integer likeCount, Integer commentsCount, LocalDateTime takenAt, LocalDateTime expiresAt) {}

    public List<Media> stories() {
        return query("SELECT * FROM instagram_media WHERE kind = 'STORY' AND (expires_at IS NULL OR expires_at > now()) ORDER BY taken_at ASC", Map.of());
    }

    public List<Media> posts(int limit) {
        return query("SELECT * FROM instagram_media WHERE kind = 'POST' ORDER BY taken_at DESC LIMIT :n", Map.of("n", Math.max(1, Math.min(60, limit))));
    }

    public Map<String, Object> profile() {
        Map<String, Object> out = new LinkedHashMap<>();
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT username FROM instagram_connection WHERE id = 1 AND access_token IS NOT NULL", Map.of());
        out.put("connected", !rows.isEmpty());
        out.put("username", rows.isEmpty() ? null : rows.get(0).get("username"));
        return out;
    }

    // ── admin ─────────────────────────────────────────────────────────────────

    public Map<String, Object> status() {
        Map<String, Object> out = new LinkedHashMap<>();
        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT username, ig_user_id, token_expires_at, last_sync_at, last_error, stories_available, (access_token IS NOT NULL) AS has_token FROM instagram_connection WHERE id = 1", Map.of());
        Map<String, Object> r = rows.isEmpty() ? Map.of() : rows.get(0);
        out.put("connected", Boolean.TRUE.equals(r.get("has_token")));
        out.put("username", r.get("username"));
        out.put("tokenExpiresAt", r.get("token_expires_at"));
        out.put("lastSyncAt", r.get("last_sync_at"));
        out.put("lastError", r.get("last_error"));
        out.put("storiesAvailable", r.get("stories_available"));
        out.put("posts", jdbc.queryForObject("SELECT COUNT(*) FROM instagram_media WHERE kind = 'POST'", Map.of(), Long.class));
        out.put("liveStories", jdbc.queryForObject("SELECT COUNT(*) FROM instagram_media WHERE kind = 'STORY' AND (expires_at IS NULL OR expires_at > now())", Map.of(), Long.class));
        return out;
    }

    /** Saves a token after checking it with Instagram, then syncs straight away. */
    public Map<String, Object> connect(String token) {
        String t = token == null ? "" : token.trim();
        if (t.length() < 20) throw new BadRequestException("Paste the full Instagram access token");
        JsonNode me;
        try {
            me = get(API + "/me?fields=user_id,username,account_type&access_token=" + enc(t));
        } catch (IOException e) {
            throw new BadRequestException("Instagram refused this token: " + e.getMessage());
        }
        String username = me.path("username").asText(null);
        String userId = me.path("user_id").asText(me.path("id").asText(null));
        // A freshly generated token from the Meta dashboard is long-lived (60 days).
        jdbc.update("""
                INSERT INTO instagram_connection (id, access_token, ig_user_id, username, token_expires_at, last_error, stories_available, updated_at)
                VALUES (1, :t, :uid, :u, :exp, NULL, TRUE, now())
                ON CONFLICT (id) DO UPDATE SET access_token = :t, ig_user_id = :uid, username = :u, token_expires_at = :exp,
                    last_error = NULL, stories_available = TRUE, updated_at = now()""",
                new MapSqlParameterSource().addValue("t", t).addValue("uid", userId).addValue("u", username)
                        .addValue("exp", Timestamp.valueOf(LocalDateTime.now().plusDays(59))));
        syncNow();
        return status();
    }

    public void disconnect() {
        jdbc.update("UPDATE instagram_connection SET access_token = NULL, updated_at = now() WHERE id = 1", Map.of());
    }

    // ── sync ──────────────────────────────────────────────────────────────────

    @Scheduled(fixedDelay = 15 * 60 * 1000L, initialDelay = 2 * 60 * 1000L)
    public void scheduledSync() {
        try {
            syncNow();
        } catch (Exception e) {
            log.warn("Instagram sync failed: {}", e.getMessage());
        }
    }

    public synchronized Map<String, Object> syncNow() {
        String token = currentToken();
        if (token == null) return status();
        String error = null;
        try {
            refreshTokenIfNeeded(token);
            token = currentToken();
            syncPosts(token);
        } catch (Exception e) {
            error = "Posts: " + e.getMessage();
            log.warn("Instagram posts sync failed: {}", e.getMessage());
        }
        boolean storiesOk = true;
        try {
            syncStories(token);
        } catch (Exception e) {
            storiesOk = false;
            log.info("Instagram stories not available: {}", e.getMessage());
        }
        cleanup();
        jdbc.update("UPDATE instagram_connection SET last_sync_at = now(), last_error = :e, stories_available = :s WHERE id = 1",
                new MapSqlParameterSource().addValue("e", error == null ? null : cut(error, 480)).addValue("s", storiesOk));
        return status();
    }

    private void syncPosts(String token) throws IOException, InterruptedException {
        String fields = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count,children{media_type,media_url,thumbnail_url}";
        JsonNode res = get(API + "/me/media?fields=" + enc(fields) + "&limit=25&access_token=" + enc(token));
        for (JsonNode m : res.path("data")) {
            String igId = m.path("id").asText();
            if (igId.isBlank()) continue;
            String type = m.path("media_type").asText("IMAGE");
            boolean exists = Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM instagram_media WHERE ig_id = :id)", Map.of("id", igId), Boolean.class));
            if (exists) {
                // Counts change; files do not.
                jdbc.update("UPDATE instagram_media SET like_count = :l, comments_count = :c, caption = :cap WHERE ig_id = :id",
                        new MapSqlParameterSource().addValue("l", intOrNull(m, "like_count")).addValue("c", intOrNull(m, "comments_count"))
                                .addValue("cap", m.path("caption").asText(null)).addValue("id", igId));
                continue;
            }
            String main;
            String thumb = null;
            List<String> extra = new ArrayList<>();
            if ("VIDEO".equals(type)) {
                // Feed videos (reels) open on Instagram: keep only the poster image.
                main = download(m.path("thumbnail_url").asText(null), igId, "jpg");
            } else {
                main = download(m.path("media_url").asText(null), igId, "jpg");
                if ("CAROUSEL_ALBUM".equals(type)) {
                    int i = 0;
                    for (JsonNode c : m.path("children").path("data")) {
                        String url = "VIDEO".equals(c.path("media_type").asText()) ? c.path("thumbnail_url").asText(null) : c.path("media_url").asText(null);
                        String p = download(url, igId + "-" + (++i), "jpg");
                        if (p != null) extra.add(p);
                    }
                }
            }
            if (main == null) continue;
            insert(igId, "POST", type, m, main, thumb, extra, null);
        }
    }

    private void syncStories(String token) throws IOException, InterruptedException {
        JsonNode res = get(API + "/me/stories?fields=" + enc("id,media_type,media_url,thumbnail_url,permalink,timestamp") + "&access_token=" + enc(token));
        for (JsonNode m : res.path("data")) {
            String igId = m.path("id").asText();
            if (igId.isBlank()) continue;
            boolean exists = Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM instagram_media WHERE ig_id = :id)", Map.of("id", igId), Boolean.class));
            if (exists) continue;
            String type = m.path("media_type").asText("IMAGE");
            String main;
            String thumb = null;
            if ("VIDEO".equals(type)) {
                main = download(m.path("media_url").asText(null), igId, "mp4");
                thumb = download(m.path("thumbnail_url").asText(null), igId + "-poster", "jpg");
            } else {
                main = download(m.path("media_url").asText(null), igId, "jpg");
            }
            if (main == null) continue;
            LocalDateTime taken = time(m);
            insert(igId, "STORY", type, m, main, thumb, List.of(), taken.plusHours(24));
        }
    }

    private void insert(String igId, String kind, String type, JsonNode m, String main, String thumb, List<String> extra, LocalDateTime expires) {
        String extraJson;
        try { extraJson = extra.isEmpty() ? null : mapper.writeValueAsString(extra); } catch (Exception e) { extraJson = null; }
        jdbc.update("""
                INSERT INTO instagram_media (ig_id, kind, media_type, caption, permalink, media_path, thumb_path, extra_paths, like_count, comments_count, taken_at, expires_at)
                VALUES (:id, :k, :t, :cap, :link, :main, :thumb, :extra, :l, :c, :at, :exp)
                ON CONFLICT (ig_id) DO NOTHING""",
                new MapSqlParameterSource().addValue("id", igId).addValue("k", kind).addValue("t", type)
                        .addValue("cap", m.path("caption").asText(null)).addValue("link", m.path("permalink").asText(null))
                        .addValue("main", main).addValue("thumb", thumb).addValue("extra", extraJson)
                        .addValue("l", intOrNull(m, "like_count")).addValue("c", intOrNull(m, "comments_count"))
                        .addValue("at", Timestamp.valueOf(time(m)))
                        .addValue("exp", expires == null ? null : Timestamp.valueOf(expires)));
    }

    /** Stories past 24 hours and posts beyond the newest 60 are removed, with their files. */
    private void cleanup() {
        List<Map<String, Object>> old = jdbc.queryForList("""
                SELECT id, media_path, thumb_path, extra_paths FROM instagram_media
                WHERE (kind = 'STORY' AND expires_at < now())
                   OR (kind = 'POST' AND id NOT IN (SELECT id FROM instagram_media WHERE kind = 'POST' ORDER BY taken_at DESC LIMIT :keep))""",
                Map.of("keep", KEEP_POSTS));
        for (Map<String, Object> r : old) {
            deleteFile((String) r.get("media_path"));
            deleteFile((String) r.get("thumb_path"));
            try {
                String extra = (String) r.get("extra_paths");
                if (extra != null) for (JsonNode p : mapper.readTree(extra)) deleteFile(p.asText());
            } catch (Exception ignored) { /* best effort */ }
            jdbc.update("DELETE FROM instagram_media WHERE id = :id", Map.of("id", r.get("id")));
        }
    }

    private void refreshTokenIfNeeded(String token) throws IOException, InterruptedException {
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT token_expires_at FROM instagram_connection WHERE id = 1", Map.of());
        Object exp = rows.isEmpty() ? null : rows.get(0).get("token_expires_at");
        LocalDateTime expiresAt = exp instanceof Timestamp ts ? ts.toLocalDateTime() : null;
        if (expiresAt != null && expiresAt.isAfter(LocalDateTime.now().plusDays(20))) return;
        JsonNode r = get(API + "/refresh_access_token?grant_type=ig_refresh_token&access_token=" + enc(token));
        String fresh = r.path("access_token").asText(null);
        long seconds = r.path("expires_in").asLong(0);
        if (fresh != null && !fresh.isBlank()) {
            jdbc.update("UPDATE instagram_connection SET access_token = :t, token_expires_at = :e, updated_at = now() WHERE id = 1",
                    new MapSqlParameterSource().addValue("t", fresh)
                            .addValue("e", Timestamp.valueOf(LocalDateTime.now().plusSeconds(seconds > 0 ? seconds : 59L * 86400))));
            log.info("Instagram token refreshed");
        }
    }

    // ── helpers ───────────────────────────────────────────────────────────────

    private String currentToken() {
        List<String> t = jdbc.queryForList("SELECT access_token FROM instagram_connection WHERE id = 1 AND access_token IS NOT NULL", Map.of(), String.class);
        return t.isEmpty() ? null : t.get(0);
    }

    private JsonNode get(String url) throws IOException {
        try {
            HttpResponse<String> res = http.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(30)).GET().build(),
                    HttpResponse.BodyHandlers.ofString());
            JsonNode json = mapper.readTree(res.body() == null || res.body().isBlank() ? "{}" : res.body());
            if (res.statusCode() >= 300 || json.has("error")) {
                throw new IOException(json.path("error").path("message").asText("HTTP " + res.statusCode()));
            }
            return json;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("interrupted");
        }
    }

    /** Downloads a media file into {upload-dir}/instagram/ and returns its /files path (or null). */
    private String download(String url, String name, String ext) {
        if (url == null || url.isBlank()) return null;
        try {
            Path dir = Paths.get(uploadDir).toAbsolutePath().normalize().resolve("instagram");
            Files.createDirectories(dir);
            String safe = name.replaceAll("[^A-Za-z0-9_-]", "");
            Path target = dir.resolve(safe + "." + ext);
            HttpResponse<InputStream> res = http.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(60)).GET().build(),
                    HttpResponse.BodyHandlers.ofInputStream());
            if (res.statusCode() >= 300) return null;
            try (InputStream in = res.body()) {
                Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
            }
            return "instagram/" + safe + "." + ext;
        } catch (Exception e) {
            log.warn("Instagram media download failed for {}: {}", name, e.getMessage());
            return null;
        }
    }

    private void deleteFile(String rel) {
        if (rel == null || rel.isBlank() || !rel.startsWith("instagram/")) return;
        try {
            Path base = Paths.get(uploadDir).toAbsolutePath().normalize();
            Path p = base.resolve(rel).normalize();
            if (p.startsWith(base.resolve("instagram"))) Files.deleteIfExists(p);
        } catch (IOException ignored) { /* best effort */ }
    }

    private List<Media> query(String sql, Map<String, ?> params) {
        return jdbc.query(sql, params, (rs, i) -> {
            List<String> extra = new ArrayList<>();
            String ex = rs.getString("extra_paths");
            if (ex != null) {
                try { for (JsonNode n : mapper.readTree(ex)) extra.add(n.asText()); } catch (Exception ignored) { /* none */ }
            }
            Timestamp exp = rs.getTimestamp("expires_at");
            return new Media(rs.getString("ig_id"), rs.getString("kind"), rs.getString("media_type"), rs.getString("caption"),
                    rs.getString("permalink"), rs.getString("media_path"), rs.getString("thumb_path"), extra,
                    (Integer) rs.getObject("like_count"), (Integer) rs.getObject("comments_count"),
                    rs.getTimestamp("taken_at").toLocalDateTime(), exp == null ? null : exp.toLocalDateTime());
        });
    }

    private static LocalDateTime time(JsonNode m) {
        String ts = m.path("timestamp").asText(null);
        if (ts == null) return LocalDateTime.now();
        try {
            // Instagram sends e.g. 2026-11-28T10:15:30+0000
            String fixed = ts.matches(".*[+-]\\d{4}$") ? ts.substring(0, ts.length() - 2) + ":" + ts.substring(ts.length() - 2) : ts;
            return OffsetDateTime.parse(fixed).atZoneSameInstant(ZoneId.systemDefault()).toLocalDateTime();
        } catch (Exception e) {
            return LocalDateTime.now();
        }
    }

    private static Integer intOrNull(JsonNode m, String f) {
        return m.has(f) && m.get(f).isNumber() ? m.get(f).asInt() : null;
    }

    private static String enc(String v) {
        return URLEncoder.encode(v, StandardCharsets.UTF_8);
    }

    private static String cut(String s, int n) {
        return s.length() <= n ? s : s.substring(0, n);
    }
}
