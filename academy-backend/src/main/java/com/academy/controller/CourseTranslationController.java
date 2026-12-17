package com.academy.controller;

import com.academy.dto.response.ApiResponse;
import com.academy.service.CourseTranslationService;
import com.academy.service.CourseTranslationService.Change;
import com.academy.service.CourseTranslationService.CourseTranslations;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Correction screen for a course's French / Arabic / English texts (owner or admin). */
@RestController
@RequestMapping("/api/v1/course-translations")
@RequiredArgsConstructor
public class CourseTranslationController {

    private final CourseTranslationService service;

    public record SaveRequest(List<Change> changes) {}

    @GetMapping("/{courseId}")
    public ResponseEntity<ApiResponse<CourseTranslations>> list(@PathVariable UUID courseId) {
        return ResponseEntity.ok(ApiResponse.success(service.list(courseId)));
    }

    @PutMapping("/{courseId}")
    public ResponseEntity<ApiResponse<Map<String, Integer>>> save(@PathVariable UUID courseId,
                                                                 @RequestBody SaveRequest body) {
        int saved = service.save(courseId, body != null ? body.changes() : List.of());
        return ResponseEntity.ok(ApiResponse.success(Map.of("saved", saved)));
    }
}
