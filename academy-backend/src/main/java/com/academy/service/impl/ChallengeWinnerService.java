package com.academy.service.impl;

import com.academy.entity.Challenge;
import com.academy.entity.ChallengeEntry;
import com.academy.entity.CommunityPost;
import com.academy.entity.User;
import com.academy.entity.enums.NotificationType;
import com.academy.entity.enums.PostType;
import com.academy.repository.ChallengeEntryRepository;
import com.academy.repository.ChallengeRepository;
import com.academy.repository.ChallengeVoteRepository;
import com.academy.repository.CommunityPostRepository;
import com.academy.repository.UserRepository;
import com.academy.service.NotificationService;
import com.academy.service.SubscriptionService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

/**
 * Crowns a challenge's winner(s) once its results are out, with nobody at the keyboard:
 * the winner badge on their account, a free premium year, a pinned community post with
 * their cake, and a personal notification. Winner = the most points among cakes that reach
 * min_voters voters (removed and unconfirmed votes never count); an exact tie crowns all.
 * Second and third places get the silver and bronze badge and a notification (no premium year, no post).
 * Places follow the points: cakes on the same points share the place, and the next points are the next place.
 * Runs once per challenge (winners_awarded_at), from {@link ChallengeNoticeJob}.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ChallengeWinnerService {

    static final int PRIZE_YEARS = 1;

    private final ChallengeRepository challenges;
    private final ChallengeEntryRepository entries;
    private final ChallengeVoteRepository votes;
    private final CommunityPostRepository posts;
    private final UserRepository users;
    private final SubscriptionService subscriptions;
    private final NotificationService notifications;
    private final JdbcTemplate jdbc;

    public static String awardKey(Challenge c) {
        return "challenge-" + c.getSlug() + "-winner";
    }

    /** The award for a place: 1 = winner (gold), 2 = second (silver), 3 = third (bronze). */
    public static String awardKey(Challenge c, int place) {
        return "challenge-" + c.getSlug() + (place == 1 ? "-winner" : place == 2 ? "-second" : "-third");
    }

    /** The winning cakes (several only on an exact tie); empty when no cake qualifies. */
    @Transactional(readOnly = true)
    public List<ChallengeEntry> winners(Challenge c) {
        return podium(c).getOrDefault(1, List.of());
    }

    /** Places 1 to 3 among the cakes that qualify; cakes on the same points share a place. */
    @Transactional(readOnly = true)
    public Map<Integer, List<ChallengeEntry>> podium(Challenge c) {
        Map<UUID, long[]> score = new HashMap<>();
        for (Object[] row : votes.tally(c.getId())) {
            score.put((UUID) row[0], new long[]{((Number) row[1]).longValue(), ((Number) row[2]).longValue()});
        }
        int minVoters = c.getMinVoters() == null ? 0 : c.getMinVoters();
        List<ChallengeEntry> eligible = entries.findByChallengeIdAndStatus(c.getId(), ChallengeEntry.APPROVED).stream()
                .filter(e -> e.getUser() != null)
                .filter(e -> score.getOrDefault(e.getId(), new long[]{0, 0})[1] >= minVoters)
                .filter(e -> score.getOrDefault(e.getId(), new long[]{0, 0})[0] > 0)
                .toList();
        List<Long> levels = eligible.stream().map(e -> score.get(e.getId())[0]).distinct().sorted(Comparator.reverseOrder()).limit(3).toList();
        Map<Integer, List<ChallengeEntry>> out = new TreeMap<>();
        for (int i = 0; i < levels.size(); i++) {
            long pts = levels.get(i);
            out.put(i + 1, eligible.stream().filter(e -> score.get(e.getId())[0] == pts).toList());
        }
        return out;
    }

    @Transactional
    public void crown(Challenge c) {
        if (c.getWinnersAwardedAt() != null) return;
        c.setWinnersAwardedAt(Instant.now());
        challenges.save(c);
        Map<Integer, List<ChallengeEntry>> podium = podium(c);
        List<ChallengeEntry> won = podium.getOrDefault(1, List.of());
        if (won.isEmpty()) {
            log.warn("Challenge {}: no cake qualifies, no winner crowned", c.getSlug());
            return;
        }
        String key = awardKey(c);
        User author = officialAuthor();
        for (ChallengeEntry e : won) {
            User u = e.getUser();
            u.setAwards(addAward(u.getAwards(), key));
            users.save(u);
            subscriptions.grantPrize(u, PRIZE_YEARS, "PRIZE-" + c.getSlug());
            notifications.createNotification(u, "You won the New Year Cake Challenge 2027!",
                    "Congratulations! Your cake \u201c" + e.getTitle() + "\u201d is the champion. Your winner badge is on your profile "
                            + "and your free premium year has started.",
                    NotificationType.SYSTEM, "/challenge/cake/" + e.getId());
            if (author != null) posts.save(post(author, u, e));
            log.info("Challenge {}: winner {} ({})", c.getSlug(), u.getEmail(), e.getTitle());
        }
        for (int place = 2; place <= 3; place++) {
            String placeKey = awardKey(c, place);
            String which = place == 2 ? "second" : "third";
            for (ChallengeEntry e : podium.getOrDefault(place, List.of())) {
                User u = e.getUser();
                u.setAwards(addAward(u.getAwards(), placeKey));
                users.save(u);
                notifications.createNotification(u, "You placed " + which + " in the New Year Cake Challenge 2027!",
                        "Congratulations! Your cake \u201c" + e.getTitle() + "\u201d took " + which + " place. Your " + (place == 2 ? "silver" : "bronze")
                                + " badge is on your profile.",
                        NotificationType.SYSTEM, "/challenge/cake/" + e.getId());
                log.info("Challenge {}: {} place {} ({})", c.getSlug(), which, u.getEmail(), e.getTitle());
            }
        }
    }

    static String addAward(String current, String key) {
        LinkedHashSet<String> set = new LinkedHashSet<>();
        if (current != null) for (String k : current.split(",")) if (!k.isBlank()) set.add(k.trim());
        set.add(key);
        return String.join(",", set);
    }

    private CommunityPost post(User author, User winner, ChallengeEntry e) {
        String name = winner.getFullName() == null || winner.getFullName().isBlank() ? "our champion" : winner.getFullName().trim();
        String content = "\uD83C\uDFC6 " + name + " wins the New Year Cake Challenge 2027 with \u201c" + e.getTitle() + "\u201d!\n"
                + "Congratulations on this beautiful cake. The winner badge now shines on " + name + "'s profile and posts, "
                + "with a free premium year at the academy. Thank you to every baker and every voter.\n\n"
                + "\uD83C\uDFC6 " + name + " remporte le New Year Cake Challenge 2027 avec \u00AB " + e.getTitle() + " \u00BB !\n"
                + "Bravo pour ce magnifique g\u00E2teau. Le badge du gagnant brille d\u00E9sormais sur son profil et ses publications, "
                + "avec une ann\u00E9e premium offerte. Merci \u00E0 toutes les p\u00E2tissi\u00E8res, tous les p\u00E2tissiers et tous les votants.\n\n"
                + "\uD83C\uDFC6 \u0645\u0628\u0631\u0648\u0643 \u0644\u0640" + name + "\u060C \u0627\u0644\u0641\u0627\u0626\u0632(\u0629) \u0628\u062A\u062D\u062F\u064A \u0643\u064A\u0643\u0629 \u0631\u0623\u0633 \u0627\u0644\u0633\u0646\u0629 2027 \u0628\u0640\u00AB" + e.getTitle() + "\u00BB!\n"
                + "\u0628\u0627\u062F\u062C \u0627\u0644\u0628\u0637\u0648\u0644\u0629 \u064A\u0638\u0647\u0631 \u0627\u0644\u0622\u0646 \u0641\u064A \u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u0634\u062E\u0635\u064A \u0648\u0641\u064A \u0643\u0644 \u0645\u0646\u0634\u0648\u0631\u060C \u0645\u0639 \u0633\u0646\u0629 \u0628\u0631\u064A\u0645\u064A\u0648\u0645 \u0645\u062C\u0627\u0646\u064A\u0629. "
                + "\u0634\u0643\u0631\u0627\u064B \u0644\u062C\u0645\u064A\u0639 \u0627\u0644\u0645\u0634\u0627\u0631\u0643\u064A\u0646 \u0648\u0627\u0644\u0645\u0635\u0648\u062A\u064A\u0646 \uD83E\uDD0D\n\n"
                + "/challenge/cake/" + e.getId();
        return CommunityPost.builder()
                .user(author)
                .title("Champion of the New Year Cake Challenge 2027 \u00B7 " + name)
                .content(content)
                .imagesJson(e.getPhotosJson())
                .postType(PostType.SHOWCASE)
                .isPinned(true)
                .achievementText("Winner \u00B7 New Year Cake Challenge 2027")
                .achievementIcon("trophy")
                .build();
    }

    /** The academy's own account (oldest admin) signs the post. */
    private User officialAuthor() {
        List<UUID> ids = jdbc.queryForList(
                "SELECT id FROM users WHERE role = 'ADMIN' AND NOT is_deleted ORDER BY created_at LIMIT 1", UUID.class);
        return ids.isEmpty() ? null : users.findById(ids.get(0)).orElse(null);
    }
}
