package com.academy.controller;

import com.academy.dto.response.ApiResponse;
import com.academy.security.UserPrincipal;
import com.academy.service.WorkspaceService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

/** "My Business": the member's private workspace. Every call only ever sees the caller's own rows. */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/workspace")
@Tag(name = "Workspace", description = "Members' private business workspace")
public class WorkspaceController {

    private final WorkspaceService workspace;

    /** Open or "coming soon", and whether the caller pre-registered. */
    @GetMapping("/launch")
    public ResponseEntity<ApiResponse<Map<String, Object>>> launch(@AuthenticationPrincipal UserPrincipal me) {
        return ResponseEntity.ok(ApiResponse.success(workspace.launchStatus(me)));
    }

    @PostMapping("/preregister")
    public ResponseEntity<ApiResponse<Map<String, Object>>> preRegister(@AuthenticationPrincipal UserPrincipal me) {
        return ResponseEntity.ok(ApiResponse.success(workspace.preRegister(me, true)));
    }

    @DeleteMapping("/preregister")
    public ResponseEntity<ApiResponse<Map<String, Object>>> cancelPreRegister(@AuthenticationPrincipal UserPrincipal me) {
        return ResponseEntity.ok(ApiResponse.success(workspace.preRegister(me, false)));
    }

    @GetMapping
    public ResponseEntity<ApiResponse<Map<String, Object>>> all(@AuthenticationPrincipal UserPrincipal me) {
        return ResponseEntity.ok(ApiResponse.success(workspace.all(me)));
    }

    @PutMapping("/settings")
    public ResponseEntity<ApiResponse<Map<String, Object>>> settings(@AuthenticationPrincipal UserPrincipal me,
                                                                     @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(ApiResponse.success(workspace.saveSettings(me, body)));
    }

    @PostMapping("/items/{kind}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> create(@AuthenticationPrincipal UserPrincipal me,
                                                                   @PathVariable String kind,
                                                                   @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(ApiResponse.success(workspace.create(me, kind, body)));
    }

    @PutMapping("/items/{id}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> update(@AuthenticationPrincipal UserPrincipal me,
                                                                   @PathVariable UUID id,
                                                                   @RequestBody Map<String, Object> body) {
        return ResponseEntity.ok(ApiResponse.success(workspace.update(me, id, body)));
    }

    @DeleteMapping("/items/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@AuthenticationPrincipal UserPrincipal me, @PathVariable UUID id) {
        workspace.delete(me, id);
        return ResponseEntity.ok(ApiResponse.success("Deleted"));
    }
}
