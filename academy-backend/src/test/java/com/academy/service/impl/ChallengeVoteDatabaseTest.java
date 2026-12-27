package com.academy.service.impl;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

import java.sql.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

/**
 * The 3-votes-per-person rule against a real PostgreSQL: the V73 migration on existing votes (history
 * kept, only each person's first 3 still counted) and the allowance trigger under concurrent requests.
 *
 * Runs only when VOTE_IT_DB_URL points to a throw-away database whose name contains "vote_it" (its
 * public schema is dropped and rebuilt), e.g.
 * {@code VOTE_IT_DB_URL=jdbc:postgresql://localhost:5432/vote_it ./mvnw test -Dtest=ChallengeVoteDatabaseTest}
 */
@EnabledIfEnvironmentVariable(named = "VOTE_IT_DB_URL", matches = ".*vote_it.*")
class ChallengeVoteDatabaseTest {

    private static final String URL = System.getenv("VOTE_IT_DB_URL");
    private static final String USER = Optional.ofNullable(System.getenv("VOTE_IT_DB_USER")).orElse("postgres");
    private static final String PASS = Optional.ofNullable(System.getenv("VOTE_IT_DB_PASSWORD")).orElse("");

    private static UUID challengeId;
    private static long rowsRightAfterMigration;
    private static final List<UUID> cakes = new ArrayList<>();
    private static final Map<String, UUID> users = new HashMap<>();

    @BeforeAll
    static void migrateWithLegacyVotes() throws Exception {
        try (Connection c = connect(); Statement s = c.createStatement()) {
            s.execute("DROP SCHEMA public CASCADE");
            s.execute("CREATE SCHEMA public");
        }
        // the schema as it is in production before this change
        Flyway.configure().dataSource(URL, USER, PASS).target("72").load().migrate();

        try (Connection c = connect()) {
            challengeId = one(c, "SELECT id FROM challenges WHERE slug = 'new-year-cake-2027'");
            exec(c, "UPDATE challenges SET voting_open_at = now() - interval '1 day', voting_close_at = now() + interval '5 days', "
                    + "results_at = now() + interval '9 days' WHERE id = ?", challengeId);
            for (int i = 1; i <= 6; i++) {
                UUID baker = user(c, "baker" + i);
                cakes.add(one(c, "INSERT INTO challenge_entries (challenge_id, user_id, title, photos_json, status) "
                        + "VALUES (?, ?, 'Cake " + i + "', '[]', 'APPROVED') RETURNING id", challengeId, baker));
            }
            UUID amina = user(c, "amina");
            // an account that voted for 5 cakes before the rule
            for (int i = 0; i < 5; i++) legacyVote(c, i, amina, null, null, "41.250.0." + i, i);
            // a guest device that voted for 4 cakes with 4 different emails
            for (int i = 0; i < 4; i++) legacyVote(c, i, null, "device-1", "g" + i + "@gmail.com", null, 10 + i);
            // one guest email on two devices: 3 + 2 votes
            for (int i = 0; i < 3; i++) legacyVote(c, i, null, "device-2", "samir@gmail.com", null, 20 + i);
            for (int i = 3; i < 5; i++) legacyVote(c, i, null, "device-3", "samir@gmail.com", null, 20 + i);
            // an old email-link guest vote without a device, within the limit
            legacyVote(c, 0, null, null, "old@gmail.com", null, 30);
        }

        Flyway.configure().dataSource(URL, USER, PASS).load().migrate();
        try (Connection c = connect()) {
            rowsRightAfterMigration = count(c, "SELECT count(*) FROM challenge_votes");
        }
    }

    @Test
    void existingVotesAreKeptButOnlyEachPersonsFirstThreeStillCount() throws Exception {
        try (Connection c = connect()) {
            assertEquals(15, rowsRightAfterMigration, "no vote row is deleted");
            assertEquals(0, count(c, "SELECT count(*) FROM challenge_votes WHERE challenge_id IS NULL"));
            assertEquals(3, count(c, "SELECT votes_per_person FROM challenges WHERE id = ?", challengeId));

            UUID amina = users.get("amina");
            assertEquals(List.of(false, false, false, true, true), voidedInOrder(c, "voter_id = ?", amina));
            assertEquals(List.of(false, false, false, true), voidedInOrder(c, "device_hash = ?", "device-1"));
            assertEquals(List.of(false, false, false, true, true), voidedInOrder(c, "guest_email_norm = ?", "samir@gmail.com"));
            assertEquals(List.of(false), voidedInOrder(c, "guest_email_norm = ?", "old@gmail.com"));
            assertEquals(5, count(c, "SELECT count(*) FROM challenge_votes WHERE voided_reason LIKE 'Over the 3-vote limit%'"));
        }
    }

    @Test
    void theDatabaseRefusesAFourthVoteForAnAccountADeviceAndAnEmail() throws Exception {
        try (Connection c = connect()) {
            UUID nadia = user(c, "nadia");
            for (int i = 0; i < 3; i++) insertVote(c, i, nadia, null, null);
            SQLException ex = assertThrows(SQLException.class, () -> insertVote(c, 3, nadia, null, null));
            assertEquals("23514", ex.getSQLState());
            assertTrue(ex.getMessage().contains("allowance"));

            for (int i = 0; i < 3; i++) insertVote(c, i, null, "device-x", "x" + i + "@gmail.com");
            assertThrows(SQLException.class, () -> insertVote(c, 3, null, "device-x", "x3@gmail.com"), "same device, new email");

            for (int i = 0; i < 3; i++) insertVote(c, i, null, "device-y" + i, "yasmine@gmail.com");
            assertThrows(SQLException.class, () -> insertVote(c, 3, null, "device-y3", "yasmine@gmail.com"), "same email, new device");

            // already over the limit before the rule: no new vote either
            assertThrows(SQLException.class, () -> insertVote(c, 5, users.get("amina"), null, null));
        }
    }

    @Test
    void simultaneousRequestsNeverAddUpToMoreThanThree() throws Exception {
        UUID karim;
        try (Connection c = connect()) {
            karim = user(c, "karim");
        }
        // 24 requests at once for one account, spread over the 6 cakes; then the same for one guest device
        assertEquals(3, race(24, i -> {
            try (Connection k = connect()) { insertVote(k, i % 6, karim, null, null); }
        }));
        assertEquals(3, race(24, i -> {
            try (Connection k = connect()) { insertVote(k, i % 6, null, "device-race", "r" + i + "@gmail.com"); }
        }));
        try (Connection c = connect()) {
            assertEquals(3, count(c, "SELECT count(*) FROM challenge_votes WHERE voter_id = ?", karim));
            assertEquals(3, count(c, "SELECT count(*) FROM challenge_votes WHERE device_hash = 'device-race'"));
        }
    }

    @Test
    void theApplicationsLockQueryRunsOnPostgres() throws Exception {
        try (Connection c = connect()) {
            c.setAutoCommit(false);
            assertEquals(1, count(c, "SELECT count(*) FROM (SELECT pg_advisory_xact_lock(hashtextextended(?, 0))) l",
                    challengeId + "|u:" + UUID.randomUUID()));
            c.rollback();
        }
    }

    // ── helpers ──────────────────────────────────────────────────────────────────

    interface Attempt { void run(int i) throws Exception; }

    /** Starts n attempts at the same moment; returns how many succeeded. */
    private static int race(int n, Attempt attempt) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(n);
        CyclicBarrier start = new CyclicBarrier(n);
        AtomicInteger ok = new AtomicInteger();
        List<Future<?>> all = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            int k = i;
            all.add(pool.submit(() -> {
                start.await();
                try {
                    attempt.run(k);
                    ok.incrementAndGet();
                } catch (SQLException refused) { /* allowance or one-vote-per-cake */ }
                return null;
            }));
        }
        for (Future<?> f : all) f.get(30, TimeUnit.SECONDS);
        pool.shutdown();
        return ok.get();
    }

    private static void insertVote(Connection c, int cake, UUID voter, String device, String email) throws SQLException {
        exec(c, "INSERT INTO challenge_votes (entry_id, challenge_id, voter_id, points, voter_role, device_hash, guest_email, guest_email_norm) "
                + "VALUES (?, ?, ?, 1, ?, ?, ?, ?)", cakes.get(cake), challengeId, voter, voter == null ? "GUEST" : "STUDENT",
                device, email, email);
    }

    private static void legacyVote(Connection c, int cake, UUID voter, String device, String email, String ip, int minute)
            throws SQLException {
        exec(c, "INSERT INTO challenge_votes (entry_id, voter_id, points, voter_role, device_hash, guest_email, guest_email_norm, "
                + "ip_address, created_at) VALUES (?, ?, 1, ?, ?, ?, ?, ?, now() - interval '1 hour' + (? * interval '1 minute'))",
                cakes.get(cake), voter, voter == null ? "GUEST" : "STUDENT", device, email, email, ip, minute);
    }

    private static List<Boolean> voidedInOrder(Connection c, String where, Object value) throws SQLException {
        List<Boolean> out = new ArrayList<>();
        try (PreparedStatement p = c.prepareStatement("SELECT voided FROM challenge_votes WHERE " + where + " ORDER BY created_at, id")) {
            p.setObject(1, value);
            try (ResultSet r = p.executeQuery()) {
                while (r.next()) out.add(r.getBoolean(1));
            }
        }
        return out;
    }

    private static UUID user(Connection c, String name) throws SQLException {
        UUID id = one(c, "INSERT INTO users (email, password_hash, full_name, role) VALUES (?, 'x', ?, 'STUDENT') RETURNING id",
                name + "@example.com", name);
        users.put(name, id);
        return id;
    }

    private static Connection connect() throws SQLException {
        return DriverManager.getConnection(URL, USER, PASS);
    }

    private static void exec(Connection c, String sql, Object... args) throws SQLException {
        try (PreparedStatement p = c.prepareStatement(sql)) {
            for (int i = 0; i < args.length; i++) p.setObject(i + 1, args[i]);
            p.execute();
        }
    }

    private static UUID one(Connection c, String sql, Object... args) throws SQLException {
        try (PreparedStatement p = c.prepareStatement(sql)) {
            for (int i = 0; i < args.length; i++) p.setObject(i + 1, args[i]);
            try (ResultSet r = p.executeQuery()) {
                r.next();
                return (UUID) r.getObject(1);
            }
        }
    }

    private static long count(Connection c, String sql, Object... args) throws SQLException {
        try (PreparedStatement p = c.prepareStatement(sql)) {
            for (int i = 0; i < args.length; i++) p.setObject(i + 1, args[i]);
            try (ResultSet r = p.executeQuery()) {
                r.next();
                return r.getLong(1);
            }
        }
    }
}
