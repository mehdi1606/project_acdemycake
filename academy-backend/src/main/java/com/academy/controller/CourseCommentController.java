package com.academy.controller;

import com.academy.dto.request.CourseCommentRequest;
import com.academy.dto.response.ApiResponse;
import com.academy.dto.response.CourseCommentResponse;
import com.academy.dto.response.CourseCommentsResponse;
import com.academy.entity.User;
import com.academy.security.UserPrincipal;
import com.academy.service.UserService;
import com.academy.service.coursecomment.CourseCommentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/**
 * A course's own discussion. Not under /api/v1/courses/** on purpose: GETs there are public,
 * and these need a login (access to the course is then checked in the service).
 */
@RestController
@RequestMapping("/api/v1/course-comments")
@RequiredArgsConstructor
@PreAuthorize("isAuthenticated()")
@Tag(name = "Course comments", description = "Comments and questions on a course, for members who have it")
public class CourseCommentController {

    private final CourseCommentService service;
    private final UserService userService;

    @GetMapping("/courses/{courseId}")
    @Operation(summary = "The course's comments (only the count without access to the course)")
    public ResponseEntity<ApiResponse<CourseCommentsResponse>> list(
            @PathVariable UUID courseId,
            @RequestParam(required = false) UUID lessonId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(service.list(me(principal), courseId, lessonId, page, size)));
    }

    @PostMapping("/courses/{courseId}")
    @Operation(summary = "Write a comment or question, or reply to one")
    public ResponseEntity<ApiResponse<CourseCommentResponse>> create(
            @PathVariable UUID courseId,
            @Valid @RequestBody CourseCommentRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(service.create(me(principal), courseId, request)));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Edit your own comment")
    public ResponseEntity<ApiResponse<CourseCommentResponse>> update(
            @PathVariable UUID id,
            @Valid @RequestBody CourseCommentRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(service.update(me(principal), id, request)));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete your comment (instructor of the course and admins: any comment)")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal principal) {
        service.delete(me(principal), id);
        return ResponseEntity.ok(ApiResponse.success("Comment deleted"));
    }

    @PostMapping("/{id}/pin")
    @Operation(summary = "Pin a comment at the top (instructor of the course and admins)")
    public ResponseEntity<ApiResponse<CourseCommentResponse>> pin(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(service.setPinned(me(principal), id, true)));
    }

    @DeleteMapping("/{id}/pin")
    @Operation(summary = "Unpin a comment")
    public ResponseEntity<ApiResponse<CourseCommentResponse>> unpin(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ApiResponse.success(service.setPinned(me(principal), id, false)));
    }

    private User me(UserPrincipal principal) {
        return userService.findById(principal.getId());
    }
}
