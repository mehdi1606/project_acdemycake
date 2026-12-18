package com.academy.controller;

import com.academy.dto.response.ApiResponse;
import com.academy.security.RateLimitingFilter;
import com.academy.security.UserPrincipal;
import com.academy.service.PackOrderService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

/** The New Year box: public order form (/ordern) and the admin's list of requests. */
@RestController
@RequiredArgsConstructor
@Tag(name = "Pack orders", description = "Seasonal pack order requests")
public class PackOrderController {

    private final PackOrderService service;

    @GetMapping("/api/v1/public/coffret")
    public ResponseEntity<ApiResponse<Map<String, Object>>> status() {
        return ResponseEntity.ok(ApiResponse.success(service.status()));
    }

    @PostMapping("/api/v1/public/coffret/orders")
    public ResponseEntity<ApiResponse<Map<String, Object>>> order(@RequestBody PackOrderService.OrderRequest body,
                                                                  @AuthenticationPrincipal UserPrincipal me,
                                                                  HttpServletRequest request) {
        return ResponseEntity.ok(ApiResponse.success("Order received",
                service.place(body, me, RateLimitingFilter.clientIp(request))));
    }

    @GetMapping("/api/v1/admin/pack-orders")
    public ResponseEntity<ApiResponse<Map<String, Object>>> list() {
        return ResponseEntity.ok(ApiResponse.success(service.adminList()));
    }

    @PatchMapping("/api/v1/admin/pack-orders/{id}")
    public ResponseEntity<ApiResponse<Void>> update(@PathVariable UUID id,
                                                    @RequestBody PackOrderService.UpdateRequest body) {
        service.update(id, body);
        return ResponseEntity.ok(ApiResponse.success("Saved"));
    }

    public record OpenRequest(Boolean open) {}

    @PutMapping("/api/v1/admin/pack-orders/open")
    public ResponseEntity<ApiResponse<Map<String, Object>>> open(@RequestBody OpenRequest body) {
        service.setOpen(body != null && Boolean.TRUE.equals(body.open()));
        return ResponseEntity.ok(ApiResponse.success(service.status()));
    }
}
