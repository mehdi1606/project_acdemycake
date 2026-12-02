package com.academy.controller;

import com.academy.dto.response.ApiResponse;
import com.academy.service.QuizExtraAttemptService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Instructors (their own quizzes) and admins give a student extra attempts, with a reason. */
@RestController
@RequestMapping("/api/v1/instructor/quizzes/{quizId}/extra-attempts")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('INSTRUCTOR', 'ADMIN')")
public class QuizExtraAttemptController {

    private final QuizExtraAttemptService service;

    public record GrantRequest(UUID studentId, Integer attempts, String reason) {}

    @GetMapping
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> list(@PathVariable UUID quizId) {
        return ResponseEntity.ok(ApiResponse.success(service.list(quizId)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<Map<String, Object>>> grant(@PathVariable UUID quizId, @RequestBody GrantRequest body) {
        if (body == null || body.studentId() == null) {
            throw new com.academy.exception.BadRequestException("Choose the student");
        }
        return ResponseEntity.ok(ApiResponse.success(service.grant(quizId, body.studentId(), body.attempts(), body.reason())));
    }
}
