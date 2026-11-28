package com.academy.service.member;

import com.academy.dto.response.MemberProfileResponse.Check;
import com.academy.dto.response.UserResponse;
import com.academy.entity.User;
import com.academy.entity.enums.UserRole;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * The badge ladder, worked out on the server — keep in step with template/src/config/badges.ts.
 * Takes the numbers from BadgeStatsService; quiz and assignment marks never leave the server
 * (score requirements come back as "met / not met" only).
 */
@Component
public class BadgeLadder {

    private record Level(int id, Integer certificates, Integer enrolledCourses, Integer completedLessons, boolean emailVerified,
                         Integer quizAvg, Integer activeWeeks, Integer bestAssignment, Integer avgAssignment,
                         Integer shareOrReview, Integer contributions, Integer masterclasses, Integer days, boolean chefApproval) {}

    private static final List<Level> LADDER = List.of(
            new Level(1, null, 1, 1, true, null, null, null, null, null, null, null, null, false),
            new Level(2, 3, null, null, false, null, null, null, null, null, null, null, 60, false),
            new Level(3, 3, null, null, false, 75, 8, null, null, 10, null, null, 120, false),
            new Level(4, 6, null, null, false, null, null, 90, null, 20, null, null, 180, false),
            new Level(5, 6, null, null, false, 88, null, null, 88, null, null, 2, 270, false),
            new Level(6, 10, null, null, false, null, null, null, 95, null, 50, 3, 365, false),
            new Level(7, 10, null, null, false, null, null, null, 98, null, 100, 5, 730, true)
    );

    /** badgeId: 1-7 students, 8 instructor, 9 admin. earned=false while a student is still on Apprentice. */
    public record Result(int badgeId, boolean earned, Integer nextBadgeId, Integer nextPercent, List<Check> nextChecks) {}

    /** Badge only (lists): skips building the next-level checklist. */
    public int badgeId(User u, UserResponse s) {
        return compute(u, s, false).badgeId();
    }

    public Result compute(User u, UserResponse s) {
        return compute(u, s, true);
    }

    private Result compute(User u, UserResponse s, boolean withNext) {
        if (u.getRole() == UserRole.ADMIN) return new Result(9, true, null, null, List.of());
        if (u.getRole() == UserRole.INSTRUCTOR) return new Result(8, true, null, null, List.of());
        int level = 0;
        for (Level l : LADDER) {
            if (!checks(l, s, u).stream().allMatch(Check::isMet)) break;
            level = l.id();
        }
        int floor = Math.min(7, Math.max(0, u.getBadgeFloor() == null ? 0 : u.getBadgeFloor()));
        level = Math.max(level, floor);
        int next = level < 1 ? 1 : (level >= 7 ? 0 : level + 1);
        if (!withNext || next == 0) {
            return new Result(Math.max(1, level), level >= 1, next == 0 ? null : next, null, List.of());
        }
        List<Check> c = checks(LADDER.get(next - 1), s, u);
        return new Result(Math.max(1, level), level >= 1, next, percent(c), c);
    }

    private List<Check> checks(Level l, UserResponse s, User u) {
        List<Check> out = new ArrayList<>();
        if (l.emailVerified()) count(out, "emailVerified", Boolean.TRUE.equals(u.getIsEmailVerified()) ? 1 : 0, 1);
        if (l.enrolledCourses() != null) count(out, "enrolledCourses", nz(s.getEnrolledCourses()), l.enrolledCourses());
        if (l.completedLessons() != null) count(out, "completedLessons", nz(s.getCompletedLessons()), l.completedLessons());
        if (l.certificates() != null) count(out, "certificates", nz(s.getCertificates()), l.certificates());
        if (l.quizAvg() != null) score(out, "quizAvg", s.getAvgQuizScore(), l.quizAvg());
        if (l.activeWeeks() != null) count(out, "activeWeeks", nz(s.getActiveWeeks()), l.activeWeeks());
        if (l.bestAssignment() != null) score(out, "bestAssignment", s.getBestAssignmentScore(), l.bestAssignment());
        if (l.avgAssignment() != null) score(out, "avgAssignment", s.getAvgAssignmentScore(), l.avgAssignment());
        if (l.shareOrReview() != null) count(out, "shareOrReview", nz(s.getCommunityPosts()) + nz(s.getReviews()), l.shareOrReview());
        if (l.contributions() != null) count(out, "contributions", nz(s.getCommunityContributions()), l.contributions());
        if (l.masterclasses() != null) count(out, "masterclasses", nz(s.getCompletedMasterclasses()), l.masterclasses());
        if (l.days() != null) count(out, "days", days(u.getCreatedAt()), l.days());
        if (l.chefApproval()) out.add(Check.builder().kind("chefApproval").met(u.getEliteApprovedAt() != null).build());
        return out;
    }

    private static void count(List<Check> out, String kind, int have, int need) {
        out.add(Check.builder().kind(kind).have(have).need(need).met(have >= need).build());
    }

    private static void score(List<Check> out, String kind, Integer have, int need) {
        out.add(Check.builder().kind(kind).need(need).met(have != null && have >= need).build());
    }

    private static int percent(List<Check> checks) {
        if (checks.isEmpty()) return 100;
        double sum = 0;
        for (Check c : checks) {
            if (c.getHave() != null && c.getNeed() != null && c.getNeed() > 0) {
                sum += Math.min(1.0, (double) c.getHave() / c.getNeed());
            } else {
                sum += c.isMet() ? 1 : 0;
            }
        }
        return (int) Math.round(sum / checks.size() * 100);
    }

    private static int days(LocalDateTime since) {
        if (since == null) return 0;
        return (int) Math.max(0, Duration.between(since, LocalDateTime.now()).toDays());
    }

    static int nz(Integer v) {
        return v == null ? 0 : v;
    }
}
