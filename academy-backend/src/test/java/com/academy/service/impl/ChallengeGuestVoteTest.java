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
import org.mockito.InOrder;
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

/** Votes in the cake challenge: who may vote, the 3-votes-per-person allowance, and the anti-fraud signals. */
class ChallengeGuestVoteTest {

    private ChallengeRepository challenges;
    private ChallengeEntryRepository entries;
    private ChallengeVoteRepository votes;
    private UserRepository users;
    private EmailService mail;
    private VoteGuard guard;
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
        guard = new VoteGuard("", "test-jwt-secret-that-is-long-enough-for-hmac");
        service = new ChallengeService(challenges, mock(ChallengeRegistrationRepository.class), entries, votes,
                mock(FileStorageService.class), mock(NotificationService.class), new ObjectMapper(), users, mail, guard);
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

    private static final String SLUG = "new-year-cake-2027";
    private static final String IP = "41.250.1.2";

    private com.academy.dto.ChallengeDtos.VoteResult vote(String email) {
        return service.guestVote(SLUG, entryId, "Salma", "Bennani", email, null, IP, "test", "dev-1", false, null, null);
    }

    private User member(boolean emailVerified) {
        User m = User.builder().email("member@gmail.com").fullName("Member").role(UserRole.STUDENT)
                .isEmailVerified(emailVerified).isBanned(false).build();
        m.setId(UUID.randomUUID());
        when(votes.findByEntryIdAndVoterId(entryId, m.getId())).thenReturn(Optional.empty());
        return m;
    }

    /** What a browser does: find a number whose SHA-256 with the token starts with enough zero bits. */
    private static String solve(String token, int bits) {
        for (long n = 0; ; n++) {
            byte[] h = VoteGuard.sha256((token + ":" + n).getBytes(java.nio.charset.StandardCharsets.UTF_8));
            if (VoteGuard.leadingZeroBits(h, bits)) return Long.toString(n);
        }
    }

    // ── guests ──────────────────────────────────────────────────────────────────

    @Test
    void emailsOfTheSameInboxGiveTheSameKey() {
        assertEquals("salmabennani@gmail.com", ChallengeService.normalizeEmail(" Salma.Bennani+vote@GoogleMail.com "));
        assertEquals("salma@yahoo.fr", ChallengeService.normalizeEmail("SALMA+2@yahoo.fr"));
        assertEquals("s.a@outlook.com", ChallengeService.normalizeEmail("s.a@outlook.com"));
    }

    @Test
    void aGuestVoteWaitsForTheEmailLinkAndKeepsOnlyAHashOfTheIp() {
        when(votes.countByChallengeIdAndDeviceHash(challenge.getId(), "dev-1")).thenReturn(0L, 1L);
        var r = vote("Salma.Bennani@gmail.com");
        assertEquals("PENDING", r.status());
        assertEquals(1, r.votesUsed());
        assertEquals(3, r.votesLimit());
        ArgumentCaptor<ChallengeVote> saved = ArgumentCaptor.forClass(ChallengeVote.class);
        verify(votes).saveAndFlush(saved.capture());
        ChallengeVote v = saved.getValue();
        assertTrue(v.getPending());
        assertNull(v.getConfirmedAt());
        assertEquals(64, v.getConfirmTokenHash().length());
        assertNull(v.getVoter());
        assertEquals(1, v.getPoints());
        assertEquals("GUEST", v.getVoterRole());
        assertEquals("Salma", v.getGuestFirstName());
        assertEquals("Bennani", v.getGuestLastName());
        assertEquals("salmabennani@gmail.com", v.getGuestEmailNorm());
        assertEquals(challenge.getId(), v.getChallengeId());
        assertNull(v.getIpAddress());
        assertEquals(guard.ipHash(IP), v.getIpHash());
        assertNotEquals(IP, v.getIpHash());
        assertEquals("dev-1", v.getDeviceHash());
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(mail).sendChallengeVoteConfirmation(eq("Salma.Bennani@gmail.com"), eq("Salma"), any(), link.capture());
        String token = link.getValue().substring(link.getValue().indexOf("token=") + 6);
        assertEquals(ChallengeService.sha256(token), v.getConfirmTokenHash()); // only the hash is stored
    }

    @Test
    void theEmailLinkMakesTheVoteCountAndAnInventedAddressNeverDoes() {
        vote("salma@gmail.com");
        ArgumentCaptor<ChallengeVote> saved = ArgumentCaptor.forClass(ChallengeVote.class);
        verify(votes).saveAndFlush(saved.capture());
        ChallengeVote v = saved.getValue();
        ArgumentCaptor<String> link = ArgumentCaptor.forClass(String.class);
        verify(mail).sendChallengeVoteConfirmation(any(), any(), any(), link.capture());
        String token = link.getValue().substring(link.getValue().indexOf("token=") + 6);
        assertTrue(v.getPending()); // nobody clicked yet: not counted
        when(votes.findByConfirmTokenHash(ChallengeService.sha256(token))).thenReturn(Optional.of(v));
        assertEquals("CONFIRMED", service.confirmGuestVote(token).status());
        assertFalse(v.getPending());
        assertNotNull(v.getConfirmedAt());
        assertEquals("ALREADY_CONFIRMED", service.confirmGuestVote(token).status());
        assertThrows(BadRequestException.class, () -> service.confirmGuestVote("guessed-token"));
    }

    @Test
    void votingAgainBeforeClickingResendsTheLinkWithoutASecondVote() {
        ChallengeVote waiting = new ChallengeVote();
        waiting.setPending(true);
        waiting.setVoided(false);
        waiting.setGuestEmail("salma@gmail.com");
        waiting.setGuestFirstName("Salma");
        waiting.setConfirmSentAt(java.time.LocalDateTime.now().minusMinutes(10));
        when(votes.findByEntryIdAndGuestEmailNorm(entryId, "salma@gmail.com")).thenReturn(Optional.of(waiting));
        assertEquals("PENDING", vote("salma@gmail.com").status());
        verify(mail).sendChallengeVoteConfirmation(eq("salma@gmail.com"), eq("Salma"), any(), any());
        verify(votes, never()).saveAndFlush(any());
        // asked again at once: no second email
        assertEquals("PENDING", vote("salma@gmail.com").status());
        verify(mail, times(1)).sendChallengeVoteConfirmation(any(), any(), any(), any());
    }

    @Test
    void theGuestsLocksAreTakenBeforeCountingInTheTriggersOrder() {
        vote("salma@gmail.com");
        InOrder order = inOrder(votes);
        order.verify(votes).lockPerson(challenge.getId() + "|d:dev-1");
        order.verify(votes).lockPerson(challenge.getId() + "|e:salma@gmail.com");
        order.verify(votes).countByChallengeIdAndDeviceHash(challenge.getId(), "dev-1");
        order.verify(votes).saveAndFlush(any());
    }

    @Test
    void aFourthVoteFromTheSameDeviceIsRefused() {
        when(votes.countByChallengeIdAndDeviceHash(challenge.getId(), "dev-1")).thenReturn(3L);
        BadRequestException ex = assertThrows(BadRequestException.class, () -> vote("new.address@gmail.com"));
        assertTrue(ex.getMessage().startsWith("LIMIT_REACHED"));
        verify(votes, never()).saveAndFlush(any());
    }

    @Test
    void aFourthVoteWithTheSameEmailIsRefusedEvenFromANewDevice() {
        when(votes.countByChallengeIdAndGuestEmailNorm(challenge.getId(), "salma@gmail.com")).thenReturn(3L);
        BadRequestException ex = assertThrows(BadRequestException.class, () -> vote("s.alma+again@gmail.com"));
        assertTrue(ex.getMessage().startsWith("LIMIT_REACHED"));
        verify(votes, never()).saveAndFlush(any());
    }

    @Test
    void theDatabaseTriggerHasTheLastWordOnTheAllowance() {
        when(votes.saveAndFlush(any())).thenThrow(new DataIntegrityViolationException(
                "ERROR: vote allowance used up for this device; constraint ck_challenge_vote_allowance"));
        BadRequestException ex = assertThrows(BadRequestException.class, () -> vote("salma@gmail.com"));
        assertTrue(ex.getMessage().startsWith("LIMIT_REACHED"));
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
    void twoRequestsAtTheSameTimeForOneCakeAreStoppedByTheDatabase() {
        when(votes.saveAndFlush(any())).thenThrow(new DataIntegrityViolationException("uq_challenge_vote_guest"));
        BadRequestException ex = assertThrows(BadRequestException.class, () -> vote("salma@gmail.com"));
        assertTrue(ex.getMessage().startsWith("ALREADY_VOTED"));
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
    void peopleSharingAConnectionEachVoteFreely() {
        // a family on one Wi-Fi: a few people already voted from this connection, nothing suspicious
        when(votes.countPeopleFromIpSince(eq(guard.ipHash(IP)), any())).thenReturn(4L);
        when(votes.countByEntryIdAndIpHash(entryId, guard.ipHash(IP))).thenReturn(2L);
        assertEquals("PENDING", vote("salma@gmail.com").status());
        assertEquals("PENDING", service.guestVote(SLUG, entryId, "Omar", "Bennani", "omar@gmail.com", null, IP, "test",
                "dev-2", false, null, null).status());
        verify(votes, times(2)).saveAndFlush(any());
    }

    @Test
    void aCakeFilledFromOneConnectionAsksForTheChallengeInsteadOfRefusing() {
        when(votes.countByEntryIdAndIpHash(entryId, guard.ipHash(IP))).thenReturn((long) ChallengeService.VOTES_PER_IP_PER_CAKE);
        var r = vote("salma@gmail.com");
        assertEquals("CHALLENGE", r.status());
        assertNotNull(r.challengeToken());
        verify(votes, never()).saveAndFlush(any());

        var solved = service.guestVote(SLUG, entryId, "Salma", "Bennani", "salma@gmail.com", null, IP, "test", "dev-1", false,
                r.challengeToken(), solve(r.challengeToken(), r.challengeDifficulty()));
        assertEquals("PENDING", solved.status());
        verify(votes).saveAndFlush(any());
    }

    @Test
    void aRequestWithoutTheDeviceCookieMustPassTheChallenge() {
        var r = service.guestVote(SLUG, entryId, "Salma", "Bennani", "salma@gmail.com", null, IP, "test", "dev-new", true, null, null);
        assertEquals("CHALLENGE", r.status());
        verify(votes, never()).saveAndFlush(any());
    }

    @Test
    void aFloodFromOneConnectionIsRefused() {
        when(votes.countByIpHashAndCreatedAtAfter(eq(guard.ipHash(IP)), any())).thenReturn((long) ChallengeService.VOTES_PER_IP_PER_HOUR);
        BadRequestException ex = assertThrows(BadRequestException.class, () -> vote("salma@gmail.com"));
        assertTrue(ex.getMessage().startsWith("TOO_MANY"));
    }

    @Test
    void badInputIsRefused() {
        assertThrows(BadRequestException.class, () -> vote("not-an-email"));
        assertThrows(BadRequestException.class, () -> vote("x@yopmail.com"));
        assertThrows(BadRequestException.class,
                () -> service.guestVote(SLUG, entryId, "S", "Bennani", "s@gmail.com", null, "1.1.1.1", null, "d", false, null, null));
        assertThrows(BadRequestException.class,
                () -> service.guestVote(SLUG, entryId, "<script>", "Bennani", "s@gmail.com", null, "1.1.1.1", null, "d", false, null, null));
    }

    @Test
    void aBotFillingTheHiddenFieldIsIgnoredSilently() {
        assertEquals("PENDING", service.guestVote(SLUG, entryId, "A", "B", "x", "http://spam", "1.1.1.1", null, "d", false, null, null).status());
        verifyNoInteractions(mail);
        verify(votes, never()).saveAndFlush(any());
    }

    @Test
    void noVotesOutsideTheVotingWeek() {
        challenge.setVotingCloseAt(Instant.now().minus(1, ChronoUnit.HOURS));
        challenge.setResultsAt(Instant.now().plus(2, ChronoUnit.DAYS));
        assertThrows(BadRequestException.class, () -> vote("salma@gmail.com"));
        assertThrows(BadRequestException.class, () -> service.vote(SLUG, entryId, member(true), IP, "test", null, null));
    }

    @Test
    void oldEmailLinksAreStillAnsweredHarmlessly() {
        ChallengeVote v = new ChallengeVote();
        v.setEntry(entry);
        v.setPending(true);
        v.setVoided(false);
        v.setConfirmExpiresAt(LocalDateTime.now().plusHours(1));
        when(votes.findByConfirmTokenHash(ChallengeService.sha256("tok"))).thenReturn(Optional.of(v));
        assertEquals("CONFIRMED", service.confirmGuestVote("tok").status());
        assertEquals("ALREADY_CONFIRMED", service.confirmGuestVote("tok").status());
        when(votes.findByConfirmTokenHash(ChallengeService.sha256("nope"))).thenReturn(Optional.empty());
        assertThrows(BadRequestException.class, () -> service.confirmGuestVote("nope"));
    }

    // ── accounts ────────────────────────────────────────────────────────────────

    @Test
    void anAccountVotesWithoutAnyEmailVerification() {
        User m = member(false);
        when(votes.countByChallengeIdAndVoterId(challenge.getId(), m.getId())).thenReturn(0L, 1L);
        var r = service.vote(SLUG, entryId, m, IP, "test", null, null);
        assertEquals("VOTED", r.status());
        assertEquals(1, r.votesUsed());
        ArgumentCaptor<ChallengeVote> saved = ArgumentCaptor.forClass(ChallengeVote.class);
        verify(votes).saveAndFlush(saved.capture());
        assertEquals(m, saved.getValue().getVoter());
        assertEquals(guard.ipHash(IP), saved.getValue().getIpHash());
        assertNull(saved.getValue().getIpAddress());
        verify(votes).lockPerson(challenge.getId() + "|u:" + m.getId());
    }

    @Test
    void aFourthAccountVoteIsRefusedOnEveryDevice() {
        User m = member(true);
        when(votes.countByChallengeIdAndVoterId(challenge.getId(), m.getId())).thenReturn(3L);
        BadRequestException ex = assertThrows(BadRequestException.class, () -> service.vote(SLUG, entryId, m, "5.5.5.5", "other", null, null));
        assertTrue(ex.getMessage().startsWith("LIMIT_REACHED"));
        verify(votes, never()).saveAndFlush(any());
    }

    @Test
    void aRepeatedAccountRequestForTheSameCakeChangesNothing() {
        User m = member(true);
        ChallengeVote done = new ChallengeVote();
        done.setVoided(false);
        when(votes.findByEntryIdAndVoterId(entryId, m.getId())).thenReturn(Optional.of(done));
        assertEquals("ALREADY_VOTED", service.vote(SLUG, entryId, m, IP, "test", null, null).status());
        verify(votes, never()).saveAndFlush(any());
    }

    @Test
    void aBannedAccountCannotVote() {
        User m = member(true);
        m.setIsBanned(true);
        assertThrows(ForbiddenException.class, () -> service.vote(SLUG, entryId, m, IP, "test", null, null));
    }

    @Test
    void anAccountCannotAddAVoteForACakeItsEmailAlreadyVotedForAsAGuest() {
        User m = User.builder().email("Salma@gmail.com").fullName("Salma").role(UserRole.STUDENT)
                .isEmailVerified(true).isBanned(false).build();
        m.setId(UUID.randomUUID());
        when(votes.findByEntryIdAndVoterId(entryId, m.getId())).thenReturn(Optional.empty());
        when(votes.findByEntryIdAndGuestEmailNorm(entryId, "salma@gmail.com")).thenReturn(Optional.of(new ChallengeVote()));
        BadRequestException ex = assertThrows(BadRequestException.class, () -> service.vote(SLUG, entryId, m, IP, "test", null, null));
        assertTrue(ex.getMessage().startsWith("ALREADY_VOTED"));
    }

    // ── proof-of-work challenge ─────────────────────────────────────────────────

    @Test
    void aChallengeSolutionWorksOnceForItsOwnConnectionOnly() {
        String ip = guard.ipHash(IP);
        VoteGuard.Challenge ch = guard.issue(ip);
        String answer = solve(ch.token(), ch.difficulty());
        assertFalse(guard.verify(ch.token(), answer, guard.ipHash("9.9.9.9")), "another connection");
        assertTrue(guard.verify(ch.token(), answer, ip));
        assertFalse(guard.verify(ch.token(), answer, ip), "replayed");
        VoteGuard.Challenge other = guard.issue(ip);
        assertFalse(guard.verify(other.token().replace('.', 'x'), "1", ip), "tampered");
        assertFalse(guard.verify(other.token(), "not-a-number", ip));
    }

    // ── short public cache ──────────────────────────────────────────────────────

    @Test
    void manyVisitorsReadThePageWithOneCountAndAVoteShowsAtOnce() {
        service.view(SLUG);
        service.view(SLUG);
        service.view(SLUG);
        org.mockito.Mockito.verify(votes, org.mockito.Mockito.times(1)).countVotes(challenge.getId());

        when(votes.countByChallengeIdAndDeviceHash(challenge.getId(), "dev-1")).thenReturn(0L, 1L);
        assertEquals("PENDING", vote("Salma.Bennani@gmail.com").status());
        service.view(SLUG);
        org.mockito.Mockito.verify(votes, org.mockito.Mockito.times(2)).countVotes(challenge.getId());
    }

    @Test
    void theGalleryIsBuiltOnceForManyVisitorsAndRebuiltAfterAReview() {
        when(entries.findByChallengeIdAndStatus(challenge.getId(), ChallengeEntry.APPROVED)).thenReturn(java.util.List.of(entry));
        assertEquals(1, service.gallery(SLUG).size());
        assertEquals(1, service.gallery(SLUG).size());
        org.mockito.Mockito.verify(entries, org.mockito.Mockito.times(1)).findByChallengeIdAndStatus(challenge.getId(), ChallengeEntry.APPROVED);

        service.clearPublicCache();
        service.gallery(SLUG);
        org.mockito.Mockito.verify(entries, org.mockito.Mockito.times(2)).findByChallengeIdAndStatus(challenge.getId(), ChallengeEntry.APPROVED);
    }
}
