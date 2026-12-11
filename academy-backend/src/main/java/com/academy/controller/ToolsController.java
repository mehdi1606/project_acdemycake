package com.academy.controller;

import com.academy.dto.response.ApiResponse;
import com.academy.service.SettingsService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Pastry tools for members. The calculators run in the browser (deterministic, no AI, no API);
 * the server only keeps the few coefficients the admin can tune.
 */
@RestController
@RequiredArgsConstructor
@Tag(name = "Tools", description = "Settings of the members' pastry calculators")
public class ToolsController {

    private final SettingsService settings;

    public record CakeCalculatorRequest(BigDecimal heartCoefficient, BigDecimal heightReference) {}

    @GetMapping("/api/v1/public/tools/cake-servings")
    public ResponseEntity<ApiResponse<Map<String, Object>>> cakeServings() {
        return ResponseEntity.ok(ApiResponse.success(cakeSettings()));
    }

    @PutMapping("/api/v1/admin/tools/cake-servings")
    public ResponseEntity<ApiResponse<Map<String, Object>>> saveCakeServings(@RequestBody CakeCalculatorRequest body) {
        if (body != null) settings.updateCakeCalculator(body.heartCoefficient(), body.heightReference());
        return ResponseEntity.ok(ApiResponse.success("Saved", cakeSettings()));
    }

    private Map<String, Object> cakeSettings() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("heartCoefficient", settings.getCakeHeartCoefficient());
        m.put("heightReference", settings.getCakeHeightReference());
        return m;
    }
}
