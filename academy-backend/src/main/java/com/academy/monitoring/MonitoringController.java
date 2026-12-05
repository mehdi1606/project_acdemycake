package com.academy.monitoring;

import com.academy.dto.response.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Platform monitoring, for super admins only (SecurityConfig: /api/v1/superadmin/** needs ROLE_SUPERADMIN). */
@RestController
@RequestMapping("/api/v1/superadmin/monitoring")
@RequiredArgsConstructor
public class MonitoringController {

    private final MonitoringService monitoring;

    @GetMapping
    public ResponseEntity<ApiResponse<Map<String, Object>>> snapshot() {
        return ResponseEntity.ok(ApiResponse.success(monitoring.snapshot()));
    }

    @GetMapping("/logs")
    public ResponseEntity<ApiResponse<Map<String, Object>>> logs(@RequestParam(required = false) String level,
                                                                 @RequestParam(required = false) String q,
                                                                 @RequestParam(defaultValue = "200") int limit,
                                                                 @RequestParam(required = false) Long before) {
        return ResponseEntity.ok(ApiResponse.success(monitoring.logs(level, q, limit, before)));
    }

    @PostMapping("/test-alert")
    public ResponseEntity<ApiResponse<Map<String, Object>>> testAlert() {
        return ResponseEntity.ok(ApiResponse.success(Map.of("sentTo", monitoring.sendTest())));
    }
}
