package com.academy.controller;

import com.academy.dto.response.ApiResponse;
import com.academy.dto.response.MemberProfileResponse;
import com.academy.security.UserPrincipal;
import com.academy.service.member.MemberProfileService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Member profiles — signed-in members only (SecurityConfig: anyRequest().authenticated()). */
@RestController
@RequestMapping("/api/v1/members")
@RequiredArgsConstructor
@Tag(name = "Members", description = "Member profiles seen by other members")
public class MemberProfileController {

    private final MemberProfileService memberProfileService;
    private final com.academy.service.member.MemberDirectoryService directory;

    /** Real badges for up to 200 members at once (names in the community, reviews, chat). */
    @GetMapping("/badges")
    @Operation(summary = "Badges of several members: ids=comma-separated UUIDs")
    public ResponseEntity<ApiResponse<java.util.Map<UUID, com.academy.service.member.MemberDirectoryService.Badge>>> badges(
            @org.springframework.web.bind.annotation.RequestParam java.util.List<UUID> ids) {
        return ResponseEntity.ok(ApiResponse.success(directory.badges(ids)));
    }

    /** Members page: search by name, highest badges first. */
    @GetMapping
    @Operation(summary = "Member directory")
    public ResponseEntity<ApiResponse<java.util.Map<String, Object>>> list(
            @org.springframework.web.bind.annotation.RequestParam(required = false) String search,
            @org.springframework.web.bind.annotation.RequestParam(required = false) String role,
            @org.springframework.web.bind.annotation.RequestParam(defaultValue = "0") int page,
            @org.springframework.web.bind.annotation.RequestParam(defaultValue = "24") int size) {
        return ResponseEntity.ok(ApiResponse.success(directory.page(search, role, page, size)));
    }

    @GetMapping("/leaderboard")
    @Operation(summary = "Top badges and most active members this month")
    public ResponseEntity<ApiResponse<java.util.Map<String, Object>>> leaderboard() {
        return ResponseEntity.ok(ApiResponse.success(directory.leaderboard()));
    }

    @GetMapping("/{id}")
    @Operation(summary = "A member's profile: badge, progress, achievements (no contact details or marks)")
    public ResponseEntity<ApiResponse<MemberProfileResponse>> get(@PathVariable UUID id,
                                                                  @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(memberProfileService.getProfile(id, principal.getId())));
    }
}
