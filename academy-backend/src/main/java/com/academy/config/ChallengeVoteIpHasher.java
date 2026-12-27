package com.academy.config;

import com.academy.service.impl.VoteGuard;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Challenge votes used to store the voter's raw IP address. At startup, every vote that still has
 * one gets the keyed hash instead ({@link VoteGuard#ipHash}) and the raw address is cleared.
 * Idempotent: once done, the query finds nothing. The secret is only known to the app, which is why
 * this runs here and not in the SQL migration.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ChallengeVoteIpHasher {

    private final JdbcTemplate jdbc;
    private final VoteGuard guard;

    @EventListener(ApplicationReadyEvent.class)
    public void hashStoredIps() {
        try {
            int total = 0;
            while (true) {
                List<Map<String, Object>> rows = jdbc.queryForList(
                        "SELECT id, ip_address FROM challenge_votes WHERE ip_address IS NOT NULL LIMIT 500");
                if (rows.isEmpty()) break;
                for (Map<String, Object> r : rows) {
                    jdbc.update("UPDATE challenge_votes SET ip_hash = COALESCE(ip_hash, ?), ip_address = NULL WHERE id = ?",
                            guard.ipHash((String) r.get("ip_address")), (UUID) r.get("id"));
                }
                total += rows.size();
            }
            if (total > 0) log.info("Challenge votes: replaced {} stored IP address(es) with their keyed hash", total);
        } catch (Exception e) {
            log.warn("Challenge votes: could not hash stored IP addresses yet: {}", e.getMessage());
        }
    }
}
