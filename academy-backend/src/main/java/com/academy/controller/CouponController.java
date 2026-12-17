package com.academy.controller;

import com.academy.dto.response.ApiResponse;
import com.academy.dto.response.ValidateCouponResponse;
import com.academy.entity.User;
import com.academy.security.UserPrincipal;
import com.academy.service.CouponService;
import com.academy.service.SettingsService;
import com.academy.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/coupons")
@RequiredArgsConstructor
@Tag(name = "Coupons", description = "Coupon validation for students")
public class CouponController {

    private final CouponService couponService;
    private final UserService userService;
    private final SettingsService settingsService;
    private final com.academy.repository.CourseRepository courseRepository;
    private final com.academy.service.EbookService ebookService;

    @GetMapping("/validate")
    @Operation(summary = "Check a coupon for a purchase: target SUBSCRIPTION (planId), COURSE or EBOOK (itemId). The server decides the price.")
    public ResponseEntity<ApiResponse<ValidateCouponResponse>> validateCoupon(
            @RequestParam String code,
            @RequestParam(defaultValue = "SUBSCRIPTION") String target,
            @RequestParam(required = false) String planId,
            @RequestParam(required = false) java.util.UUID itemId) {

        User user = null;
        try {
            UserPrincipal principal = (UserPrincipal) SecurityContextHolder.getContext()
                    .getAuthentication().getPrincipal();
            user = userService.findById(principal.getId());
        } catch (Exception ignored) {
            // Not authenticated — still validate but skip user-specific checks
        }

        String kind = target == null ? "SUBSCRIPTION" : target.trim().toUpperCase();
        java.math.BigDecimal price;
        switch (kind) {
            case "COURSE" -> {
                if (itemId == null) return invalid(code, "Missing course");
                var course = courseRepository.findById(itemId).orElse(null);
                if (course == null || course.getPrice() == null) return invalid(code, "Course not found");
                price = course.getPrice();
            }
            case "EBOOK" -> {
                if (itemId == null) return invalid(code, "Missing ebook");
                price = ebookService.findById(itemId).getPrice();
            }
            default -> {
                kind = "SUBSCRIPTION";
                if ("monthly".equalsIgnoreCase(planId)) {
                    price = settingsService.getMonthlyPrice();
                } else {
                    // The live (admin-editable) yearly price, so the preview matches the charge.
                    price = settingsService.getYearlyPrice();
                    // While an offer runs, coupons don't stack on it: the code is counted on the
                    // normal price and the lower of the two is what the buyer pays.
                    var offer = settingsService.getActiveYearlyPromo();
                    if (offer.isPresent()) {
                        var res = couponService.validateCoupon(code, user, price, kind);
                        if (res.isValid() && res.getFinalPrice() != null && res.getFinalPrice().compareTo(offer.get().price()) >= 0) {
                            res.setFinalPrice(offer.get().price());
                            res.setDiscountAmount(price.subtract(offer.get().price()));
                            res.setMessage("The offer price is already applied: " + offer.get().price().stripTrailingZeros().toPlainString() + " MAD");
                        }
                        return ResponseEntity.ok(ApiResponse.success(res));
                    }
                }
            }
        }
        return ResponseEntity.ok(ApiResponse.success(couponService.validateCoupon(code, user, price, kind)));
    }

    private static ResponseEntity<ApiResponse<ValidateCouponResponse>> invalid(String code, String message) {
        return ResponseEntity.ok(ApiResponse.success(ValidateCouponResponse.builder().valid(false).code(code).message(message).build()));
    }
}
