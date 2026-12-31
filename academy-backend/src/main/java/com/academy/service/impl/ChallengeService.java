package com.academy.service.impl;

import com.academy.dto.ChallengeDtos.*;
import com.academy.entity.*;
import com.academy.entity.enums.NotificationType;
import com.academy.entity.enums.UserRole;
import com.academy.exception.BadRequestException;
import com.academy.exception.ForbiddenException;
import com.academy.exception.ResourceNotFoundException;
import com.academy.repository.*;
import com.academy.service.FileStorageService;
import com.academy.service.NotificationService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Cake challenge rules, all decided here on the server:
 * registration and entries until the submission deadline (students only, verified email),
 * one entry per student with 3-5 photos, admin approval before anything is public,
 * votes only during the voting window: each person (account, or guest device and guest email) has
 * {@code votes_per_person} votes per challenge (3), at most one per cake, never for your own cake, and
 * votes are final. Students count 1 point, staff 10, guests 1.
 * Live ranking by total points; a cake needs votes from at least min_voters accounts to win.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ChallengeService {

    private static final ZoneId MOROCCO = ZoneId.of("Africa/Casablanca");
    private static final Set<String> IMAGE_TYPES = Set.of("image/png", "image/jpeg", "image/jpg", "image/webp");
    private static final long MAX_PHOTO_BYTES = 12L * 1024 * 1024;
    private static final Set<String> ADMIN_STATUSES = Set.of(
            ChallengeEntry.PENDING, ChallengeEntry.APPROVED, ChallengeEntry.CHANGES_REQUESTED,
            ChallengeEntry.REJECTED, ChallengeEntry.DISQUALIFIED);

    private final ChallengeRepository challenges;
    private final ChallengeRegistrationRepository registrations;
    private final ChallengeEntryRepository entries;
    private final ChallengeVoteRepository votes;
    private final FileStorageService files;
    private final NotificationService notifications;
    private final ObjectMapper json;
    private final UserRepository users;
    private final com.academy.service.EmailService mail;
    private final VoteGuard guard;

    @org.springframework.beans.factory.annotation.Value("${app.frontend-url}")
    private String frontendUrl;

    /**
     * Signals from the hashed IP above which a vote must first pass the proof-of-work challenge. Below
     * them, people sharing a connection (family, school, office, phone network) vote freely, each with
     * their own allowance: an IP is never treated as one person.
     */
    static final int PEOPLE_PER_IP_PER_DAY = 6;
    static final int VOTES_PER_IP_PER_10_MIN = 8;
    static final int VOTES_PER_IP_PER_CAKE = 4;
    /** Hard ceiling per connection per hour, far above a classroom voting together: beyond it, a script. */
    static final int VOTES_PER_IP_PER_HOUR = 150;
    static final String LIMIT_REACHED = "LIMIT_REACHED: You have used all your votes for this challenge.";
    private static final java.util.regex.Pattern EMAIL =
            java.util.regex.Pattern.compile("^[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)*\\.[A-Za-z]{2,}$");
    private static final Set<String> DISPOSABLE = Set.of(
            "mailinator.com", "yopmail.com", "yopmail.fr", "guerrillamail.com", "10minutemail.com", "tempmail.com",
            "temp-mail.org", "trashmail.com", "sharklasers.com", "getnada.com", "maildrop.cc", "dispostable.com",
            "throwawaymail.com", "fakeinbox.com", "mailnesia.com", "mohmal.com", "emailondeck.com", "tempmailo.com",
            "minuteinbox.com", "moakt.com", "tmail.ws", "spamgourmet.com", "33mail.com", "mail.tm", "mintemail.com");

    // ── lookups ────────────────────────────────────────────────────────────────

    public Challenge bySlug(String slug) {
        return challenges.findBySlug(slug)
                .orElseThrow(() -> new ResourceNotFoundException("Challenge not found"));
    }

    @Transactional(readOnly = true)
    public Optional<ChallengeView> current() {
        return challenges.findFirstByActiveTrueAndBannerUntilAfterOrderBySubmissionsOpenAtDesc(Instant.now())
                .map(this::view);
    }

    @Transactional(readOnly = true)
    public ChallengeView view(String slug) {
        return view(bySlug(slug));
    }

    private ChallengeView view(Challenge c) {
        Instant now = Instant.now();
        long[] n = counts(c);
        return new ChallengeView(c.getSlug(), c.getActive() ? c.phaseAt(now) : "CLOSED", now,
                c.getSubmissionsOpenAt(), c.getSubmissionsCloseAt(), c.getVotingOpenAt(), c.getVotingCloseAt(),
                c.getResultsAt(), c.getBannerUntil(), c.getMinPhotos(), c.getMaxPhotos(), c.getMinVoters(), c.getVotesPerPerson(),
                n[0], n[1], n[2], n[3]);
    }

    // ── short public cache ──────────────────────────────────────────────────────
    // The challenge page, its banner and the gallery are read by every visitor many
    // times a minute, and are the same for everyone. They are kept for a few seconds
    // and dropped as soon as a vote, entry or registration changes (after it is saved),
    // so a visitor always sees their own vote right away.
    private static final long PUBLIC_TTL_MS = 5_000;
    private record Cached<T>(T value, long at) {}
    private final Map<UUID, Cached<long[]>> countsCache = new java.util.concurrent.ConcurrentHashMap<>();
    private final Map<String, Cached<List<EntryCard>>> galleryCache = new java.util.concurrent.ConcurrentHashMap<>();

    private long[] counts(Challenge c) {
        Cached<long[]> hit = countsCache.get(c.getId());
        if (hit != null && System.currentTimeMillis() - hit.at() < PUBLIC_TTL_MS) return hit.value();
        long[] v = {registrations.countByChallengeId(c.getId()),
                entries.countByChallengeIdAndStatus(c.getId(), ChallengeEntry.APPROVED),
                votes.countVotes(c.getId()), votes.countVoters(c.getId())};
        countsCache.put(c.getId(), new Cached<>(v, System.currentTimeMillis()));
        return v;
    }

    /** Drops the public cache once the current change is saved (or now, outside a transaction). */
    private void changed() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() { clearPublicCache(); }
            });
        } else {
            clearPublicCache();
        }
    }

    void clearPublicCache() {
        countsCache.clear();
        galleryCache.clear();
    }

    private String phase(Challenge c) {
        return c.getActive() ? c.phaseAt(Instant.now()) : "CLOSED";
    }

    // ── public gallery + live ranking ───────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<EntryCard> gallery(String slug) {
        Cached<List<EntryCard>> hit = galleryCache.get(slug);
        if (hit != null && System.currentTimeMillis() - hit.at() < PUBLIC_TTL_MS) return hit.value();
        List<EntryCard> fresh = loadGallery(slug);
        galleryCache.put(slug, new Cached<>(fresh, System.currentTimeMillis()));
        return fresh;
    }

    private List<EntryCard> loadGallery(String slug) {
        Challenge c = bySlug(slug);
        Map<UUID, long[]> score = tally(c);
        List<ChallengeEntry> approved = entries.findByChallengeIdAndStatus(c.getId(), ChallengeEntry.APPROVED);
        Map<UUID, Integer> rank = ranks(approved, score);
        return approved.stream()
                .sorted(byScore(score))
                .map(e -> {
                    long[] s = score.getOrDefault(e.getId(), new long[]{0, 0});
                    return new EntryCard(e.getId(), e.getTitle(), e.getDescription(), photos(e),
                            displayName(e.getUser()), e.getUser().getAvatarUrl(),
                            s[0], s[1], rank.getOrDefault(e.getId(), 0), s[1] >= c.getMinVoters(), e.getReviewedAt(),
                            e.getUser().getId());
                })
                .toList();
    }

    /** One approved cake (for its own page), with its live score and rank. */
    @Transactional(readOnly = true)
    public EntryCard entry(String slug, UUID entryId) {
        return gallery(slug).stream().filter(e -> e.id().equals(entryId)).findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Cake not found"));
    }

    /**
     * A tiny page for link previews (WhatsApp, Facebook, X...): crawlers read the
     * Open Graph tags (the cake's photo and name), people are sent on to the cake page.
     */
    @Transactional(readOnly = true)
    public String sharePage(String slug, UUID entryId, String site) {
        String target, title, text, image;
        if (entryId == null) {
            target = site + "/challenge";
            title = "The New Year Cake Challenge 2027 — SARALÖWE Academy";
            text = "One tier. One night of celebration. Enter, vote and discover the most beautiful cakes of the academy.";
            image = site + "/assets/challenge/film-poster.jpg";
        } else {
            EntryCard e = entry(slug, entryId);
            target = site + "/challenge/cake/" + e.id();
            title = e.title() + " — vote for this cake";
            text = "By " + e.authorName() + " · The New Year Cake Challenge 2027 at SARALÖWE Academy. One vote can make the difference.";
            image = e.photos().isEmpty() ? site + "/assets/challenge/film-poster.jpg" : e.photos().get(0);
        }
        return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
                + "<title>" + esc(title) + "</title>"
                + "<meta name=\"description\" content=\"" + esc(text) + "\">"
                + "<meta property=\"og:type\" content=\"website\">"
                + "<meta property=\"og:site_name\" content=\"SARALÖWE Academy\">"
                + "<meta property=\"og:title\" content=\"" + esc(title) + "\">"
                + "<meta property=\"og:description\" content=\"" + esc(text) + "\">"
                + "<meta property=\"og:image\" content=\"" + esc(image) + "\">"
                + "<meta property=\"og:url\" content=\"" + esc(target) + "\">"
                + "<meta name=\"twitter:card\" content=\"summary_large_image\">"
                + "<meta http-equiv=\"refresh\" content=\"0; url=" + esc(target) + "\">"
                + "<link rel=\"canonical\" href=\"" + esc(target) + "\">"
                + "</head><body style=\"background:#1d0812;color:#F3D58E;font-family:Georgia,serif;text-align:center;padding-top:20vh\">"
                + "<p><a style=\"color:#F3D58E\" href=\"" + esc(target) + "\">" + esc(title) + "</a></p>"
                + "<script>location.replace(" + jsStr(target) + ")</script></body></html>";
    }

    private static String esc(String v) {
        return v == null ? "" : v.replace("&", "&amp;").replace("\"", "&quot;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private static String jsStr(String v) {
        return "\"" + (v == null ? "" : v.replace("\\", "\\\\").replace("\"", "\\\"").replace("<", "\u003c")) + "\"";
    }

    private Map<UUID, long[]> tally(Challenge c) {
        Map<UUID, long[]> m = new HashMap<>();
        for (Object[] row : votes.tally(c.getId())) {
            m.put((UUID) row[0], new long[]{((Number) row[1]).longValue(), ((Number) row[2]).longValue()});
        }
        return m;
    }

    private static Comparator<ChallengeEntry> byScore(Map<UUID, long[]> score) {
        return Comparator.<ChallengeEntry>comparingLong(e -> -score.getOrDefault(e.getId(), new long[]{0, 0})[0])
                .thenComparing(ChallengeEntry::getCreatedAt);
    }

    /** Dense "competition" ranking: equal points share a rank (ties go to the jury). */
    private static Map<UUID, Integer> ranks(List<ChallengeEntry> list, Map<UUID, long[]> score) {
        List<ChallengeEntry> sorted = list.stream().sorted(byScore(score)).toList();
        Map<UUID, Integer> r = new HashMap<>();
        long prev = Long.MIN_VALUE;
        int rank = 0;
        for (int i = 0; i < sorted.size(); i++) {
            long p = score.getOrDefault(sorted.get(i).getId(), new long[]{0, 0})[0];
            if (p != prev) { rank = i + 1; prev = p; }
            r.put(sorted.get(i).getId(), rank);
        }
        return r;
    }

    // ── the signed-in student ───────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public MyStatus me(String slug, User user) {
        Challenge c = bySlug(slug);
        boolean registered = registrations.existsByChallengeIdAndUserId(c.getId(), user.getId());
        MyEntry mine = entries.findByChallengeIdAndUserId(c.getId(), user.getId()).map(this::myEntry).orElse(null);
        long used = votes.countByChallengeIdAndVoterId(c.getId(), user.getId());
        return new MyStatus(registered, Boolean.TRUE.equals(user.getIsEmailVerified()), user.getRole().name(),
                user.getRole() == UserRole.STUDENT, mine, votes.votedEntryIds(user.getId(), c.getId()),
                (int) Math.min(used, c.getVotesPerPerson()), c.getVotesPerPerson());
    }

    @Transactional
    public MyStatus register(String slug, User user) {
        changed();
        Challenge c = bySlug(slug);
        mustBeStudentWithVerifiedEmail(user);
        String p = phase(c);
        if (!p.equals("UPCOMING") && !p.equals("SUBMISSIONS")) {
            throw new BadRequestException("Registration is closed for this challenge.");
        }
        if (!registrations.existsByChallengeIdAndUserId(c.getId(), user.getId())) {
            ChallengeRegistration r = new ChallengeRegistration();
            r.setChallenge(c);
            r.setUser(user);
            try {
                registrations.saveAndFlush(r);
            } catch (DataIntegrityViolationException ignored) { /* double click: already registered */ }
        }
        return me(slug, user);
    }

    public String uploadPhoto(String slug, User user, MultipartFile file) {
        Challenge c = bySlug(slug);
        mustBeOpenForEntries(c, user);
        if (file == null || file.isEmpty()) throw new BadRequestException("Choose a photo to upload.");
        if (file.getContentType() == null || !IMAGE_TYPES.contains(file.getContentType().toLowerCase())) {
            throw new BadRequestException("Photos must be JPG, PNG or WebP.");
        }
        if (file.getSize() > MAX_PHOTO_BYTES) throw new BadRequestException("Each photo must be 12 MB or less.");
        return files.getFileUrl(files.storeFile(file, "challenge"));
    }

    @Transactional
    public MyStatus saveEntry(String slug, User user, SaveEntryRequest req) {
        changed();
        Challenge c = bySlug(slug);
        mustBeOpenForEntries(c, user);

        String title = req.title() == null ? "" : req.title().trim();
        if (title.length() < 2 || title.length() > 120) throw new BadRequestException("Give your cake a name (2 to 120 characters).");
        String desc = req.description() == null ? null : req.description().trim();
        if (desc != null && desc.length() > 1000) throw new BadRequestException("The description can be 1000 characters at most.");
        List<String> photos = req.photos() == null ? List.of() : req.photos().stream()
                .filter(Objects::nonNull).map(String::trim).filter(s -> !s.isEmpty()).distinct().toList();
        if (photos.size() < c.getMinPhotos() || photos.size() > c.getMaxPhotos()) {
            throw new BadRequestException("Upload between " + c.getMinPhotos() + " and " + c.getMaxPhotos() + " photos.");
        }
        if (photos.stream().anyMatch(u -> !u.contains("/files/challenge/"))) {
            throw new BadRequestException("Photos must be uploaded through the challenge page.");
        }
        if (!Boolean.TRUE.equals(req.certified())) throw new BadRequestException("Please certify that you made and decorated this cake yourself.");
        if (!Boolean.TRUE.equals(req.publicationConsent())) throw new BadRequestException("Please accept the publication of your photos in the academy.");

        ChallengeEntry e = entries.findByChallengeIdAndUserId(c.getId(), user.getId()).orElseGet(() -> {
            ChallengeEntry n = new ChallengeEntry();
            n.setChallenge(c);
            n.setUser(user);
            return n;
        });
        if (ChallengeEntry.REJECTED.equals(e.getStatus()) || ChallengeEntry.DISQUALIFIED.equals(e.getStatus())) {
            throw new ForbiddenException("This entry can no longer be changed.");
        }
        e.setTitle(title);
        e.setDescription(desc == null || desc.isEmpty() ? null : desc);
        e.setPhotosJson(writePhotos(photos));
        e.setCertified(true);
        e.setPublicationConsent(true);
        e.setStatus(ChallengeEntry.PENDING); // every change is checked again before it is public
        entries.save(e);
        return me(slug, user);
    }

    // ── votes: 3 per person per challenge, one per cake, final ─────────────────────
    // Order of checks, all inside one transaction: who may vote, then lock the person's keys (the
    // same advisory locks the database trigger takes), then one-vote-per-cake, then the allowance,
    // then fraud signals (maybe a proof-of-work challenge), then the insert. Because the counts are
    // read while the person's keys are locked, simultaneous requests are handled one after the other
    // and can never add up to more than the allowance; the trigger refuses it even if this code is
    // bypassed.

    /** Votes used by a guest device (from the HttpOnly cookie), for the "votes left" counter. */
    @Transactional(readOnly = true)
    public VoteResult guestStatus(String slug, String deviceHash) {
        Challenge c = bySlug(slug);
        return guestResult("STATUS", c, deviceHash, null, null, null);
    }

    @Transactional
    public VoteResult vote(String slug, UUID entryId, User user, String ip, String userAgent,
                           String challengeToken, String challengeSolution) {
        changed();
        Challenge c = bySlug(slug);
        if (!phase(c).equals("VOTING")) throw new BadRequestException("Voting is not open right now.");
        if (Boolean.TRUE.equals(user.getIsBanned())) throw new ForbiddenException("This account cannot vote.");
        ChallengeEntry e = votableEntry(c, entryId);
        if (e.getUser().getId().equals(user.getId())) throw new ForbiddenException("You cannot vote for your own cake.");

        lockPerson(c, null, null, user.getId());
        Optional<ChallengeVote> existing = votes.findByEntryIdAndVoterId(entryId, user.getId());
        if (existing.isPresent()) {
            if (Boolean.TRUE.equals(existing.get().getVoided())) throw new ForbiddenException("Your vote for this cake was removed by the academy.");
            return accountResult("ALREADY_VOTED", c, user, null); // a repeated request: nothing new
        }
        String norm = normalizeEmail(user.getEmail());
        if (norm != null && votes.findByEntryIdAndGuestEmailNorm(entryId, norm).isPresent()) {
            throw new BadRequestException("ALREADY_VOTED: This email has already voted for this cake.");
        }
        if (votes.countByChallengeIdAndVoterId(c.getId(), user.getId()) >= c.getVotesPerPerson()) {
            throw new BadRequestException(LIMIT_REACHED);
        }

        String ipHash = guard.ipHash(ip);
        refuseFloods(ipHash);
        // accounts are known people: only brand-new accounts with suspicious traffic get the challenge
        boolean newAccount = user.getCreatedAt() != null && user.getCreatedAt().isAfter(LocalDateTime.now().minusHours(24));
        if (newAccount && suspicious(ipHash, entryId, userAgent) && !guard.verify(challengeToken, challengeSolution, ipHash)) {
            return accountResult("CHALLENGE", c, user, guard.issue(ipHash));
        }

        ChallengeVote v = new ChallengeVote();
        v.setEntry(e);
        v.setChallengeId(c.getId());
        v.setVoter(user);
        v.setVoterRole(user.getRole().name());
        v.setPoints(user.getRole() == UserRole.STUDENT ? 1 : 10);
        v.setIpHash(ipHash);
        v.setUserAgent(clip(userAgent, 300));
        insert(v);
        return accountResult("VOTED", c, user, null);
    }

    /**
     * A vote from someone without an account: first name, last name and email (not verified), plus the
     * device cookie. It counts once the link emailed to that address is clicked (status PENDING until
     * then; asking again resends the link). The device and the email each have the allowance, so changing one
     * of them doesn't give more votes; an email that has an account must sign in instead.
     * {@code newDevice}: the request came without the device cookie (the page sets it when it loads), so
     * the browser can't be recognised: the proof-of-work challenge is asked.
     */
    @Transactional
    public VoteResult guestVote(String slug, UUID entryId, String firstName, String lastName, String email,
                                String honeypot, String ip, String userAgent, String deviceHash, boolean newDevice,
                                String challengeToken, String challengeSolution) {
        changed();
        Challenge c = bySlug(slug);
        if (!phase(c).equals("VOTING")) throw new BadRequestException("Voting is not open right now.");
        if (honeypot != null && !honeypot.isBlank()) return guestResult("PENDING", c, deviceHash, null, null, null); // a bot filled the hidden field
        String first = cleanName(firstName), last = cleanName(lastName);
        if (first == null || last == null) throw new BadRequestException("Enter your first name and last name.");
        String mailAddr = email == null ? "" : email.trim();
        if (mailAddr.length() > 254 || !EMAIL.matcher(mailAddr).matches()) throw new BadRequestException("Enter a valid email address.");
        String norm = normalizeEmail(mailAddr);
        String domain = norm.substring(norm.indexOf('@') + 1);
        if (DISPOSABLE.contains(domain)) throw new BadRequestException("Please use your own email address, not a temporary one.");

        ChallengeEntry e = votableEntry(c, entryId);
        if (norm.equals(normalizeEmail(e.getUser().getEmail()))) throw new ForbiddenException("You cannot vote for your own cake.");
        if (users.existsByEmailIgnoreCase(mailAddr)) {
            throw new BadRequestException("HAS_ACCOUNT: This email has an account at the academy. Sign in to vote with it.");
        }

        lockPerson(c, deviceHash, norm, null);
        Optional<ChallengeVote> existing = votes.findByEntryIdAndGuestEmailNorm(entryId, norm);
        if (existing.isPresent()) {
            ChallengeVote w = existing.get();
            if (Boolean.TRUE.equals(w.getVoided())) throw new ForbiddenException("This vote was removed by the academy.");
            if (!Boolean.TRUE.equals(w.getPending())) throw new BadRequestException("ALREADY_VOTED: This email has already voted for this cake.");
            // Still waiting for its link: send it again (at most every 2 minutes), with a fresh 48-hour token.
            if (w.getConfirmSentAt() == null || w.getConfirmSentAt().isBefore(LocalDateTime.now().minusMinutes(2))) {
                String again = issueToken(w);
                votes.save(w);
                mail.sendChallengeVoteConfirmation(w.getGuestEmail(), w.getGuestFirstName(), e.getTitle(), confirmUrl(again));
            }
            return guestResult("PENDING", c, deviceHash, norm, mask(w.getGuestEmail()), null);
        }
        if (deviceHash != null && votes.existsByEntryIdAndDeviceHash(entryId, deviceHash)) {
            throw new BadRequestException("ALREADY_VOTED: A vote for this cake was already sent from this device.");
        }
        if ((deviceHash != null && votes.countByChallengeIdAndDeviceHash(c.getId(), deviceHash) >= c.getVotesPerPerson())
                || votes.countByChallengeIdAndGuestEmailNorm(c.getId(), norm) >= c.getVotesPerPerson()) {
            throw new BadRequestException(LIMIT_REACHED);
        }

        String ipHash = guard.ipHash(ip);
        refuseFloods(ipHash);
        if ((newDevice || deviceHash == null || suspicious(ipHash, entryId, userAgent))
                && !guard.verify(challengeToken, challengeSolution, ipHash)) {
            return guestResult("CHALLENGE", c, deviceHash, norm, null, guard.issue(ipHash));
        }

        ChallengeVote v = new ChallengeVote();
        v.setEntry(e);
        v.setChallengeId(c.getId());
        v.setVoterRole("GUEST");
        v.setPoints(1);
        v.setGuestFirstName(first);
        v.setGuestLastName(last);
        v.setGuestEmail(mailAddr);
        v.setGuestEmailNorm(norm);
        // It counts only once the emailed link is clicked: an invented address can never vote.
        v.setPending(true);
        v.setDeviceHash(deviceHash);
        v.setIpHash(ipHash);
        v.setUserAgent(clip(userAgent, 300));
        String token = issueToken(v);
        insert(v);
        mail.sendChallengeVoteConfirmation(mailAddr, first, e.getTitle(), confirmUrl(token));
        return guestResult("PENDING", c, deviceHash, norm, mask(mailAddr), null);
    }

    private String issueToken(ChallengeVote v) {
        byte[] b = new byte[32];
        new java.security.SecureRandom().nextBytes(b);
        String token = java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(b);
        v.setConfirmTokenHash(sha256(token));
        v.setConfirmSentAt(LocalDateTime.now());
        v.setConfirmExpiresAt(LocalDateTime.now().plusHours(48));
        return token;
    }

    private String confirmUrl(String token) {
        String site = frontendUrl == null ? "" : frontendUrl.replaceAll("/+$", "");
        return site + "/challenge/vote/confirm?token=" + token;
    }

    private ChallengeEntry votableEntry(Challenge c, UUID entryId) {
        ChallengeEntry e = entries.findById(entryId)
                .filter(x -> x.getChallenge().getId().equals(c.getId()))
                .orElseThrow(() -> new ResourceNotFoundException("Cake not found"));
        if (!ChallengeEntry.APPROVED.equals(e.getStatus())) throw new BadRequestException("This cake is not open for votes.");
        return e;
    }

    /** Takes the person's locks in the trigger's order: device, email, user. */
    private void lockPerson(Challenge c, String deviceHash, String emailNorm, UUID userId) {
        String prefix = c.getId() + "|";
        if (deviceHash != null) votes.lockPerson(prefix + "d:" + deviceHash);
        if (emailNorm != null) votes.lockPerson(prefix + "e:" + emailNorm);
        if (userId != null) votes.lockPerson(prefix + "u:" + userId);
    }

    /** The insert; the unique indexes (one vote per cake) and the allowance trigger have the last word. */
    private void insert(ChallengeVote v) {
        try {
            votes.saveAndFlush(v);
        } catch (DataIntegrityViolationException dup) {
            String why = String.valueOf(dup.getMostSpecificCause().getMessage());
            if (why.contains("ck_challenge_vote_allowance") || why.contains("allowance")) throw new BadRequestException(LIMIT_REACHED);
            throw new BadRequestException("ALREADY_VOTED: A vote for this cake was already counted.");
        }
    }

    /** Too many votes from one connection in an hour: refused (only scripts get there). */
    private void refuseFloods(String ipHash) {
        if (ipHash != null && votes.countByIpHashAndCreatedAtAfter(ipHash, LocalDateTime.now().minusHours(1)) >= VOTES_PER_IP_PER_HOUR) {
            throw new BadRequestException("TOO_MANY: Too many votes from this connection. Please try again later.");
        }
    }

    /** Traffic that looks automated or farmed: many people, a burst, or one cake filled from one connection. */
    private boolean suspicious(String ipHash, UUID entryId, String userAgent) {
        if (userAgent == null || userAgent.isBlank()) return true;
        if (ipHash == null) return false;
        LocalDateTime now = LocalDateTime.now();
        return votes.countPeopleFromIpSince(ipHash, now.minusHours(24)) >= PEOPLE_PER_IP_PER_DAY
                || votes.countByIpHashAndCreatedAtAfter(ipHash, now.minusMinutes(10)) >= VOTES_PER_IP_PER_10_MIN
                || votes.countByEntryIdAndIpHash(entryId, ipHash) >= VOTES_PER_IP_PER_CAKE;
    }

    private VoteResult accountResult(String status, Challenge c, User user, VoteGuard.Challenge challenge) {
        return result(status, c, votes.votedEntryIds(user.getId(), c.getId()),
                votes.countByChallengeIdAndVoterId(c.getId(), user.getId()), null, challenge);
    }

    /** A guest's standing: the higher count of their device and their email, and the cakes of both. */
    private VoteResult guestResult(String status, Challenge c, String deviceHash, String emailNorm, String maskedEmail,
                                   VoteGuard.Challenge challenge) {
        Set<UUID> ids = new LinkedHashSet<>();
        long used = 0;
        if (deviceHash != null) {
            ids.addAll(votes.votedEntryIdsByDevice(c.getId(), deviceHash));
            used = votes.countByChallengeIdAndDeviceHash(c.getId(), deviceHash);
        }
        if (emailNorm != null) {
            ids.addAll(votes.votedEntryIdsByEmail(c.getId(), emailNorm));
            used = Math.max(used, votes.countByChallengeIdAndGuestEmailNorm(c.getId(), emailNorm));
        }
        return result(status, c, ids, used, maskedEmail, challenge);
    }

    private static VoteResult result(String status, Challenge c, Collection<UUID> ids, long used, String email,
                                     VoteGuard.Challenge challenge) {
        int limit = c.getVotesPerPerson();
        return new VoteResult(status, List.copyOf(ids), (int) Math.min(used, limit), limit, email,
                challenge == null ? null : challenge.token(), challenge == null ? null : challenge.difficulty());
    }

    private static String clip(String v, int max) {
        return v == null ? null : v.substring(0, Math.min(v.length(), max));
    }

    public record ConfirmResult(String status, UUID entryId, String cakeTitle) {}

    /** The email link: the guest's vote now counts. Clicking it again is harmless. */
    @Transactional
    public ConfirmResult confirmGuestVote(String token) {
        changed();
        if (token == null || token.isBlank() || token.length() > 200) throw new BadRequestException("This link is not valid.");
        ChallengeVote v = votes.findByConfirmTokenHash(sha256(token.trim()))
                .orElseThrow(() -> new BadRequestException("This link is not valid or was replaced by a newer email."));
        ChallengeEntry e = v.getEntry();
        if (!Boolean.TRUE.equals(v.getPending())) return new ConfirmResult("ALREADY_CONFIRMED", e.getId(), e.getTitle());
        if (Boolean.TRUE.equals(v.getVoided())) throw new ForbiddenException("This vote was removed by the academy.");
        if (!phase(e.getChallenge()).equals("VOTING")) throw new BadRequestException("Voting is closed: this vote can no longer be confirmed.");
        if (v.getConfirmExpiresAt() != null && v.getConfirmExpiresAt().isBefore(LocalDateTime.now())) {
            throw new BadRequestException("EXPIRED: This link has expired. Vote again to get a new one.");
        }
        if (!ChallengeEntry.APPROVED.equals(e.getStatus())) throw new BadRequestException("This cake is not open for votes.");
        v.setPending(false);
        v.setConfirmedAt(LocalDateTime.now());
        votes.save(v);
        return new ConfirmResult("CONFIRMED", e.getId(), e.getTitle());
    }

    /** A new random device id for the guest-vote cookie (only its hash is stored). */
    public static String newDeviceToken() {
        byte[] b = new byte[32];
        new java.security.SecureRandom().nextBytes(b);
        return java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    public static String sha256(String v) {
        try {
            byte[] d = java.security.MessageDigest.getInstance("SHA-256").digest(v.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            return java.util.HexFormat.of().formatHex(d);
        } catch (java.security.NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    /** Lower case, "+tag" removed, and for Gmail the dots too: the same inbox always gives the same key. */
    static String normalizeEmail(String email) {
        if (email == null) return null;
        String e = email.trim().toLowerCase(Locale.ROOT);
        int at = e.lastIndexOf('@');
        if (at <= 0 || at == e.length() - 1) return e.isEmpty() ? null : e;
        String local = e.substring(0, at), domain = e.substring(at + 1);
        if (domain.equals("googlemail.com")) domain = "gmail.com";
        int plus = local.indexOf('+');
        if (plus > 0) local = local.substring(0, plus);
        if (domain.equals("gmail.com")) local = local.replace(".", "");
        return local + "@" + domain;
    }

    private static String cleanName(String v) {
        if (v == null) return null;
        String s = v.trim().replaceAll("\\s+", " ");
        if (s.length() < 2 || s.length() > 60) return null;
        if (s.matches(".*[<>{}\\[\\]/\\\\@0-9].*")) return null;
        return s;
    }

    private static String mask(String email) {
        int at = email.indexOf('@');
        if (at <= 1) return email;
        return email.charAt(0) + "•••" + email.substring(at - 1);
    }

    private void mustBeStudentWithVerifiedEmail(User user) {
        if (user.getRole() != UserRole.STUDENT) throw new ForbiddenException("The challenge is for students; staff take part by voting.");
        if (!Boolean.TRUE.equals(user.getIsEmailVerified())) throw new ForbiddenException("Confirm your email address to take part.");
        if (Boolean.TRUE.equals(user.getIsBanned())) throw new ForbiddenException("This account cannot take part.");
    }

    private void mustBeOpenForEntries(Challenge c, User user) {
        mustBeStudentWithVerifiedEmail(user);
        if (!phase(c).equals("SUBMISSIONS")) throw new BadRequestException("Submissions are closed.");
        if (!registrations.existsByChallengeIdAndUserId(c.getId(), user.getId())) {
            throw new BadRequestException("Register for the challenge first.");
        }
    }

    // ── admin ──────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<AdminEntry> adminEntries(String slug) {
        Challenge c = bySlug(slug);
        Map<UUID, long[]> score = tally(c);
        List<ChallengeEntry> all = entries.findByChallengeIdOrderByCreatedAtAsc(c.getId());
        Map<UUID, Integer> rank = ranks(all.stream().filter(e -> ChallengeEntry.APPROVED.equals(e.getStatus())).toList(), score);
        LocalDateTime opened = LocalDateTime.ofInstant(c.getSubmissionsOpenAt(), ZoneId.systemDefault());
        return all.stream().sorted(byScore(score)).map(e -> {
            long[] s = score.getOrDefault(e.getId(), new long[]{0, 0});
            long flagged = votes.findByEntryIdOrderByCreatedAtDesc(e.getId()).stream()
                    .filter(v -> !Boolean.TRUE.equals(v.getVoided()) && !Boolean.TRUE.equals(v.getPending())
                            && v.getVoter() != null && v.getVoter().getCreatedAt() != null
                            && v.getVoter().getCreatedAt().isAfter(opened))
                    .count();
            User u = e.getUser();
            return new AdminEntry(e.getId(), e.getTitle(), e.getDescription(), photos(e),
                    e.getCertified(), e.getPublicationConsent(), e.getStatus(), e.getAdminNote(),
                    e.getCreatedAt(), e.getUpdatedAt(), u.getId(), displayName(u), u.getEmail(), u.getCreatedAt(),
                    s[0], s[1], rank.getOrDefault(e.getId(), 0), flagged);
        }).toList();
    }

    /** Every registered member, including those who have not sent photos yet ("NONE"). */
    @Transactional(readOnly = true)
    public List<AdminRegistration> adminRegistrations(String slug) {
        Challenge c = bySlug(slug);
        Map<UUID, ChallengeEntry> byUser = new java.util.HashMap<>();
        for (ChallengeEntry e : entries.findByChallengeIdOrderByCreatedAtAsc(c.getId())) {
            byUser.put(e.getUser().getId(), e);
        }
        return registrations.findAllForAdmin(c.getId()).stream().map(r -> {
            User u = r.getUser();
            ChallengeEntry e = byUser.get(u.getId());
            return new AdminRegistration(u.getId(), displayName(u), u.getEmail(), u.getPhone(), u.getAvatarUrl(),
                    r.getCreatedAt(), e == null ? "NONE" : e.getStatus(), e == null ? 0 : photos(e).size());
        }).toList();
    }

    @Transactional
    public AdminEntry setStatus(String slug, UUID entryId, StatusRequest req, User admin) {
        changed();
        Challenge c = bySlug(slug);
        String status = req.status() == null ? "" : req.status().trim().toUpperCase(Locale.ROOT);
        if (!ADMIN_STATUSES.contains(status)) throw new BadRequestException("Unknown status");
        ChallengeEntry e = entries.findById(entryId)
                .filter(x -> x.getChallenge().getId().equals(c.getId()))
                .orElseThrow(() -> new ResourceNotFoundException("Entry not found"));
        String note = req.note() == null || req.note().isBlank() ? null : req.note().trim();
        e.setStatus(status);
        e.setAdminNote(note);
        e.setReviewedAt(LocalDateTime.now());
        e.setReviewedBy(admin.getId());
        entries.save(e);
        notifyStudent(e, status, note);
        return adminEntries(slug).stream().filter(a -> a.id().equals(entryId)).findFirst().orElseThrow();
    }

    private void notifyStudent(ChallengeEntry e, String status, String note) {
        String title;
        String msg;
        switch (status) {
            case ChallengeEntry.APPROVED -> { title = "Your cake is in the gallery"; msg = "Your New Year cake was approved and is now in the challenge gallery."; }
            case ChallengeEntry.CHANGES_REQUESTED -> { title = "The academy asks for a change"; msg = note != null ? note : "Please update your challenge entry."; }
            case ChallengeEntry.REJECTED -> { title = "Your challenge entry was not accepted"; msg = note != null ? note : "Your entry does not meet the challenge rules."; }
            case ChallengeEntry.DISQUALIFIED -> { title = "Your challenge entry was disqualified"; msg = note != null ? note : "Your entry breaks the challenge rules."; }
            default -> { return; }
        }
        try {
            notifications.createNotification(e.getUser(), title, msg, NotificationType.SYSTEM, "/challenge");
        } catch (Exception ex) {
            log.warn("Could not notify challenge entrant {}: {}", e.getUser().getId(), ex.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public List<AdminVote> adminVotes(String slug, UUID entryId) {
        Challenge c = bySlug(slug);
        LocalDateTime opened = LocalDateTime.ofInstant(c.getSubmissionsOpenAt(), ZoneId.systemDefault());
        List<ChallengeVote> list = votes.findByEntryIdOrderByCreatedAtDesc(entryId);
        Map<String, Long> perIp = list.stream().filter(v -> network(v) != null)
                .collect(Collectors.groupingBy(ChallengeService::network, Collectors.counting()));
        return list.stream().map(v -> {
            User u = v.getVoter();
            String net = network(v);
            long sameIp = net == null ? 0 : perIp.getOrDefault(net, 0L);
            if (u == null) { // guest: name + email they gave, "verified" = clicked the email link
                return new AdminVote(v.getId(), (v.getGuestFirstName() + " " + v.getGuestLastName()).trim(), v.getGuestEmail(),
                        "GUEST", v.getPoints(), null, false, !Boolean.TRUE.equals(v.getPending()), net, sameIp,
                        Boolean.TRUE.equals(v.getVoided()), v.getVoidedReason(), v.getCreatedAt(),
                        Boolean.TRUE.equals(v.getPending()));
            }
            return new AdminVote(v.getId(), displayName(u), u.getEmail(), v.getVoterRole(), v.getPoints(),
                    u.getCreatedAt(), u.getCreatedAt() != null && u.getCreatedAt().isAfter(opened),
                    Boolean.TRUE.equals(u.getIsEmailVerified()), net, sameIp,
                    Boolean.TRUE.equals(v.getVoided()), v.getVoidedReason(), v.getCreatedAt(), false);
        }).toList();
    }

    /** A short label of the voter's connection for the admin (from the IP hash; never the IP itself). */
    private static String network(ChallengeVote v) {
        if (v.getIpHash() != null) return "net-" + v.getIpHash().substring(0, 10);
        return v.getIpAddress() == null ? null : "net-" + sha256(v.getIpAddress()).substring(0, 10); // not hashed yet
    }

    @Transactional
    public void voidVote(UUID voteId, VoidRequest req) {
        changed();
        ChallengeVote v = votes.findById(voteId).orElseThrow(() -> new ResourceNotFoundException("Vote not found"));
        boolean voided = Boolean.TRUE.equals(req.voided());
        v.setVoided(voided);
        v.setVoidedReason(voided && req.reason() != null ? req.reason().trim().substring(0, Math.min(req.reason().trim().length(), 300)) : null);
        votes.save(v);
    }

    // ── helpers ────────────────────────────────────────────────────────────────

    private MyEntry myEntry(ChallengeEntry e) {
        return new MyEntry(e.getId(), e.getTitle(), e.getDescription(), photos(e), e.getCertified(),
                e.getPublicationConsent(), e.getStatus(), e.getAdminNote(), e.getUpdatedAt());
    }

    private List<String> photos(ChallengeEntry e) {
        try {
            return json.readValue(e.getPhotosJson(), new TypeReference<List<String>>() {});
        } catch (Exception ex) {
            return List.of();
        }
    }

    private String writePhotos(List<String> photos) {
        try {
            return json.writeValueAsString(photos);
        } catch (Exception ex) {
            throw new BadRequestException("Could not save the photos.");
        }
    }

    private static String displayName(User u) {
        return u.getFullName() == null || u.getFullName().isBlank() ? "Student" : u.getFullName().trim();
    }

    /** Morocco wall-clock, for messages. */
    public static ZoneId morocco() {
        return MOROCCO;
    }
}
