package com.academy.controller;

import com.academy.dto.ChallengeDtos.*;
import com.academy.dto.response.ApiResponse;
import com.academy.entity.User;
import com.academy.security.RateLimitingFilter;
import com.academy.security.UserPrincipal;
import com.academy.service.UserService;
import com.academy.service.impl.ChallengeService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

/** Cake challenge: public summary and gallery, the student's own actions, and admin moderation. */
@RestController
@RequiredArgsConstructor
@Tag(name = "Challenges", description = "Student cake challenges")
public class ChallengeController {

    private final ChallengeService service;
    private final UserService users;

    @Value("${app.frontend-url}")
    private String frontendUrl;

    // ── public (no sign-in) ────────────────────────────────────────────────────

    /** The challenge currently advertised across the site, or null when there is none. */
    @GetMapping("/api/v1/public/challenges/current")
    public ResponseEntity<ApiResponse<ChallengeView>> current() {
        return ResponseEntity.ok(ApiResponse.success(service.current().orElse(null)));
    }

    @GetMapping("/api/v1/public/challenges/{slug}")
    public ResponseEntity<ApiResponse<ChallengeView>> view(@PathVariable String slug) {
        return ResponseEntity.ok(ApiResponse.success(service.view(slug)));
    }

    /** Approved cakes with their live score and rank. */
    @GetMapping("/api/v1/public/challenges/{slug}/entries")
    public ResponseEntity<ApiResponse<List<EntryCard>>> gallery(@PathVariable String slug) {
        return ResponseEntity.ok(ApiResponse.success(service.gallery(slug)));
    }

    @GetMapping("/api/v1/public/challenges/{slug}/entries/{entryId}")
    public ResponseEntity<ApiResponse<EntryCard>> entry(@PathVariable String slug, @PathVariable UUID entryId) {
        return ResponseEntity.ok(ApiResponse.success(service.entry(slug, entryId)));
    }

    /** Link-preview pages: share these URLs so WhatsApp / Facebook show the cake's photo. */
    @GetMapping(value = "/api/v1/public/challenges/{slug}/share", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> shareChallenge(@PathVariable String slug) {
        service.bySlug(slug);
        return ResponseEntity.ok(service.sharePage(slug, null, site()));
    }

    @GetMapping(value = "/api/v1/public/challenges/{slug}/entries/{entryId}/share", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> shareEntry(@PathVariable String slug, @PathVariable UUID entryId) {
        return ResponseEntity.ok(service.sharePage(slug, entryId, site()));
    }

    /**
     * The guest identifier: 32 random bytes from the server, in a persistent HttpOnly, Secure, SameSite
     * cookie (scripts on the page can't read it). Only its SHA-256 is stored with the votes, so a returning
     * visitor is recognised across visits, tabs and browser restarts for as long as the cookie lives.
     */
    static final String DEVICE_COOKIE = "sl_vote_device";

    /** A guest's votes used and left, for the counter; also gives the browser its identifier on first visit. */
    @GetMapping("/api/v1/public/challenges/{slug}/guest-status")
    public ResponseEntity<ApiResponse<VoteResult>> guestStatus(@PathVariable String slug, HttpServletRequest req) {
        String device = deviceCookie(req);
        boolean fresh = device == null;
        if (fresh) device = ChallengeService.newDeviceToken();
        ResponseEntity.BodyBuilder ok = ResponseEntity.ok()
                .header(org.springframework.http.HttpHeaders.CACHE_CONTROL, "no-store");
        if (fresh) ok.header(org.springframework.http.HttpHeaders.SET_COOKIE, deviceSetCookie(device, req));
        return ok.body(ApiResponse.success(service.guestStatus(slug, ChallengeService.sha256(device))));
    }

    /** Vote without an account: first name, last name and email (not verified); it counts at once. */
    @PostMapping("/api/v1/public/challenges/{slug}/entries/{entryId}/guest-vote")
    public ResponseEntity<ApiResponse<VoteResult>> guestVote(@PathVariable String slug, @PathVariable UUID entryId,
                                                             @RequestBody GuestVoteRequest body, HttpServletRequest req) {
        String device = deviceCookie(req);
        boolean fresh = device == null;
        if (fresh) device = ChallengeService.newDeviceToken();
        VoteResult r = service.guestVote(slug, entryId, body.firstName(), body.lastName(), body.email(), body.website(),
                RateLimitingFilter.clientIp(req), req.getHeader("User-Agent"), ChallengeService.sha256(device), fresh,
                body.challengeToken(), body.challengeSolution());
        return ResponseEntity.ok().header(org.springframework.http.HttpHeaders.SET_COOKIE, deviceSetCookie(device, req))
                .body(ApiResponse.success(r));
    }

    private static String deviceCookie(HttpServletRequest req) {
        if (req.getCookies() == null) return null;
        for (jakarta.servlet.http.Cookie k : req.getCookies()) {
            if (DEVICE_COOKIE.equals(k.getName()) && k.getValue() != null && k.getValue().matches("[A-Za-z0-9_-]{40,100}")) {
                return k.getValue();
            }
        }
        return null;
    }

    /** Re-sent with every vote so the 400-day lifetime starts again. */
    private static String deviceSetCookie(String device, HttpServletRequest req) {
        boolean localHttp = !req.isSecure() && !"https".equalsIgnoreCase(req.getHeader("X-Forwarded-Proto"))
                && ("localhost".equals(req.getServerName()) || "127.0.0.1".equals(req.getServerName()));
        return org.springframework.http.ResponseCookie.from(DEVICE_COOKIE, device)
                .httpOnly(true).secure(!localHttp) // Secure everywhere except plain-http local development
                .sameSite("Lax").path("/api/v1/public/challenges").maxAge(java.time.Duration.ofDays(400)).build().toString();
    }

    /** The link from the email. */
    @PostMapping("/api/v1/public/challenges/votes/confirm")
    public ResponseEntity<ApiResponse<ChallengeService.ConfirmResult>> confirmVote(@RequestBody ConfirmVoteRequest body) {
        return ResponseEntity.ok(ApiResponse.success(service.confirmGuestVote(body.token())));
    }

    private String site() {
        return frontendUrl == null ? "" : frontendUrl.replaceAll("/+$", "");
    }

    // ── signed-in ──────────────────────────────────────────────────────────────

    @GetMapping("/api/v1/challenges/{slug}/me")
    public ResponseEntity<ApiResponse<MyStatus>> me(@PathVariable String slug, @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.me(slug, user(p))));
    }

    @PostMapping("/api/v1/challenges/{slug}/register")
    public ResponseEntity<ApiResponse<MyStatus>> register(@PathVariable String slug, @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success("Registered", service.register(slug, user(p))));
    }

    @PostMapping("/api/v1/challenges/{slug}/photos")
    public ResponseEntity<ApiResponse<String>> upload(@PathVariable String slug, @RequestParam("file") MultipartFile file,
                                                      @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success("Photo uploaded", service.uploadPhoto(slug, user(p), file)));
    }

    @PutMapping("/api/v1/challenges/{slug}/entry")
    public ResponseEntity<ApiResponse<MyStatus>> save(@PathVariable String slug, @RequestBody SaveEntryRequest body,
                                                      @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success("Entry saved", service.saveEntry(slug, user(p), body)));
    }

    /** An account's vote: 3 per challenge on every device and session, final (there is no "remove vote"). */
    @PostMapping("/api/v1/challenges/{slug}/entries/{entryId}/vote")
    public ResponseEntity<ApiResponse<VoteResult>> vote(@PathVariable String slug, @PathVariable UUID entryId,
                                                        @RequestBody(required = false) VoteRequest body,
                                                        @AuthenticationPrincipal UserPrincipal p, HttpServletRequest req) {
        return ResponseEntity.ok(ApiResponse.success(service.vote(slug, entryId, user(p), RateLimitingFilter.clientIp(req),
                req.getHeader("User-Agent"), body == null ? null : body.challengeToken(), body == null ? null : body.challengeSolution())));
    }

    // ── admin (secured by /api/v1/admin/** -> ADMIN) ───────────────────────────

    @GetMapping("/api/v1/admin/challenges/{slug}/registrations")
    public ResponseEntity<ApiResponse<List<AdminRegistration>>> adminRegistrations(@PathVariable String slug) {
        return ResponseEntity.ok(ApiResponse.success(service.adminRegistrations(slug)));
    }

    @GetMapping("/api/v1/admin/challenges/{slug}/entries")
    public ResponseEntity<ApiResponse<List<AdminEntry>>> adminEntries(@PathVariable String slug) {
        return ResponseEntity.ok(ApiResponse.success(service.adminEntries(slug)));
    }

    @PutMapping("/api/v1/admin/challenges/{slug}/entries/{entryId}/status")
    public ResponseEntity<ApiResponse<AdminEntry>> setStatus(@PathVariable String slug, @PathVariable UUID entryId,
                                                             @RequestBody StatusRequest body,
                                                             @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.setStatus(slug, entryId, body, user(p))));
    }

    @GetMapping("/api/v1/admin/challenges/{slug}/entries/{entryId}/votes")
    public ResponseEntity<ApiResponse<List<AdminVote>>> adminVotes(@PathVariable String slug, @PathVariable UUID entryId) {
        return ResponseEntity.ok(ApiResponse.success(service.adminVotes(slug, entryId)));
    }

    @PutMapping("/api/v1/admin/challenges/votes/{voteId}")
    public ResponseEntity<ApiResponse<Void>> voidVote(@PathVariable UUID voteId, @RequestBody VoidRequest body) {
        service.voidVote(voteId, body);
        return ResponseEntity.ok(ApiResponse.success("Saved"));
    }

    private User user(UserPrincipal p) {
        return users.findById(p.getId());
    }
}
