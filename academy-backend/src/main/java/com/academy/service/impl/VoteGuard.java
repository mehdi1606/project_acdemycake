package com.academy.service.impl;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;

/**
 * Anti-fraud helpers for challenge votes, with no third-party service:
 * <ul>
 *   <li>{@link #ipHash}: the voter's IP as an HMAC-SHA256 with a server secret. The same IP always gives
 *       the same value (so votes from one connection can be counted), but the raw IP is not stored and a
 *       leaked table can't be reversed by trying every IPv4 address without the secret.</li>
 *   <li>A proof-of-work challenge, asked only when a vote looks suspicious: the server signs a short-lived
 *       token bound to the voter's connection, the browser finds a number whose SHA-256 with the token
 *       starts with {@value #DIFFICULTY_BITS} zero bits (about a second of work), and the server checks
 *       it once. Free for a person, expensive for a script sending thousands of votes.</li>
 * </ul>
 */
@Component
public class VoteGuard {

    /** Leading zero bits the browser must find (2^17 ≈ 130,000 hashes on average). */
    static final int DIFFICULTY_BITS = 17;
    static final Duration CHALLENGE_TTL = Duration.ofMinutes(5);

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder B64D = Base64.getUrlDecoder();

    private final byte[] key;
    /** Solved challenges, so one solution can't be replayed for a second vote. */
    private final Cache<String, Boolean> spent = Caffeine.newBuilder()
            .maximumSize(200_000).expireAfterWrite(CHALLENGE_TTL.plusMinutes(1)).build();

    public VoteGuard(@Value("${app.votes.secret:}") String voteSecret, @Value("${app.jwt.secret}") String jwtSecret) {
        String secret = voteSecret != null && !voteSecret.isBlank() ? voteSecret : jwtSecret;
        if (secret == null || secret.isBlank()) throw new IllegalStateException("app.votes.secret or app.jwt.secret must be set");
        this.key = hmac("saralowe-challenge-votes".getBytes(StandardCharsets.UTF_8), secret);
    }

    public record Challenge(String token, int difficulty) {}

    /** Keyed hash of an IP address (null stays null). */
    public String ipHash(String ip) {
        if (ip == null || ip.isBlank()) return null;
        return HexFormat.of().formatHex(hmac(key, "ip|" + ip.trim().toLowerCase()));
    }

    /** A new challenge for one connection, valid {@link #CHALLENGE_TTL}. */
    public Challenge issue(String ipHash) {
        byte[] nonce = new byte[16];
        RANDOM.nextBytes(nonce);
        long expires = Instant.now().plus(CHALLENGE_TTL).getEpochSecond();
        String payload = expires + "|" + B64.encodeToString(nonce) + "|" + DIFFICULTY_BITS + "|" + (ipHash == null ? "" : ipHash);
        String body = B64.encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        return new Challenge(body + "." + B64.encodeToString(hmac(key, "pow|" + body)), DIFFICULTY_BITS);
    }

    /**
     * True when the token was issued by this server for this connection, has not expired, has not been
     * used before, and the solution gives enough leading zero bits. A valid solution is spent at once.
     */
    public boolean verify(String token, String solution, String ipHash) {
        if (token == null || solution == null || token.length() > 400 || !solution.matches("\\d{1,12}")) return false;
        int dot = token.indexOf('.');
        if (dot <= 0) return false;
        String body = token.substring(0, dot);
        byte[] mac;
        try {
            mac = B64D.decode(token.substring(dot + 1));
        } catch (IllegalArgumentException e) {
            return false;
        }
        if (!MessageDigest.isEqual(mac, hmac(key, "pow|" + body))) return false;
        String[] f = new String(B64D.decode(body), StandardCharsets.UTF_8).split("\\|", -1);
        if (f.length != 4) return false;
        if (Instant.now().getEpochSecond() > Long.parseLong(f[0])) return false;
        if (!f[3].equals(ipHash == null ? "" : ipHash)) return false;
        int bits = Integer.parseInt(f[2]);
        if (!leadingZeroBits(sha256((token + ":" + solution).getBytes(StandardCharsets.UTF_8)), bits)) return false;
        return spent.asMap().putIfAbsent(token, Boolean.TRUE) == null;
    }

    static boolean leadingZeroBits(byte[] hash, int bits) {
        int full = bits / 8, rest = bits % 8;
        for (int i = 0; i < full; i++) if (hash[i] != 0) return false;
        return rest == 0 || (hash[full] & 0xFF) >>> (8 - rest) == 0;
    }

    static byte[] sha256(byte[] data) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(data);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static byte[] hmac(byte[] k, String data) {
        try {
            Mac m = Mac.getInstance("HmacSHA256");
            m.init(new SecretKeySpec(k, "HmacSHA256"));
            return m.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
