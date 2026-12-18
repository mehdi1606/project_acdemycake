package com.academy.controller;

import com.academy.dto.response.ApiResponse;
import com.academy.security.RateLimitingFilter;
import com.academy.security.UserPrincipal;
import com.academy.service.BoutiqueService;
import com.academy.service.SettingsService;
import com.academy.service.notify.BusinessLaunchAnnouncer;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Boutique and platform switches.
 *  /api/v1/public/...         anyone (SecurityConfig: /api/v1/public/** is open)
 *  /api/v1/brand/...          brand logins (and the admin, naming a brand with ?brandId=)
 *  /api/v1/admin/boutique/... admin only (SecurityConfig: /api/v1/admin/** = ADMIN)
 */
@RestController
@RequiredArgsConstructor
@Tag(name = "Boutique", description = "Brands, products, cash-on-delivery orders and reservations")
public class BoutiqueController {

    private final BoutiqueService service;
    private final SettingsService settings;
    private final BusinessLaunchAnnouncer businessLaunch;

    // ── Public ──────────────────────────────────────────────────────────────

    @GetMapping("/api/v1/public/platform")
    public ResponseEntity<ApiResponse<Map<String, Object>>> platform() {
        return ResponseEntity.ok(ApiResponse.success(service.status()));
    }

    @GetMapping("/api/v1/public/boutique/brands")
    public ResponseEntity<ApiResponse<Map<String, Object>>> brands(@AuthenticationPrincipal UserPrincipal me) {
        return ResponseEntity.ok(ApiResponse.success(service.publicBrands(me)));
    }

    @GetMapping("/api/v1/public/boutique/products")
    public ResponseEntity<ApiResponse<Map<String, Object>>> products(@RequestParam(required = false) String brand,
                                                                     @AuthenticationPrincipal UserPrincipal me) {
        return ResponseEntity.ok(ApiResponse.success(service.publicProducts(brand, me)));
    }

    @GetMapping("/api/v1/public/boutique/products/{id}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> product(@PathVariable UUID id,
                                                                    @AuthenticationPrincipal UserPrincipal me) {
        return ResponseEntity.ok(ApiResponse.success(service.publicProduct(id, me)));
    }

    @PostMapping("/api/v1/public/boutique/orders")
    public ResponseEntity<ApiResponse<Map<String, Object>>> order(@RequestBody BoutiqueService.OrderRequest body,
                                                                  @AuthenticationPrincipal UserPrincipal me,
                                                                  HttpServletRequest request) {
        Map<String, Object> o = service.placeOrder(body, me, RateLimitingFilter.clientIp(request));
        // The customer only needs the reference back.
        return ResponseEntity.ok(ApiResponse.success("Order received", Map.of("ref", o.get("ref"), "mode", o.get("mode"))));
    }

    /** The boutique basket: every product at once, one order (one reference) per brand and sale mode. */
    @PostMapping("/api/v1/public/boutique/checkout")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> checkout(@RequestBody BoutiqueService.CheckoutRequest body,
                                                                         @AuthenticationPrincipal UserPrincipal me,
                                                                         HttpServletRequest request) {
        return ResponseEntity.ok(ApiResponse.success("Order received",
                service.checkout(body, me, RateLimitingFilter.clientIp(request))));
    }

    // ── Brand space ─────────────────────────────────────────────────────────

    @GetMapping("/api/v1/brand/me")
    public ResponseEntity<ApiResponse<Map<String, Object>>> me(@AuthenticationPrincipal UserPrincipal me,
                                                               @RequestParam(required = false) UUID brandId) {
        return ResponseEntity.ok(ApiResponse.success(service.brandOverview(service.brandOf(me, brandId))));
    }

    @GetMapping("/api/v1/brand/orders")
    public ResponseEntity<ApiResponse<Map<String, Object>>> orders(@AuthenticationPrincipal UserPrincipal me,
                                                                   @RequestParam(required = false) UUID brandId,
                                                                   @RequestParam(required = false) String mode,
                                                                   @RequestParam(defaultValue = "OPEN") String status,
                                                                   @RequestParam(required = false) String search,
                                                                   @RequestParam(defaultValue = "0") int page,
                                                                   @RequestParam(defaultValue = "30") int size) {
        return ResponseEntity.ok(ApiResponse.success(
                service.orders(service.brandOf(me, brandId), mode, status, search, page, size)));
    }

    public record StatusRequest(String status) {}

    @PatchMapping("/api/v1/brand/orders/{orderId}/status")
    public ResponseEntity<ApiResponse<Map<String, Object>>> status(@AuthenticationPrincipal UserPrincipal me,
                                                                   @RequestParam(required = false) UUID brandId,
                                                                   @PathVariable UUID orderId,
                                                                   @RequestBody StatusRequest body) {
        return ResponseEntity.ok(ApiResponse.success(
                service.setStatus(service.brandOf(me, brandId), orderId, body == null ? null : body.status())));
    }

    @PostMapping("/api/v1/brand/orders")
    public ResponseEntity<ApiResponse<Map<String, Object>>> manual(@AuthenticationPrincipal UserPrincipal me,
                                                                   @RequestParam(required = false) UUID brandId,
                                                                   @RequestBody BoutiqueService.ManualOrderRequest body) {
        return ResponseEntity.ok(ApiResponse.success("Order added",
                service.manualOrder(service.brandOf(me, brandId), body, me.getId())));
    }

    @GetMapping("/api/v1/brand/products")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> myProducts(@AuthenticationPrincipal UserPrincipal me,
                                                                             @RequestParam(required = false) UUID brandId) {
        return ResponseEntity.ok(ApiResponse.success(service.brandProducts(service.brandOf(me, brandId))));
    }

    @PostMapping("/api/v1/brand/products")
    public ResponseEntity<ApiResponse<Map<String, Object>>> create(@AuthenticationPrincipal UserPrincipal me,
                                                                   @RequestParam(required = false) UUID brandId,
                                                                   @RequestBody BoutiqueService.ProductRequest body) {
        return ResponseEntity.ok(ApiResponse.success("Product added",
                service.saveProduct(service.brandOf(me, brandId), null, body)));
    }

    @PutMapping("/api/v1/brand/products/{id}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> update(@AuthenticationPrincipal UserPrincipal me,
                                                                   @RequestParam(required = false) UUID brandId,
                                                                   @PathVariable UUID id,
                                                                   @RequestBody BoutiqueService.ProductRequest body) {
        return ResponseEntity.ok(ApiResponse.success("Product saved",
                service.saveProduct(service.brandOf(me, brandId), id, body)));
    }

    @DeleteMapping("/api/v1/brand/products/{id}")
    public ResponseEntity<ApiResponse<Void>> delete(@AuthenticationPrincipal UserPrincipal me,
                                                    @RequestParam(required = false) UUID brandId,
                                                    @PathVariable UUID id) {
        service.deleteProduct(service.brandOf(me, brandId), id);
        return ResponseEntity.ok(ApiResponse.success("Product deleted"));
    }

    @PostMapping("/api/v1/brand/images")
    public ResponseEntity<ApiResponse<String>> image(@AuthenticationPrincipal UserPrincipal me,
                                                     @RequestParam(required = false) UUID brandId,
                                                     @RequestParam("file") MultipartFile file) {
        service.brandOf(me, brandId); // only brand logins and the admin upload pictures
        return ResponseEntity.ok(ApiResponse.success("Picture uploaded", service.uploadImage(file)));
    }

    // ── Admin ───────────────────────────────────────────────────────────────

    public record SwitchesRequest(Boolean maintenance, Boolean boutiqueOnHold, Boolean livesOpenToFree, Boolean businessLaunched) {}

    @PutMapping("/api/v1/admin/platform")
    public ResponseEntity<ApiResponse<Map<String, Object>>> switches(@RequestBody SwitchesRequest body) {
        if (body != null) {
            boolean wasLaunched = settings.isBusinessLaunched();
            settings.updatePlatformSwitches(body.maintenance(), body.boutiqueOnHold(), body.livesOpenToFree(), body.businessLaunched());
            // My Business just opened: tell everyone who pre-registered.
            if (!wasLaunched && Boolean.TRUE.equals(body.businessLaunched())) businessLaunch.announce();
        }
        return ResponseEntity.ok(ApiResponse.success("Saved", service.status()));
    }

    @GetMapping("/api/v1/admin/boutique/brands")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> adminBrands() {
        return ResponseEntity.ok(ApiResponse.success(service.adminBrands()));
    }

    @PostMapping("/api/v1/admin/boutique/brands")
    public ResponseEntity<ApiResponse<Map<String, Object>>> addBrand(@RequestBody BoutiqueService.BrandRequest body) {
        return ResponseEntity.ok(ApiResponse.success("Brand added", service.saveBrand(null, body)));
    }

    @PutMapping("/api/v1/admin/boutique/brands/{id}")
    public ResponseEntity<ApiResponse<Map<String, Object>>> saveBrand(@PathVariable UUID id,
                                                                      @RequestBody BoutiqueService.BrandRequest body) {
        return ResponseEntity.ok(ApiResponse.success("Brand saved", service.saveBrand(id, body)));
    }

    @PostMapping("/api/v1/admin/boutique/images")
    public ResponseEntity<ApiResponse<String>> logo(@RequestParam("file") MultipartFile file) {
        return ResponseEntity.ok(ApiResponse.success("Picture uploaded", service.uploadImage(file)));
    }

    @PostMapping("/api/v1/admin/boutique/brands/{id}/accounts")
    public ResponseEntity<ApiResponse<Map<String, Object>>> addAccount(@PathVariable UUID id,
                                                                       @RequestBody BoutiqueService.AccountRequest body) {
        return ResponseEntity.ok(ApiResponse.success("Brand login ready, its password was emailed", service.addAccount(id, body)));
    }

    @DeleteMapping("/api/v1/admin/boutique/brands/{id}/accounts/{userId}")
    public ResponseEntity<ApiResponse<Void>> removeAccount(@PathVariable UUID id, @PathVariable UUID userId) {
        service.removeAccount(id, userId);
        return ResponseEntity.ok(ApiResponse.success("Brand login removed"));
    }
}
