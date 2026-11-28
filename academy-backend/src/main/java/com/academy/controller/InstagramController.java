package com.academy.controller;

import com.academy.dto.response.ApiResponse;
import com.academy.service.instagram.InstagramService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Chef Sara's Instagram in the community.
 * Public reads (her Instagram is public anyway); connection and sync are admin-only
 * (SecurityConfig: /api/v1/admin/** = ADMIN, /api/v1/public/** = everyone).
 */
@RestController
@RequiredArgsConstructor
@Tag(name = "Instagram", description = "Chef Sara's Instagram posts and stories in the community")
public class InstagramController {

    private final InstagramService instagram;

    @GetMapping("/api/v1/public/instagram/stories")
    @Operation(summary = "Live Instagram stories (last 24 hours)")
    public ResponseEntity<ApiResponse<Map<String, Object>>> stories() {
        Map<String, Object> body = new java.util.LinkedHashMap<>(instagram.profile());
        body.put("stories", instagram.stories());
        return ResponseEntity.ok(ApiResponse.success(body));
    }

    @GetMapping("/api/v1/public/instagram/posts")
    @Operation(summary = "Latest Instagram posts")
    public ResponseEntity<ApiResponse<List<InstagramService.Media>>> posts(@RequestParam(defaultValue = "30") int limit) {
        return ResponseEntity.ok(ApiResponse.success(instagram.posts(limit)));
    }

    // ── admin ─────────────────────────────────────────────────────────────────

    @GetMapping("/api/v1/admin/instagram")
    public ResponseEntity<ApiResponse<Map<String, Object>>> status() {
        return ResponseEntity.ok(ApiResponse.success(instagram.status()));
    }

    public record TokenRequest(String token) {}

    @PutMapping("/api/v1/admin/instagram/token")
    @Operation(summary = "Connect Instagram with a long-lived access token (checked with Instagram, never returned)")
    public ResponseEntity<ApiResponse<Map<String, Object>>> connect(@RequestBody TokenRequest req) {
        return ResponseEntity.ok(ApiResponse.success("Instagram connected", instagram.connect(req.token())));
    }

    @PostMapping("/api/v1/admin/instagram/sync")
    public ResponseEntity<ApiResponse<Map<String, Object>>> sync() {
        return ResponseEntity.ok(ApiResponse.success(instagram.syncNow()));
    }

    @DeleteMapping("/api/v1/admin/instagram")
    public ResponseEntity<ApiResponse<Map<String, Object>>> disconnect() {
        instagram.disconnect();
        return ResponseEntity.ok(ApiResponse.success(instagram.status()));
    }
}
