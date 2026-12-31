package com.academy.service.impl;

import com.academy.entity.Challenge;
import com.academy.entity.ChallengeEntry;
import com.academy.entity.CommunityPost;
import com.academy.entity.User;
import com.academy.entity.enums.UserRole;
import com.academy.repository.*;
import com.academy.service.NotificationService;
import com.academy.service.SubscriptionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.LocalDateTime;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ChallengeWinnerServiceTest {

    private ChallengeEntryRepository entries;
    private ChallengeVoteRepository votes;
    private CommunityPostRepository posts;
    private UserRepository users;
    private SubscriptionService subscriptions;
    private JdbcTemplate jdbc;
    private ChallengeWinnerService service;
    private Challenge challenge;
    private final User admin = user("Academy", UserRole.ADMIN);

    @BeforeEach
    void setUp() {
        entries = mock(ChallengeEntryRepository.class);
        votes = mock(ChallengeVoteRepository.class);
        posts = mock(CommunityPostRepository.class);
        users = mock(UserRepository.class);
        subscriptions = mock(SubscriptionService.class);
        jdbc = mock(JdbcTemplate.class);
        service = new ChallengeWinnerService(mock(ChallengeRepository.class), entries, votes, posts, users, subscriptions,
                mock(NotificationService.class), jdbc);
        challenge = new Challenge();
        challenge.setId(UUID.randomUUID());
        challenge.setSlug("new-year-cake-2027");
        challenge.setMinVoters(3);
        when(jdbc.queryForList(anyString(), eq(UUID.class))).thenReturn(List.of(admin.getId()));
        when(users.findById(admin.getId())).thenReturn(Optional.of(admin));
    }

    private static User user(String name, UserRole role) {
        User u = User.builder().email(name.toLowerCase() + "@example.com").fullName(name).role(role).build();
        u.setId(UUID.randomUUID());
        return u;
    }

    private ChallengeEntry cake(String title, User owner) {
        ChallengeEntry e = new ChallengeEntry();
        e.setId(UUID.randomUUID());
        e.setChallenge(challenge);
        e.setUser(owner);
        e.setTitle(title);
        e.setStatus(ChallengeEntry.APPROVED);
        e.setPhotosJson("[\"/files/challenge/a.jpg\"]");
        e.setCreatedAt(LocalDateTime.now());
        return e;
    }

    private void scores(Object[]... rows) {
        when(votes.tally(challenge.getId())).thenReturn(Arrays.asList(rows));
    }

    @Test
    void theMostPointsWinsAmongCakesWithEnoughVoters() {
        User a = user("Amal", UserRole.STUDENT), b = user("Badia", UserRole.STUDENT), c = user("Chama", UserRole.STUDENT);
        ChallengeEntry ea = cake("A", a), eb = cake("B", b), ec = cake("C", c);
        when(entries.findByChallengeIdAndStatus(challenge.getId(), ChallengeEntry.APPROVED)).thenReturn(List.of(ea, eb, ec));
        // C has the most points but only 2 voters: it cannot win.
        scores(new Object[]{ea.getId(), 120L, 90L}, new Object[]{eb.getId(), 150L, 60L}, new Object[]{ec.getId(), 400L, 2L});
        assertEquals(List.of(eb), service.winners(challenge));
    }

    @Test
    void crowningGivesTheBadgeAPremiumYearAndAPinnedPostOnlyOnce() {
        User b = user("Badia", UserRole.STUDENT);
        b.setAwards("older-award");
        ChallengeEntry eb = cake("Midnight Gold", b);
        when(entries.findByChallengeIdAndStatus(challenge.getId(), ChallengeEntry.APPROVED)).thenReturn(List.of(eb));
        scores(new Object[]{eb.getId(), 150L, 60L});

        service.crown(challenge);
        assertEquals("older-award,challenge-new-year-cake-2027-winner", b.getAwards());
        verify(subscriptions).grantPrize(b, 1, "PRIZE-new-year-cake-2027");
        ArgumentCaptor<CommunityPost> post = ArgumentCaptor.forClass(CommunityPost.class);
        verify(posts).save(post.capture());
        assertTrue(post.getValue().getIsPinned());
        assertEquals(admin, post.getValue().getUser());
        assertEquals("[\"/files/challenge/a.jpg\"]", post.getValue().getImagesJson());
        assertTrue(post.getValue().getContent().contains("Badia"));
        assertNotNull(challenge.getWinnersAwardedAt());

        service.crown(challenge); // the job runs every minute: nothing twice
        verify(subscriptions, times(1)).grantPrize(any(), anyInt(), any());
        verify(posts, times(1)).save(any());
    }

    @Test
    void anExactTieCrownsBothAndNoQualifiedCakeCrownsNobody() {
        User a = user("Amal", UserRole.STUDENT), b = user("Badia", UserRole.STUDENT);
        ChallengeEntry ea = cake("A", a), eb = cake("B", b);
        when(entries.findByChallengeIdAndStatus(challenge.getId(), ChallengeEntry.APPROVED)).thenReturn(List.of(ea, eb));
        scores(new Object[]{ea.getId(), 150L, 9L}, new Object[]{eb.getId(), 150L, 12L});
        assertEquals(2, service.winners(challenge).size());

        scores(new Object[]{ea.getId(), 150L, 1L});
        service.crown(challenge);
        verifyNoInteractions(subscriptions);
        verify(posts, never()).save(any());
    }

    @Test
    void secondAndThirdGetSilverAndBronzeTiesSharingAPlace() {
        User a = user("Amal", UserRole.STUDENT), b = user("Badia", UserRole.STUDENT), c = user("Chama", UserRole.STUDENT),
             d = user("Dounia", UserRole.STUDENT), e = user("Hiba", UserRole.STUDENT), f = user("Fatima", UserRole.STUDENT);
        ChallengeEntry ea = cake("A", a), eb = cake("B", b), ec = cake("C", c), ed = cake("D", d), ee = cake("E", e), ef = cake("F", f);
        when(entries.findByChallengeIdAndStatus(challenge.getId(), ChallengeEntry.APPROVED)).thenReturn(List.of(ea, eb, ec, ed, ee, ef));
        // A first; B and C tie for second; D third; E fourth gets nothing; F has too few voters.
        scores(new Object[]{ea.getId(), 300L, 50L}, new Object[]{eb.getId(), 200L, 40L}, new Object[]{ec.getId(), 200L, 30L},
               new Object[]{ed.getId(), 150L, 20L}, new Object[]{ee.getId(), 100L, 10L}, new Object[]{ef.getId(), 999L, 2L});
        service.crown(challenge);
        assertEquals("challenge-new-year-cake-2027-winner", a.getAwards());
        assertEquals("challenge-new-year-cake-2027-second", b.getAwards());
        assertEquals("challenge-new-year-cake-2027-second", c.getAwards());
        assertEquals("challenge-new-year-cake-2027-third", d.getAwards());
        assertNull(e.getAwards());
        assertNull(f.getAwards());
        verify(subscriptions, times(1)).grantPrize(any(), anyInt(), any()); // the premium year is for the winner only
        verify(posts, times(1)).save(any());
    }

    @Test
    void anAwardIsNeverAddedTwice() {
        assertEquals("x", ChallengeWinnerService.addAward("x", "x"));
        assertEquals("x", ChallengeWinnerService.addAward(null, "x"));
        assertEquals("a,x", ChallengeWinnerService.addAward("a, ,x", "x"));
    }
}
