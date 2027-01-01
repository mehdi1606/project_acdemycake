package com.academy.service;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * The strawberry game of the maintenance screen: the highest score of all players, kept in
 * {@code app_settings}. Players are anonymous; nothing about them is stored.
 *
 * A round gets a one-time ticket when it starts. A score counts only with its ticket, and only if the
 * round lasted long enough to earn that many points, so a made-up score cannot simply be sent.
 */
@Slf4j
@Service
public class BerryGameService {

    public static final String KEY_BEST = "game.berry_best";
    /** A row takes about 0.96 s at the game's top speed and gives one point at most. */
    static final long MIN_MILLIS_PER_POINT = 850;
    static final int MAX_SCORE = 1000;

    private final NamedParameterJdbcTemplate jdbc;
    /** Ticket → when its round started. Bounded, so nobody can fill the memory with tickets. */
    private final Cache<UUID, Long> rounds = Caffeine.newBuilder().maximumSize(20_000).expireAfterWrite(Duration.ofMinutes(30)).build();

    public BerryGameService(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public int best() {
        List<String> v = jdbc.queryForList("SELECT setting_value FROM app_settings WHERE setting_key = :k", Map.of("k", KEY_BEST), String.class);
        try {
            return v.isEmpty() ? 0 : Integer.parseInt(v.get(0).trim());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    public UUID start() {
        UUID ticket = UUID.randomUUID();
        rounds.put(ticket, System.nanoTime());
        return ticket;
    }

    /** Ends a round. {@code top} tells whether this score is the new highest one. */
    public Map<String, Object> finish(UUID ticket, int score) {
        Long started = ticket == null ? null : rounds.asMap().remove(ticket); // a ticket serves once
        boolean top = started != null && plausible(score, (System.nanoTime() - started) / 1_000_000) && raise(score);
        if (top) log.info("Strawberry game: new highest score {}", score);
        return Map.of("best", best(), "top", top);
    }

    static boolean plausible(int score, long millis) {
        return score > 0 && score <= MAX_SCORE && millis >= score * MIN_MILLIS_PER_POINT;
    }

    /** Only ever goes up, in one statement: two players finishing together cannot lose the higher score. */
    boolean raise(int score) {
        return jdbc.update("""
                INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES (:k, :v, now())
                ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_at = now()
                WHERE CAST(app_settings.setting_value AS integer) < CAST(EXCLUDED.setting_value AS integer)""",
                Map.of("k", KEY_BEST, "v", Integer.toString(score))) > 0;
    }
}
