package com.academy.controller;

import com.academy.dto.response.ApiResponse;
import com.academy.security.UserPrincipal;
import com.academy.service.push.AcademyUpdateService;
import com.academy.service.push.WebPushService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Phone/computer notifications (Web Push) and the official "Academy updates".
 * Public: the server key, (un)subscribing a device, reading the updates.
 * Admin (/api/v1/admin/** = ADMIN in SecurityConfig): publishing, deleting, testing.
 */
@RestController
@RequiredArgsConstructor
@Tag(name = "Notifications & updates", description = "Web Push subscriptions and the Academy updates post")
public class PushController {

    private final WebPushService push;
    private final AcademyUpdateService updates;

    @GetMapping("/api/v1/public/push/key")
    public ResponseEntity<ApiResponse<Map<String, String>>> key() {
        return ResponseEntity.ok(ApiResponse.success(Map.of("publicKey", push.publicKey())));
    }

    public record SubscribeRequest(String endpoint, Keys keys, String lang) {
        public record Keys(String p256dh, String auth) {}
    }

    @PostMapping("/api/v1/public/push/subscribe")
    @Operation(summary = "Register this browser/phone for notifications (linked to the member when signed in)")
    public ResponseEntity<ApiResponse<Void>> subscribe(@RequestBody SubscribeRequest req,
                                                       @AuthenticationPrincipal UserPrincipal principal,
                                                       HttpServletRequest http) {
        push.subscribe(principal == null ? null : principal.getId(), req.endpoint(),
                req.keys() == null ? null : req.keys().p256dh(), req.keys() == null ? null : req.keys().auth(),
                req.lang(), http.getHeader("User-Agent"));
        return ResponseEntity.ok(ApiResponse.success("Notifications on", null));
    }

    public record EndpointRequest(String endpoint) {}

    @PostMapping("/api/v1/public/push/unsubscribe")
    public ResponseEntity<ApiResponse<Void>> unsubscribe(@RequestBody EndpointRequest req) {
        push.unsubscribe(req.endpoint());
        return ResponseEntity.ok(ApiResponse.success("Notifications off", null));
    }

    @GetMapping("/api/v1/public/updates")
    @Operation(summary = "Latest Academy updates, newest first")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> list(@RequestParam(defaultValue = "20") int limit) {
        return ResponseEntity.ok(ApiResponse.success(updates.latest(limit).stream().map(PushController::publicView).toList()));
    }

    private static Map<String, Object> publicView(AcademyUpdateService.Update u) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", u.id());
        m.put("title", u.title());
        m.put("body", u.body());
        m.put("titleAr", u.titleAr());
        m.put("bodyAr", u.bodyAr());
        m.put("linkUrl", u.linkUrl());
        m.put("createdAt", u.createdAt());
        return m;
    }

    // ── admin ─────────────────────────────────────────────────────────────────

    @GetMapping("/api/v1/admin/updates")
    public ResponseEntity<ApiResponse<Map<String, Object>>> adminList() {
        Map<String, Object> m = new LinkedHashMap<>(push.stats());
        m.put("updates", updates.latest(50));
        return ResponseEntity.ok(ApiResponse.success(m));
    }

    @PostMapping("/api/v1/admin/updates")
    @Operation(summary = "Publish an update in the community (and send it as a notification)")
    public ResponseEntity<ApiResponse<AcademyUpdateService.Update>> publish(@RequestBody AcademyUpdateService.Draft draft,
                                                                            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success("Update published", updates.publish(draft, principal.getId())));
    }

    @DeleteMapping("/api/v1/admin/updates/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable UUID id) {
        updates.delete(id);
        return ResponseEntity.ok(ApiResponse.success("Update deleted", null));
    }

    @PostMapping("/api/v1/admin/updates/test")
    @Operation(summary = "Send a sample notification to the admin's own devices")
    public ResponseEntity<ApiResponse<WebPushService.Result>> test(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(updates.test(principal.getId())));
    }
}
