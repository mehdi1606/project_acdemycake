package com.academy.service.impl;

import com.academy.entity.Challenge;
import com.academy.entity.ChallengeEntry;
import com.academy.entity.ChallengeVote;
import com.academy.entity.User;
import com.academy.entity.enums.UserRole;
import com.academy.exception.BadRequestException;
import com.academy.exception.ForbiddenException;
import com.academy.repository.*;
import com.academy.service.EmailService;
import com.academy.service.FileStorageService;
import com.academy.service.NotificationService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Guest votes in the cake challenge: who may vote, how often, and when a vote counts. */
class ChallengeGuestVoteTest {

    private ChallengeRepository challenges;
    private ChallengeEntryRepository entries;
    private ChallengeVoteRepository votes;
    private UserRepository users;
    private EmailService mail;
    private ChallengeService service;
    private Challenge challenge;
    private ChallengeEntry entry;
    private final UUID entryId = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        challenges = mock(ChallengeRepository.class);
        entries = mock(ChallengeEntryRepository.class);
        votes = mock(ChallengeVoteRepository.class);
        users = mock(UserRepository.class);
        mail = mock(EmailService.class);
        service = new ChallengeService(challenges, mock(ChallengeRegistrationRepository.class), entries, votes,
                mock(FileStorageService.class), mock(NotificationService.class), new ObjectMapper(), users, mail);
        ReflectionTestUtils.setField(service, "frontendUrl", "https://www.saralowe.ma/");

        challenge = new Challenge();
        challenge.setId(UUID.randomUUID());
        challenge.setSlug("new-year-cake-2027");
        Instant now = Instant.now();
        challenge.setSubmissionsOpenAt(now.minus(30, ChronoUnit.DAYS));
        challenge.setSubmissionsCloseAt(now.minus(2, ChronoUnit.DAYS));
        challenge.setVotingOpenAt(now.minus(1, ChronoUnit.DAYS));
        challenge.setVotingCloseAt(now.plus(5, ChronoUnit.DAYS));
        challenge.setResultsAt(now.plus(9, ChronoUnit.DAYS));
        challenge.setBannerUntil(now.plus(20, ChronoUnit.DAYS));
        when(challenges.findBySlug("new-year-cake-2027")).thenReturn(Optional.of(challenge));

        User author = User.builder().email("Baker@Example.com").fullName("Baker").role(UserRole.STUDENT).build();
        author.setId(UUID.randomUUID());
        entry = new ChallengeEntry();
        entry.setId(entryId);
        entry.setChallenge(challenge);
        entry.setUser(author);
        entry.setTitle("Midnight Gold");
        entry.setStatus(ChallengeEntry.APPROVED);
        when(entries.findById(entryId)).thenReturn(Optional.of(entry));
        when(votes.findByEntryIdAndGuestEmailNorm(any(), any())).thenReturn(Optional.empty());
        when(votes.saveAndFlush(any())).thenAnswer(i -> i.getArgument(0));
    }

    private ChallengeService.GuestVoteResult vote(String email) {
        return service.guestVote("new-year-cake-2027", entryId, "Salma", "Bennani", email, null, "41.250.1.2", "test", "dev-1");
    }

    @Test
    void emailsOfTheSameInboxGiveTheSameKey() {
        assertEquals("salmabennani@gmail.com", ChallengeService.normalizeEmail(" Salma.Bennani+vote@GoogleMail.com "));
        assertEquals("salma@yahoo.fr", ChallengeService.normalizeEmail("SALMA+2@yahoo.fr"));
        assertEquals("s.a@outlook.com", ChallengeService.normalizeEmail("s.a@outlook.com"));
    }

    @Test
    void aGuestVoteCountsAtOnceWithoutAnyEmail() {
        ChallengeService.GuestVoteResult r = vote("Salma.Bennani@gmail.com");
        assertEquals("VOTED", r.status());
        ArgumentCaptor<ChallengeVote> saved = ArgumentCaptor.forClass(ChallengeVote.class);
        verify(votes).saveAndFlush(saved.capture());
        ChallengeVote v = saved.getValue();
        assertFalse(v.getPending());
        assertNotNull(v.getConfirmedAt());
        assertNull(v.getVoter());
        assertEquals(1, v.getPoints());
        assertEquals("GUEST", v.getVoterRole());
        assertEquals("Salma", v.getGuestFirstName());
        assertEquals("Bennani", v.getGuestLastName());
        assertEquals("salmabennani@gmail.com", v.getGuestEmailNorm());
        assertEquals("41.250.1.2", v.getIpAddress());
        assertEquals("dev-1", v.getDeviceHash());
        verifyNoInteractions(mail);
    }

    @Test
    void theSameDeviceCannotVoteTwiceForACake() {
        when(votes.existsByEntryIdAndDeviceHash(entryId, "dev-1")).thenReturn(true);
        BadRequestException ex = assertThrows(BadRequestException.class, () -> vote("other.person@gmail.com"));
        assertTrue(ex.getMessage().startsWith("ALREADY_VOTED"));
        verify(votes, never()).saveAndFlush(any());
    }

    @Test
    void aDeviceCookieIsLongRandomAndStoredOnlyAsAHash() {
        String a = ChallengeService.newDeviceToken(), b = ChallengeService.newDeviceToken();
        assertNotEquals(a, b);
        assertTrue(a.matches("[A-Za-z0-9_-]{40,}"));
        assertEquals(64, ChallengeService.sha256(a).length());
    }

    @Test
    void theSameEmailCannotVoteTwiceForACake() {
        ChallengeVote done = new ChallengeVote();
        done.setPending(false);
        done.setVoided(false);
        when(votes.findByEntryIdAndGuestEmailNorm(entryId, "salma@gmail.com")).thenReturn(Optional.of(done));
        BadRequestException ex = assertThrows(BadRequestException.class, () -> vote("s.a.l.m.a+x@gmail.com"));
        assertTrue(ex.getMessage().startsWith("ALREADY_VOTED"));
        verify(votes, never()).saveAndFlush(any());
    }

    @Test
    void twoRequestsAtTheSameTimeAreStoppedByTheDatabase() {
        when(votes.saveAndFlush(any())).thenThrow(new DataIntegrityViolationException("uq_challenge_vote_guest"));
        BadRequestException ex = assertThrows(BadRequestException.class, () -> vote("salma@gmail.com"));
        assertTrue(ex.getMessage().startsWith("ALREADY_VOTED"));
    }

    @Test
    void aVoteStillMarkedWaitingAlsoBlocksASecondOne() {
        ChallengeVote waiting = new ChallengeVote();
        waiting.setPending(true);
        waiting.setVoided(false);
        when(votes.findByEntryIdAndGuestEmailNorm(entryId, "salma@gmail.com")).thenReturn(Optional.of(waiting));
        BadRequestException ex = assertThrows(BadRequestException.class, () -> vote("salma@gmail.com"));
        assertTrue(ex.getMessage().startsWith("ALREADY_VOTED"));
        verify(votes, never()).saveAndFlush(any());
    }

    @Test
    void anEmailWithAnAccountMustSignIn() {
        when(users.existsByEmailIgnoreCase("member@gmail.com")).thenReturn(true);
        BadRequestException ex = assertThrows(BadRequestException.class, () -> vote("member@gmail.com"));
        assertTrue(ex.getMessage().startsWith("HAS_ACCOUNT"));
    }

    @Test
    void theAuthorCannotVoteForTheirOwnCakeAsAGuest() {
        assertThrows(ForbiddenException.class, () -> vote("baker@example.com"));
    }

    @Test
    void oneConnectionHasALimitPerCake() {
        when(votes.countGuestVotesFromIp(entryId, "41.250.1.2")).thenReturn((long) ChallengeService.GUEST_VOTES_PER_IP_PER_CAKE);
        BadRequestException ex = assertThrows(BadRequestException.class, () -> vote("salma@gmail.com"));
        assertTrue(ex.getMessage().startsWith("TOO_MANY"));
    }

    @Test
    void badInputIsRefused() {
        assertThrows(BadRequestException.class, () -> vote("not-an-email"));
        assertThrows(BadRequestException.class, () -> vote("x@yopmail.com"));
        assertThrows(BadRequestException.class,
                () -> service.guestVote("new-year-cake-2027", entryId, "S", "Bennani", "s@gmail.com", null, "1.1.1.1", null, null));
        assertThrows(BadRequestException.class,
                () -> service.guestVote("new-year-cake-2027", entryId, "<script>", "Bennani", "s@gmail.com", null, "1.1.1.1", null, null));
    }

    @Test
    void aBotFillingTheHiddenFieldIsIgnoredSilently() {
        assertEquals("VOTED", service.guestVote("new-year-cake-2027", entryId, "A", "B", "x", "http://spam", "1.1.1.1", null, null).status());
        verifyNoInteractions(mail);
        verify(votes, never()).saveAndFlush(any());
    }

    @Test
    void noGuestVotesOutsideTheVotingWeek() {
        challenge.setVotingCloseAt(Instant.now().minus(1, ChronoUnit.HOURS));
        challenge.setResultsAt(Instant.now().plus(2, ChronoUnit.DAYS));
        assertThrows(BadRequestException.class, () -> vote("salma@gmail.com"));
    }

    @Test
    void theEmailLinkMakesTheVoteCountOnce() {
        ChallengeVote v = new ChallengeVote();
        v.setEntry(entry);
        v.setPending(true);
        v.setVoided(false);
        v.setConfirmExpiresAt(LocalDateTime.now().plusHours(1));
        when(votes.findByConfirmTokenHash(ChallengeService.sha256("tok"))).thenReturn(Optional.of(v));
        assertEquals("CONFIRMED", service.confirmGuestVote("tok").status());
        assertFalse(v.getPending());
        assertNotNull(v.getConfirmedAt());
        assertEquals("ALREADY_CONFIRMED", service.confirmGuestVote("tok").status());
    }

    @Test
    void anExpiredOrUnknownLinkIsRefused() {
        ChallengeVote v = new ChallengeVote();
        v.setEntry(entry);
        v.setPending(true);
        v.setVoided(false);
        v.setConfirmExpiresAt(LocalDateTime.now().minusMinutes(1));
        when(votes.findByConfirmTokenHash(ChallengeService.sha256("old"))).thenReturn(Optional.of(v));
        assertThrows(BadRequestException.class, () -> service.confirmGuestVote("old"));
        assertTrue(v.getPending());
        when(votes.findByConfirmTokenHash(ChallengeService.sha256("nope"))).thenReturn(Optional.empty());
        assertThrows(BadRequestException.class, () -> service.confirmGuestVote("nope"));
    }

    @Test
    void anAccountCannotAddAVoteForACakeItsEmailAlreadyVotedForAsAGuest() {
        User member = User.builder().email("Salma@gmail.com").fullName("Salma").role(UserRole.STUDENT)
                .isEmailVerified(true).isBanned(false).build();
        member.setId(UUID.randomUUID());
        when(votes.findByEntryIdAndVoterId(entryId, member.getId())).thenReturn(Optional.empty());
        when(votes.findByEntryIdAndGuestEmailNorm(entryId, "salma@gmail.com")).thenReturn(Optional.of(new ChallengeVote()));
        BadRequestException ex = assertThrows(BadRequestException.class,
                () -> service.vote("new-year-cake-2027", entryId, member, "1.1.1.1"));
        assertTrue(ex.getMessage().startsWith("ALREADY_VOTED"));
    }
}
