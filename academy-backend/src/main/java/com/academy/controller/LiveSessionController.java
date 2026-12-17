package com.academy.controller;

import com.academy.dto.LiveDtos.*;
import com.academy.dto.response.ApiResponse;
import com.academy.entity.User;
import com.academy.security.UserPrincipal;
import com.academy.service.UserService;
import com.academy.service.impl.LiveSessionService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.UUID;

/** Premium live sessions: members register and join; the host starts and ends; admins schedule. */
@RestController
@RequiredArgsConstructor
@Tag(name = "Lives", description = "Premium live sessions (LiveKit)")
public class LiveSessionController {

    private final LiveSessionService service;
    private final UserService users;

    // ── signed-in members, hosts and staff ─────────────────────────────────────

    @GetMapping("/api/v1/lives")
    public ResponseEntity<ApiResponse<LivesPage>> page(@AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.page(user(p))));
    }

    @GetMapping("/api/v1/lives/{id}")
    public ResponseEntity<ApiResponse<LiveCard>> get(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.get(id, user(p))));
    }

    @PostMapping("/api/v1/lives/{id}/register")
    public ResponseEntity<ApiResponse<LiveCard>> register(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success("Registered", service.register(id, user(p))));
    }

    @DeleteMapping("/api/v1/lives/{id}/register")
    public ResponseEntity<ApiResponse<LiveCard>> unregister(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success("Unregistered", service.unregister(id, user(p))));
    }

    /** Short-lived LiveKit token, issued only to the host, staff and registered premium members. */
    @PostMapping("/api/v1/lives/{id}/join")
    public ResponseEntity<ApiResponse<JoinInfo>> join(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.join(id, user(p))));
    }

    /** Questions for the chef: the host and staff get them all, everyone else their own. */
    @GetMapping("/api/v1/lives/{id}/questions")
    public ResponseEntity<ApiResponse<QuestionsView>> questions(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.questions(id, user(p))));
    }

    @PostMapping("/api/v1/lives/{id}/questions")
    public ResponseEntity<ApiResponse<QuestionsView>> ask(@PathVariable UUID id, @RequestBody QuestionRequest body,
                                                          @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success("Question sent", service.ask(id, body, user(p))));
    }

    /** A photo to attach to a question (uploaded first; its address goes with the question). */
    @PostMapping(value = "/api/v1/lives/{id}/questions/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<String>> questionPhoto(@PathVariable UUID id, @RequestParam("file") MultipartFile file,
                                                             @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success("Photo added", service.uploadQuestionPhoto(id, file, user(p))));
    }

    @PutMapping("/api/v1/lives/{id}/questions/{questionId}")
    public ResponseEntity<ApiResponse<QuestionsView>> editQuestion(@PathVariable UUID id, @PathVariable long questionId,
                                                                   @RequestBody QuestionRequest body,
                                                                   @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.editQuestion(id, questionId, body, user(p))));
    }

    @DeleteMapping("/api/v1/lives/{id}/questions/{questionId}")
    public ResponseEntity<ApiResponse<QuestionsView>> deleteQuestion(@PathVariable UUID id, @PathVariable long questionId,
                                                                     @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.deleteQuestion(id, questionId, user(p))));
    }

    /** The host ticks a question off once answered. */
    @PutMapping("/api/v1/lives/{id}/questions/{questionId}/answered")
    public ResponseEntity<ApiResponse<QuestionsView>> answered(@PathVariable UUID id, @PathVariable long questionId,
                                                               @RequestBody AnsweredRequest body,
                                                               @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.markAnswered(id, questionId, body != null && body.answered(), user(p))));
    }

    /** The chat so far (the latest lines), for whoever may be in the room. */
    @GetMapping("/api/v1/lives/{id}/chat")
    public ResponseEntity<ApiResponse<List<ChatLine>>> chat(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.chat(id, user(p))));
    }

    /** Keeps one chat line (the browser also sends it live to the room). */
    @PostMapping("/api/v1/lives/{id}/chat")
    public ResponseEntity<ApiResponse<ChatLine>> postChat(@PathVariable UUID id, @RequestBody ChatRequest body,
                                                          @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.postChat(id, body, user(p))));
    }

    @PostMapping("/api/v1/lives/{id}/go-live")
    public ResponseEntity<ApiResponse<LiveCard>> goLive(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.goLive(id, user(p))));
    }

    /** Host (or admin) brings one member on stage: the server grants them camera and microphone. */
    @PostMapping("/api/v1/lives/{id}/stage/{userId}")
    public ResponseEntity<ApiResponse<LiveCard>> invite(@PathVariable UUID id, @PathVariable UUID userId,
                                                        @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.inviteToStage(id, userId, user(p))));
    }

    /** Host (or admin) sends the guest back to watching, or the guest leaves the stage. */
    @DeleteMapping("/api/v1/lives/{id}/stage")
    public ResponseEntity<ApiResponse<LiveCard>> leaveStage(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.leaveStage(id, user(p))));
    }

    @PostMapping("/api/v1/lives/{id}/end")
    public ResponseEntity<ApiResponse<LiveCard>> end(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal p) {
        return ResponseEntity.ok(ApiResponse.success(service.endLive(id, user(p))));
    }

    // ── admin (secured by /api/v1/admin/** -> ADMIN) ───────────────────────────

    @GetMapping("/api/v1/admin/lives/config")
    public ResponseEntity<ApiResponse<LiveConfig>> config() {
        return ResponseEntity.ok(ApiResponse.success(service.config()));
    }

    @GetMapping("/api/v1/admin/lives/hosts")
    public ResponseEntity<ApiResponse<List<HostOption>>> hosts() {
        return ResponseEntity.ok(ApiResponse.success(service.hosts()));
    }

    /** Cover picture upload (JPG, PNG or WebP, 8 MB max); returns its address for the live form. */
    @PostMapping(value = "/api/v1/admin/lives/cover", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<String>> cover(@RequestParam("file") MultipartFile file) {
        return ResponseEntity.ok(ApiResponse.success("Picture uploaded", service.uploadCover(file)));
    }

    @GetMapping("/api/v1/admin/lives")
    public ResponseEntity<ApiResponse<List<AdminLive>>> adminList() {
        return ResponseEntity.ok(ApiResponse.success(service.adminList()));
    }

    @PostMapping("/api/v1/admin/lives")
    public ResponseEntity<ApiResponse<AdminLive>> create(@RequestBody LiveRequest body) {
        return ResponseEntity.ok(ApiResponse.success("Live scheduled", service.create(body)));
    }

    @PutMapping("/api/v1/admin/lives/{id}")
    public ResponseEntity<ApiResponse<AdminLive>> update(@PathVariable UUID id, @RequestBody LiveRequest body) {
        return ResponseEntity.ok(ApiResponse.success("Live saved", service.update(id, body)));
    }

    @PutMapping("/api/v1/admin/lives/{id}/status")
    public ResponseEntity<ApiResponse<AdminLive>> status(@PathVariable UUID id, @RequestBody StatusRequest body) {
        return ResponseEntity.ok(ApiResponse.success(service.setStatus(id, body == null ? null : body.status())));
    }

    @DeleteMapping("/api/v1/admin/lives/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable UUID id) {
        service.delete(id);
        return ResponseEntity.ok(ApiResponse.success("Deleted"));
    }

    @GetMapping("/api/v1/admin/lives/{id}/registrations")
    public ResponseEntity<ApiResponse<List<AdminRegistrant>>> registrations(@PathVariable UUID id) {
        return ResponseEntity.ok(ApiResponse.success(service.adminRegistrants(id)));
    }

    private User user(UserPrincipal p) {
        return users.findById(p.getId());
    }
}
