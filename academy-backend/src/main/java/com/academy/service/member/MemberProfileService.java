package com.academy.service.member;

import com.academy.dto.response.MemberProfileResponse;
import com.academy.dto.response.MemberProfileResponse.Check;
import com.academy.dto.response.UserResponse;
import com.academy.entity.Challenge;
import com.academy.entity.User;
import com.academy.entity.enums.UserRole;
import com.academy.exception.ResourceNotFoundException;
import com.academy.repository.ChallengeRegistrationRepository;
import com.academy.repository.ChallengeRepository;
import com.academy.repository.UserRepository;
import com.academy.service.impl.BadgeStatsService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

/**
 * A member's profile as other signed-in members see it.
 *
 * Never exposed: email, phone, scores. The badge level is worked out here with the
 * same ladder as config/badges.ts, so quiz and assignment marks never leave the server;
 * score requirements are sent as "met / not met" only.
 */
@Service
@RequiredArgsConstructor
public class MemberProfileService {

    private final UserRepository userRepository;
    private final BadgeStatsService badgeStatsService;
    private final ChallengeRepository challengeRepository;
    private final ChallengeRegistrationRepository challengeRegistrationRepository;
    private final BadgeLadder ladder;
    private final ObjectMapper mapper = new ObjectMapper();

    @Transactional(readOnly = true)
    public MemberProfileResponse getProfile(UUID memberId, UUID viewerId) {
        User user = userRepository.findById(memberId)
                .filter(u -> !Boolean.TRUE.equals(u.getIsDeleted()) && !Boolean.TRUE.equals(u.getIsBanned()))
                .orElseThrow(() -> new ResourceNotFoundException("Member", "id", memberId));

        UserResponse s = badgeStatsService.apply(UserResponse.fromEntity(user));
        UserRole role = user.getRole();

        BadgeLadder.Result badge = ladder.compute(user, s);
        int badgeId = badge.badgeId();
        boolean earned = badge.earned();
        Integer nextId = badge.nextBadgeId();
        List<Check> checks = badge.nextChecks();
        int percent = badge.nextPercent() == null ? 100 : badge.nextPercent();

        MemberProfileResponse.Challenge challenge = currentChallenge()
                .map(c -> MemberProfileResponse.Challenge.builder()
                        .slug(c.getSlug())
                        .registered(challengeRegistrationRepository.existsByChallengeIdAndUserId(c.getId(), user.getId()))
                        .build())
                .orElse(null);

        JsonNode social = parse(user.getSocialLinks());
        return MemberProfileResponse.builder()
                .id(user.getId())
                .fullName(user.getFullName())
                .avatarUrl(user.getAvatarUrl())
                .role(role.name())
                .memberSince(user.getCreatedAt())
                .badgeId(badgeId)
                .badgeEarned(earned)
                .nextBadgeId(nextId)
                .nextBadgePercent(nextId == null ? null : percent)
                .nextBadgeChecks(checks)
                .completedCourses(nz(s.getCompletedCourses()))
                .certificates(nz(s.getCertificates()))
                .masterclasses(nz(s.getCompletedMasterclasses()))
                .communityPosts(nz(s.getCommunityPosts()))
                .challenge(challenge)
                .instagram(safeLink(social, "instagram", "instagram.com"))
                .tiktok(safeLink(social, "tiktok", "tiktok.com"))
                .me(user.getId().equals(viewerId))
                .awards(user.getAwards() == null || user.getAwards().isBlank() ? List.of()
                        : java.util.Arrays.stream(user.getAwards().split(",")).map(String::trim).filter(k -> !k.isEmpty()).toList())
                .build();
    }

    private Optional<Challenge> currentChallenge() {
        return challengeRepository.findFirstByActiveTrueAndBannerUntilAfterOrderBySubmissionsOpenAtDesc(Instant.now());
    }

    private static int nz(Integer v) {
        return v == null ? 0 : v;
    }

    private JsonNode parse(String json) {
        try {
            return json == null || json.isBlank() ? mapper.createObjectNode() : mapper.readTree(json);
        } catch (Exception e) {
            return mapper.createObjectNode();
        }
    }

    /** Only real https links to the expected site (no javascript:, no look-alike domains). */
    static String safeLink(JsonNode social, String key, String domain) {
        String raw = social.path(key).asText("").trim();
        if (raw.isEmpty()) return null;
        if (!raw.toLowerCase(Locale.ROOT).startsWith("http")) raw = "https://" + raw;
        try {
            URI uri = URI.create(raw);
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
            boolean ok = ("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))
                    && (host.equals(domain) || host.endsWith("." + domain));
            return ok ? "https://" + host + (uri.getRawPath() == null ? "" : uri.getRawPath()) : null;
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
