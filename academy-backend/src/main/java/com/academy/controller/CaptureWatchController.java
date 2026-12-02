package com.academy.controller;

import com.academy.dto.response.ApiResponse;
import com.academy.security.UserPrincipal;
import com.academy.service.CaptureWatchService;
import com.academy.service.UserService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Screenshot attempts and yellow cards.
 * Members report an attempt (POST /api/v1/captures); the admin part is under /api/v1/admin/captures
 * (SecurityConfig: /api/v1/admin/** = ADMIN only).
 */
@RestController
@RequiredArgsConstructor
@Tag(name = "Capture watch", description = "Screenshot attempts and yellow cards")
public class CaptureWatchController {

    private final CaptureWatchService service;

    public record AttemptRequest(String kind, String page, UUID lessonId, UUID ebookId) {}
    public record CardRequest(UUID userId, UUID eventId, String source, String reason) {}

    @PostMapping("/api/v1/captures")
    public ResponseEntity<ApiResponse<Void>> attempt(@AuthenticationPrincipal UserPrincipal me,
                                                     @RequestBody AttemptRequest body, HttpServletRequest request) {
        if (me != null && body != null) {
            service.record(me.getId(), body.kind(), body.page(), body.lessonId(), body.ebookId(), request.getHeader("User-Agent"));
        }
        return ResponseEntity.ok(ApiResponse.success("Recorded"));
    }

    @GetMapping("/api/v1/admin/captures")
    public ResponseEntity<ApiResponse<Map<String, Object>>> events(
            @RequestParam(defaultValue = "NEW") String status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size) {
        return ResponseEntity.ok(ApiResponse.success(service.events(status, search, page, size)));
    }

    @GetMapping("/api/v1/admin/captures/members")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> members() {
        return ResponseEntity.ok(ApiResponse.success(service.members()));
    }

    @PostMapping("/api/v1/admin/captures/cards")
    public ResponseEntity<ApiResponse<Map<String, Object>>> card(@AuthenticationPrincipal UserPrincipal me,
                                                                 @RequestBody CardRequest body) {
        if (body == null) throw new com.academy.exception.BadRequestException("Nothing to save");
        return ResponseEntity.ok(ApiResponse.success(
                service.giveCard(me == null ? null : me.getId(), body.userId(), body.eventId(), body.source(), body.reason())));
    }

    @PostMapping("/api/v1/admin/captures/{eventId}/dismiss")
    public ResponseEntity<ApiResponse<Void>> dismiss(@PathVariable UUID eventId) {
        service.dismiss(eventId);
        return ResponseEntity.ok(ApiResponse.success("Dismissed"));
    }
}
