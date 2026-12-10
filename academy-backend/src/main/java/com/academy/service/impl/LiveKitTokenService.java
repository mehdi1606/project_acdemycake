package com.academy.service.impl;

import com.academy.exception.ServiceUnavailableException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Signs LiveKit access tokens (HS256 JWT with a "video" grant). The API secret lives
 * only in the server's environment; the browser only ever receives a short-lived token
 * for one room. A LiveKit server refreshes tokens for connected clients by itself, so
 * the short lifetime only limits how long an unused token can be replayed.
 */
@Service
public class LiveKitTokenService {

    /** Lifetime of a join token that has not been used yet. */
    public static final Duration TOKEN_TTL = Duration.ofMinutes(10);

    @Value("${app.livekit.url:}")
    private String url;

    @Value("${app.livekit.api-key:}")
    private String apiKey;

    @Value("${app.livekit.api-secret:}")
    private String apiSecret;

    public boolean isConfigured() {
        return notBlank(url) && notBlank(apiKey) && notBlank(apiSecret)
                && apiSecret.getBytes(StandardCharsets.UTF_8).length >= 32;
    }

    /** Public WebSocket address of the LiveKit server, as the browser uses it. */
    public String url() {
        return url;
    }

    /**
     * @param identity    stable per person (their user id): a second device with the same
     *                    identity replaces the first, so one account cannot fill many seats
     * @param publish     camera and microphone allowed (host only)
     * @param roomAdmin   may remove participants (host and staff)
     */
    public String token(String room, String identity, String name, String metadata,
                        boolean publish, boolean roomAdmin, Instant expiresAt) {
        if (!isConfigured()) {
            throw new ServiceUnavailableException("Live streaming is not set up yet.");
        }
        Map<String, Object> video = new LinkedHashMap<>();
        video.put("room", room);
        video.put("roomJoin", true);
        video.put("canSubscribe", true);
        video.put("canPublish", publish);
        // Chat and questions travel as data messages; everyone in the room may send them.
        video.put("canPublishData", true);
        video.put("canUpdateOwnMetadata", false);
        if (publish) {
            video.put("canPublishSources", new String[]{"camera", "microphone", "screen_share", "screen_share_audio"});
        }
        if (roomAdmin) {
            video.put("roomAdmin", true);
        }
        SecretKey key = Keys.hmacShaKeyFor(apiSecret.getBytes(StandardCharsets.UTF_8));
        Instant now = Instant.now();
        return Jwts.builder()
                .header().add("typ", "JWT").and()
                .issuer(apiKey)
                .subject(identity)
                .id(UUID.randomUUID().toString())
                .notBefore(Date.from(now.minusSeconds(10)))
                .expiration(Date.from(expiresAt))
                .claim("name", name)
                .claim("metadata", metadata)
                .claim("video", video)
                .signWith(key, Jwts.SIG.HS256)
                .compact();
    }

    private static boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }
}
