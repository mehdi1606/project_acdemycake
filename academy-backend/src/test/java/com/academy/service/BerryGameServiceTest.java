package com.academy.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.util.*;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;

/** Runs against a throw-away PostgreSQL whose database name contains "berry_it". */
@EnabledIfEnvironmentVariable(named = "BERRY_IT_DB_URL", matches = ".*berry_it.*")
class BerryGameServiceTest {

    private final NamedParameterJdbcTemplate jdbc = new NamedParameterJdbcTemplate(
            new DriverManagerDataSource(System.getenv("BERRY_IT_DB_URL"), "postgres", "x"));
    private final BerryGameService game = new BerryGameService(jdbc);

    @BeforeEach
    void table() {
        jdbc.getJdbcTemplate().execute("DROP TABLE IF EXISTS app_settings; CREATE TABLE app_settings "
                + "(setting_key VARCHAR(100) PRIMARY KEY, setting_value TEXT NOT NULL, updated_at TIMESTAMP NOT NULL)");
    }

    @Test
    void keepsOnlyTheHighest() {
        assertEquals(0, game.best());
        assertTrue(game.raise(9));
        assertTrue(game.raise(12));   // as numbers, not as text
        assertFalse(game.raise(12));
        assertFalse(game.raise(9));
        assertEquals(12, game.best());
    }

    @Test
    void playersFinishingTogetherNeverLoseTheHighest() throws Exception {
        List<Integer> scores = new ArrayList<>();
        for (int i = 1; i <= 120; i++) scores.add(i);
        Collections.shuffle(scores);
        ExecutorService pool = Executors.newFixedThreadPool(16);
        List<Future<?>> all = new ArrayList<>();
        for (int s : scores) all.add(pool.submit(() -> game.raise(s)));
        for (Future<?> f : all) f.get();
        pool.shutdown();
        assertEquals(120, game.best());
    }

    @Test
    void aScoreNeedsItsTicketOnceAndEnoughTime() throws Exception {
        assertEquals(false, game.finish(UUID.randomUUID(), 5).get("top"));
        assertEquals(false, game.finish(null, 5).get("top"));
        assertEquals(false, game.finish(game.start(), 500).get("top")); // at once: impossible
        UUID t = game.start();
        Thread.sleep(900);
        assertEquals(Map.of("best", 1, "top", true), game.finish(t, 1));
        assertEquals(false, game.finish(t, 1).get("top"));
        assertEquals(1, game.best());
        assertFalse(BerryGameService.plausible(0, 9_999));
        assertFalse(BerryGameService.plausible(-3, 9_999));
        assertFalse(BerryGameService.plausible(1001, Long.MAX_VALUE));
        assertTrue(BerryGameService.plausible(140, 165_000)); // the fastest test player
    }
}
