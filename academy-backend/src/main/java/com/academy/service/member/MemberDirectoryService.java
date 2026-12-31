package com.academy.service.member;

import com.academy.dto.response.UserResponse;
import com.academy.entity.User;
import com.academy.entity.enums.UserRole;
import com.academy.repository.UserRepository;
import com.academy.service.impl.BadgeStatsService;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Everyone's badge at a glance: the real badge next to names (community, reviews, chat),
 * the Members page and its leaderboard. Badges come from the same ladder as profiles.
 *
 * The full list is rebuilt at most every few minutes (a few hundred members, a handful
 * of grouped queries), so browsing the directory never recomputes anything.
 */
@Service
@RequiredArgsConstructor
public class MemberDirectoryService {

    private static final long TTL_SECONDS = 300;
    private static final int MAX_BATCH = 200;

    private final UserRepository userRepository;
    private final BadgeStatsService badgeStatsService;
    private final BadgeLadder ladder;
    private final NamedParameterJdbcTemplate jdbc;

    /** One member as shown in lists. No contact details, no marks. */
    public record Entry(UUID id, String fullName, String avatarUrl, String role, int badgeId, boolean badgeEarned,
                        LocalDateTime memberSince, int completedCourses, int certificates, int contributions,
                        int monthActivity) {}

    /** A member's badge level, plus the awards they won (e.g. a challenge winner badge). */
    public record Badge(int badgeId, boolean earned, List<String> awards) {}

    /** Awards of these members, read straight from the users table (they are rare and change once). */
    private Map<UUID, List<String>> awards(Collection<UUID> ids) {
        Map<UUID, List<String>> out = new HashMap<>();
        for (User u : userRepository.findAllById(ids)) {
            if (u.getAwards() == null || u.getAwards().isBlank()) continue;
            out.put(u.getId(), Arrays.stream(u.getAwards().split(",")).map(String::trim).filter(k -> !k.isEmpty()).toList());
        }
        return out;
    }

    private volatile List<Entry> snapshot = List.of();
    private volatile Instant builtAt = Instant.EPOCH;

    /** Real badges for the given members (unknown or removed accounts are left out). */
    @Transactional(readOnly = true)
    public Map<UUID, Badge> badges(Collection<UUID> ids) {
        Map<UUID, Badge> out = new HashMap<>();
        List<UUID> wanted = ids.stream().filter(Objects::nonNull).distinct().limit(MAX_BATCH).toList();
        if (wanted.isEmpty()) return out;
        // Reuse the directory snapshot when it is fresh enough.
        Map<UUID, List<String>> won = awards(wanted);
        if (fresh()) {
            Set<UUID> want = new HashSet<>(wanted);
            for (Entry e : snapshot) if (want.contains(e.id())) out.put(e.id(), new Badge(e.badgeId(), e.badgeEarned(), won.getOrDefault(e.id(), List.of())));
            if (out.size() == want.size()) return out;
        }
        List<User> users = userRepository.findAllById(wanted).stream().filter(MemberDirectoryService::visible).toList();
        Map<UUID, UserResponse> stats = stats(users);
        for (User u : users) {
            BadgeLadder.Result r = ladder.compute(u, stats.get(u.getId()));
            out.put(u.getId(), new Badge(r.badgeId(), r.earned(), won.getOrDefault(u.getId(), List.of())));
        }
        return out;
    }

    /** Members page: search by name, highest badges first. */
    @Transactional(readOnly = true)
    public Map<String, Object> page(String search, String role, int page, int size) {
        List<Entry> all = all();
        String q = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        List<Entry> filtered = all.stream()
                .filter(e -> q.isEmpty() || (e.fullName() != null && e.fullName().toLowerCase(Locale.ROOT).contains(q)))
                .filter(e -> role == null || role.isBlank() || role.equalsIgnoreCase(e.role()))
                .toList();
        int pageSize = Math.max(1, Math.min(60, size));
        int from = Math.min(filtered.size(), Math.max(0, page) * pageSize);
        int to = Math.min(filtered.size(), from + pageSize);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("content", filtered.subList(from, to));
        body.put("totalElements", filtered.size());
        body.put("page", page);
        body.put("size", pageSize);
        return body;
    }

    /** Leaderboard: students with the highest badges, and the most active students this month. */
    @Transactional(readOnly = true)
    public Map<String, Object> leaderboard() {
        List<Entry> students = all().stream().filter(e -> "STUDENT".equals(e.role()) && e.badgeEarned()).toList();
        List<Entry> top = students.stream().limit(10).toList(); // already sorted by badge
        List<Entry> active = students.stream()
                .filter(e -> e.monthActivity() > 0)
                .sorted(Comparator.comparingInt(Entry::monthActivity).reversed()
                        .thenComparing(Comparator.comparingInt(Entry::badgeId).reversed()))
                .limit(10).toList();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("topBadges", top);
        body.put("mostActive", active);
        body.put("month", LocalDate.now().withDayOfMonth(1).toString());
        return body;
    }

    // ── snapshot ──────────────────────────────────────────────────────────────

    private boolean fresh() {
        return Instant.now().isBefore(builtAt.plusSeconds(TTL_SECONDS)) && !snapshot.isEmpty();
    }

    private List<Entry> all() {
        if (fresh()) return snapshot;
        synchronized (this) {
            if (fresh()) return snapshot;
            List<User> users = userRepository.findByIsDeletedFalse().stream().filter(MemberDirectoryService::visible).toList();
            Map<UUID, UserResponse> stats = stats(users);
            Map<UUID, Integer> month = monthActivity(users.stream().map(User::getId).toList());
            List<Entry> list = new ArrayList<>(users.size());
            for (User u : users) {
                UserResponse s = stats.get(u.getId());
                BadgeLadder.Result r = ladder.compute(u, s);
                list.add(new Entry(u.getId(), u.getFullName(), u.getAvatarUrl(), u.getRole().name(),
                        r.badgeId(), r.earned(), u.getCreatedAt(),
                        BadgeLadder.nz(s.getCompletedCourses()), BadgeLadder.nz(s.getCertificates()),
                        BadgeLadder.nz(s.getCommunityContributions()) + BadgeLadder.nz(s.getReviews()),
                        month.getOrDefault(u.getId(), 0)));
            }
            // Staff first (instructors, team), then students by badge, then the most engaged.
            list.sort(Comparator.comparingInt(MemberDirectoryService::rankOf).reversed()
                    .thenComparing(Comparator.comparingInt(Entry::certificates).reversed())
                    .thenComparing(Comparator.comparingInt(Entry::contributions).reversed())
                    .thenComparing(e -> e.fullName() == null ? "" : e.fullName().toLowerCase(Locale.ROOT)));
            snapshot = List.copyOf(list);
            builtAt = Instant.now();
            return snapshot;
        }
    }

    /** 9 admin, 8 instructor, then the student ladder (a still-unearned Apprentice ranks lowest). */
    private static int rankOf(Entry e) {
        return e.badgeEarned() ? e.badgeId() : 0;
    }

    private Map<UUID, UserResponse> stats(List<User> users) {
        List<UserResponse> responses = users.stream().map(UserResponse::fromEntity).toList();
        if (!responses.isEmpty()) badgeStatsService.apply(responses);
        Map<UUID, UserResponse> out = new HashMap<>();
        for (UserResponse r : responses) out.put(r.getId(), r);
        return out;
    }

    /** Lessons finished + community posts and comments since the 1st of this month. */
    private Map<UUID, Integer> monthActivity(List<UUID> ids) {
        Map<UUID, Integer> out = new HashMap<>();
        if (ids.isEmpty()) return out;
        MapSqlParameterSource p = new MapSqlParameterSource()
                .addValue("ids", ids)
                .addValue("since", LocalDate.now().withDayOfMonth(1).atStartOfDay());
        String sql = """
                SELECT x.uid, COUNT(*) FROM (
                  SELECT user_id AS uid FROM lesson_progress WHERE is_completed = true AND completed_at >= :since
                  UNION ALL SELECT user_id FROM community_posts WHERE is_deleted = false AND created_at >= :since
                  UNION ALL SELECT user_id FROM community_comments WHERE is_deleted = false AND created_at >= :since
                ) x WHERE x.uid IN (:ids) GROUP BY x.uid""";
        jdbc.query(sql, p, rs -> { out.put(rs.getObject(1, UUID.class), rs.getInt(2)); });
        return out;
    }

    private static boolean visible(User u) {
        return !Boolean.TRUE.equals(u.getIsDeleted()) && !Boolean.TRUE.equals(u.getIsBanned()) && u.getRole() != null;
    }
}
