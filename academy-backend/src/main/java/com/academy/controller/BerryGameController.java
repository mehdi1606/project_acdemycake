package com.academy.controller;

import com.academy.dto.response.ApiResponse;
import com.academy.service.BerryGameService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

/**
 * The game played on the maintenance screen. Under /public/platform on purpose: that is what
 * MaintenanceFilter leaves open while the site is closed.
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/public/platform/game")
@Tag(name = "Strawberry game", description = "Highest score of the maintenance screen's game")
public class BerryGameController {

    private final BerryGameService game;

    public record Result(UUID ticket, int score) {}

    @PostMapping("/start")
    public ResponseEntity<ApiResponse<Map<String, Object>>> start() {
        return ResponseEntity.ok(ApiResponse.success(Map.of("ticket", game.start(), "best", game.best())));
    }

    @PostMapping("/finish")
    public ResponseEntity<ApiResponse<Map<String, Object>>> finish(@RequestBody Result r) {
        return ResponseEntity.ok(ApiResponse.success(game.finish(r.ticket(), r.score())));
    }
}
