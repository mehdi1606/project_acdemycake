package com.academy.service.push;

import com.academy.exception.BadRequestException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Sends notifications to phones and computers that allowed them (Web Push).
 *
 * The server's VAPID key pair is created on first use and kept in app_settings, so there is
 * nothing to configure. Subscriptions whose push service answers 404/410 (the person turned
 * notifications off or uninstalled) are deleted; others are dropped after repeated failures.
 */
@Slf4j
@Service
public class WebPushService {

    static final String KEY_PUBLIC = "push.vapid_public";
    static final String KEY_PRIVATE = "push.vapid_private";

    /** Push services we accept endpoints from (the server POSTs to these URLs). */
    private static final List<String> ALLOWED_HOST_SUFFIXES = List.of(
            "fcm.googleapis.com", "push.services.mozilla.com", "notify.windows.com",
            "push.apple.com", "android.googleapis.com");

    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final String subject;

    private volatile ECPrivateKey vapidPrivate;
    private volatile byte[] vapidPublic;

    public WebPushService(NamedParameterJdbcTemplate jdbc, @Value("${app.frontend-url:https://saralowe.ma}") String frontendUrl) {
        this.jdbc = jdbc;
        String s = frontendUrl == null ? "" : frontendUrl.split(",")[0].trim();
        // Apple rejects localhost subjects; any https URL of ours is fine.
        this.subject = s.startsWith("https://") ? s : "https://saralowe.ma";
    }

    // ── keys ─────────────────────────────────────────────────────────────────

    public synchronized String publicKey() {
        loadKeys();
        return WebPushCrypto.b64(vapidPublic);
    }

    private synchronized void loadKeys() {
        if (vapidPrivate != null) return;
        String pub = setting(KEY_PUBLIC), priv = setting(KEY_PRIVATE);
        if (pub == null || priv == null) {
            KeyPair kp = WebPushCrypto.newKeyPair();
            pub = WebPushCrypto.b64(WebPushCrypto.rawPublic((ECPublicKey) kp.getPublic()));
            priv = WebPushCrypto.b64(WebPushCrypto.rawPrivate((ECPrivateKey) kp.getPrivate()));
            saveSetting(KEY_PRIVATE, priv);
            saveSetting(KEY_PUBLIC, pub);
            log.info("Created the Web Push (VAPID) key pair");
        }
        vapidPublic = WebPushCrypto.unb64(pub);
        vapidPrivate = WebPushCrypto.privateFromRaw(WebPushCrypto.unb64(priv));
    }

    private String setting(String key) {
        List<String> v = jdbc.queryForList("SELECT setting_value FROM app_settings WHERE setting_key = :k",
                new MapSqlParameterSource("k", key), String.class);
        return v.isEmpty() ? null : v.get(0);
    }

    private void saveSetting(String key, String value) {
        jdbc.update("""
                INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES (:k, :v, now())
                ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = now()
                """, new MapSqlParameterSource("k", key).addValue("v", value));
    }

    // ── subscriptions ────────────────────────────────────────────────────────

    public void subscribe(UUID userId, String endpoint, String p256dh, String auth, String lang, String userAgent) {
        if (endpoint == null || p256dh == null || auth == null) throw new BadRequestException("Incomplete subscription");
        URI u;
        try { u = URI.create(endpoint.trim()); } catch (Exception e) { throw new BadRequestException("Invalid endpoint"); }
        String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
        if (!"https".equals(u.getScheme()) || ALLOWED_HOST_SUFFIXES.stream().noneMatch(s -> host.equals(s) || host.endsWith("." + s)))
            throw new BadRequestException("Unsupported push service");
        try {
            if (WebPushCrypto.unb64(p256dh).length != 65 || WebPushCrypto.unb64(auth).length != 16)
                throw new BadRequestException("Invalid subscription keys");
        } catch (IllegalArgumentException e) {
            throw new BadRequestException("Invalid subscription keys");
        }
        String l = "ar".equalsIgnoreCase(lang) ? "ar" : "en";
        String ua = userAgent == null ? null : userAgent.substring(0, Math.min(300, userAgent.length()));
        jdbc.update("""
                INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, lang, user_agent)
                VALUES (:u, :e, :p, :a, :l, :ua)
                ON CONFLICT (endpoint) DO UPDATE SET
                    user_id = COALESCE(EXCLUDED.user_id, push_subscriptions.user_id),
                    p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, lang = EXCLUDED.lang,
                    user_agent = EXCLUDED.user_agent, failures = 0, updated_at = now()
                """, new MapSqlParameterSource("u", userId).addValue("e", endpoint.trim()).addValue("p", p256dh.trim())
                .addValue("a", auth.trim()).addValue("l", l).addValue("ua", ua));
    }

    public void unsubscribe(String endpoint) {
        if (endpoint == null) return;
        jdbc.update("DELETE FROM push_subscriptions WHERE endpoint = :e", new MapSqlParameterSource("e", endpoint.trim()));
    }

    public Map<String, Object> stats() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("devices", jdbc.queryForObject("SELECT count(*) FROM push_subscriptions", Map.of(), Long.class));
        m.put("members", jdbc.queryForObject("SELECT count(DISTINCT user_id) FROM push_subscriptions WHERE user_id IS NOT NULL", Map.of(), Long.class));
        return m;
    }

    // ── sending ──────────────────────────────────────────────────────────────

    /** One notification; English and Arabic text, each device gets its own language. */
    public record Message(String title, String body, String titleAr, String bodyAr, String url, String tag, Integer unread) {
        public Message(String title, String body, String titleAr, String bodyAr, String url, String tag) {
            this(title, body, titleAr, bodyAr, url, tag, null);
        }
    }

    public record Result(int sent, int failed) {}

    /** Sends to every device, or only to the given member's devices when {@code onlyUser} is set. */
    public Result send(Message msg, UUID onlyUser) {
        loadKeys();
        String sql = "SELECT id, endpoint, p256dh, auth, lang FROM push_subscriptions" + (onlyUser != null ? " WHERE user_id = :u" : "");
        List<Map<String, Object>> subs = jdbc.queryForList(sql, new MapSqlParameterSource("u", onlyUser));
        AtomicInteger sent = new AtomicInteger(), failed = new AtomicInteger();
        Semaphore gate = new Semaphore(20);
        List<CompletableFuture<?>> all = new ArrayList<>();
        for (Map<String, Object> s : subs) {
            gate.acquireUninterruptibly();
            all.add(sendOne(s, msg).whenComplete((ok, ex) -> {
                gate.release();
                if (ex == null && Boolean.TRUE.equals(ok)) sent.incrementAndGet(); else failed.incrementAndGet();
            }).handle((ok, ex) -> null));
        }
        CompletableFuture.allOf(all.toArray(CompletableFuture[]::new)).join();
        log.info("Push '{}' sent to {} device(s), {} failed", msg.tag(), sent.get(), failed.get());
        return new Result(sent.get(), failed.get());
    }

    private CompletableFuture<Boolean> sendOne(Map<String, Object> s, Message msg) {
        UUID id = (UUID) s.get("id");
        String endpoint = (String) s.get("endpoint");
        boolean ar = "ar".equals(s.get("lang"));
        String title = ar && notBlank(msg.titleAr()) ? msg.titleAr() : msg.title();
        String body = ar && notBlank(msg.bodyAr()) ? msg.bodyAr() : msg.body();
        try {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("title", cut(title, 120));
            payload.put("body", cut(body, 400));
            payload.put("url", msg.url() == null ? "/" : msg.url());
            payload.put("tag", msg.tag());
            payload.put("lang", ar ? "ar" : "en");
            if (msg.unread() != null) payload.put("unread", msg.unread()); // number shown on the app icon
            byte[] plain = mapper.writeValueAsBytes(payload);
            byte[] enc = WebPushCrypto.encrypt(plain, WebPushCrypto.unb64((String) s.get("p256dh")), WebPushCrypto.unb64((String) s.get("auth")));
            long exp = Instant.now().plusSeconds(12 * 3600).getEpochSecond();
            HttpRequest req = HttpRequest.newBuilder(URI.create(endpoint))
                    .timeout(Duration.ofSeconds(20))
                    .header("TTL", "86400")
                    .header("Urgency", "normal")
                    .header("Content-Encoding", "aes128gcm")
                    .header("Content-Type", "application/octet-stream")
                    .header("Authorization", WebPushCrypto.vapidAuthorization(endpoint, subject, vapidPrivate, vapidPublic, exp))
                    .POST(HttpRequest.BodyPublishers.ofByteArray(enc))
                    .build();
            return http.sendAsync(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8)).thenApply(r -> {
                int code = r.statusCode();
                if (code >= 200 && code < 300) {
                    jdbc.update("UPDATE push_subscriptions SET failures = 0, last_success_at = now() WHERE id = :id", new MapSqlParameterSource("id", id));
                    return true;
                }
                if (code == 404 || code == 410) {
                    jdbc.update("DELETE FROM push_subscriptions WHERE id = :id", new MapSqlParameterSource("id", id));
                } else {
                    log.warn("Push to {} refused: HTTP {} {}", URI.create(endpoint).getHost(), code, cut(r.body(), 200));
                    failure(id);
                }
                return false;
            }).exceptionally(ex -> { failure(id); return false; });
        } catch (Exception e) {
            log.warn("Push could not be prepared: {}", e.getMessage());
            failure(id);
            return CompletableFuture.completedFuture(false);
        }
    }

    private void failure(UUID id) {
        MapSqlParameterSource p = new MapSqlParameterSource("id", id);
        jdbc.update("UPDATE push_subscriptions SET failures = failures + 1 WHERE id = :id", p);
        jdbc.update("DELETE FROM push_subscriptions WHERE id = :id AND failures >= 10", p);
    }

    private static boolean notBlank(String s) { return s != null && !s.isBlank(); }

    private static String cut(String s, int n) {
        if (s == null) return "";
        return s.length() <= n ? s : s.substring(0, n - 1) + "…";
    }
}
