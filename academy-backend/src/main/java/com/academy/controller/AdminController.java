package com.academy.controller;

import com.academy.dto.request.AdminCreateUserRequest;
import com.academy.dto.request.UpdatePricingRequest;
import com.academy.dto.response.*;
import com.academy.entity.enums.PaymentStatus;
import com.academy.entity.enums.UserRole;
import com.academy.service.*;
import jakarta.validation.Valid;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.bind.annotation.RequestParam;

import java.util.Map;
import java.util.UUID;

@Slf4j
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin", description = "Admin management endpoints")
public class AdminController {

    private final AdminService adminService;
    private final UserService userService;
    private final CourseService courseService;
    private final SubscriptionService subscriptionService;
    private final PaymentService paymentService;
    private final SettingsService settingsService;

    @GetMapping("/dashboard")
    @Operation(summary = "Get admin dashboard")
    public ResponseEntity<ApiResponse<DashboardResponse.AdminDashboard>> getDashboard() {
        DashboardResponse.AdminDashboard response = adminService.getDashboard();
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping("/translations/prewarm-all")
    @Operation(summary = "Translate all existing courses & categories in the background (LibreTranslate)")
    public ResponseEntity<ApiResponse<Object>> prewarmTranslations() {
        Object result = adminService.prewarmAllTranslations();
        return ResponseEntity.ok(ApiResponse.success("Translation prewarm started", result));
    }

    // User Management
    @PostMapping("/users")
    @Operation(summary = "Create a new user account and send credentials via email")
    public ResponseEntity<ApiResponse<UserResponse>> createUser(
            @Valid @RequestBody AdminCreateUserRequest request) {
        UserResponse response = userService.adminCreateUser(request);
        return ResponseEntity.ok(ApiResponse.success("User created and credentials sent by email", response));
    }

    @GetMapping("/users")
    @Operation(summary = "Get all users with pagination, optional search and role filter")
    public ResponseEntity<ApiResponse<PageResponse<UserResponse>>> getUsers(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) UserRole role) {

        PageResponse<UserResponse> response = userService.getAllUsers(page, size, search, role);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/users/stats")
    @Operation(summary = "User counts per role over the whole dataset (soft-deleted users excluded)")
    public ResponseEntity<ApiResponse<Map<String, Long>>> getUserStats() {
        return ResponseEntity.ok(ApiResponse.success(userService.getUserStats()));
    }

    @GetMapping("/instructors")
    @Operation(summary = "Get all instructors with pagination, optional search and sort (newest | oldest | name)")
    public ResponseEntity<ApiResponse<PageResponse<UserResponse>>> getInstructors(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "newest") String sort) {

        PageResponse<UserResponse> response = userService.getInstructors(page, size, search, sort);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/users/{id}")
    @Operation(summary = "Get user by ID")
    public ResponseEntity<ApiResponse<UserResponse>> getUserById(@PathVariable UUID id) {
        UserResponse response = userService.getUserById(id);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping("/users/{id}/ban")
    @Operation(summary = "Ban a user")
    public ResponseEntity<ApiResponse<Void>> banUser(
            @PathVariable UUID id,
            @RequestParam String reason) {

        userService.banUser(id, reason);
        return ResponseEntity.ok(ApiResponse.success("User banned"));
    }

    @PostMapping("/users/{id}/unban")
    @Operation(summary = "Unban a user")
    public ResponseEntity<ApiResponse<Void>> unbanUser(@PathVariable UUID id) {
        userService.unbanUser(id);
        return ResponseEntity.ok(ApiResponse.success("User unbanned"));
    }

    @PostMapping("/users/{id}/reset-password")
    @Operation(summary = "Give a user a new password (shown once) and sign them out everywhere")
    public ResponseEntity<ApiResponse<Map<String, String>>> resetUserPassword(@PathVariable UUID id) {
        String password = userService.adminResetPassword(id);
        return ResponseEntity.ok(ApiResponse.success("Password reset", Map.of("password", password)));
    }

    @PostMapping("/users/{id}/elite")
    @Operation(summary = "Approve (approved=true) or withdraw (false) a student's Elite badge")
    public ResponseEntity<ApiResponse<UserResponse>> setEliteApproval(
            @PathVariable UUID id,
            @RequestParam boolean approved) {
        UserResponse response = userService.setEliteApproval(id, approved);
        return ResponseEntity.ok(ApiResponse.success(approved ? "Elite approved" : "Elite approval withdrawn", response));
    }

    @DeleteMapping("/users/{id}")
    @Operation(summary = "Delete a user")
    public ResponseEntity<ApiResponse<Void>> deleteUser(@PathVariable UUID id) {
        userService.deleteUser(id);
        return ResponseEntity.ok(ApiResponse.success("User deleted"));
    }

    @PostMapping("/users/{id}/activate-subscription")
    @Operation(summary = "Manually activate a yearly subscription for a user (no payment required)")
    public ResponseEntity<ApiResponse<SubscriptionResponse>> activateSubscription(@PathVariable UUID id) {
        SubscriptionResponse response = subscriptionService.adminActivateSubscription(id);
        return ResponseEntity.ok(ApiResponse.success("Subscription activated", response));
    }

    // Course Management
    @GetMapping("/courses")
    @Operation(summary = "Get all courses (including drafts, pending, published)")
    public ResponseEntity<ApiResponse<PageResponse<CourseResponse>>> getCourses(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String status) {

        PageResponse<CourseResponse> response = courseService.getAllCoursesForAdmin(page, size, status);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/courses/stats")
    @Operation(summary = "Course counts per status over the whole dataset")
    public ResponseEntity<ApiResponse<Map<String, Long>>> getCourseStats() {
        return ResponseEntity.ok(ApiResponse.success(adminService.getCourseStats()));
    }

    @GetMapping("/courses/pending")
    @Operation(summary = "Get courses pending review")
    public ResponseEntity<ApiResponse<PageResponse<CourseResponse>>> getPendingCourses(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {

        PageResponse<CourseResponse> response = courseService.getPendingCourses(page, size);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping("/courses/{id}/approve")
    @Operation(summary = "Approve and publish a course")
    public ResponseEntity<ApiResponse<Void>> approveCourse(@PathVariable UUID id) {
        courseService.approveCourse(id);
        return ResponseEntity.ok(ApiResponse.success("Course approved and published"));
    }

    @PostMapping("/courses/{id}/reject")
    @Operation(summary = "Reject a course")
    public ResponseEntity<ApiResponse<Void>> rejectCourse(
            @PathVariable UUID id,
            @RequestParam String reason) {
        courseService.rejectCourse(id, reason);
        return ResponseEntity.ok(ApiResponse.success("Course rejected"));
    }

    @DeleteMapping("/courses/{id}")
    @Operation(summary = "Force-delete a course and all records that reference it (admin)")
    public ResponseEntity<ApiResponse<Void>> deleteCourse(@PathVariable UUID id) {
        courseService.forceDeleteCourse(id);
        return ResponseEntity.ok(ApiResponse.success("Course deleted"));
    }

    // Subscriptions
    @GetMapping("/subscriptions")
    @Operation(summary = "Get all subscriptions (admin)")
    public ResponseEntity<ApiResponse<PageResponse<SubscriptionResponse>>> getAllSubscriptions(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String status) {

        PageResponse<SubscriptionResponse> response = subscriptionService.getAllSubscriptions(page, size, status);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    // Transactions
    @GetMapping("/transactions")
    @Operation(summary = "Get all transactions, optionally filtered by status and type")
    public ResponseEntity<ApiResponse<PageResponse<TransactionResponse>>> getTransactions(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) PaymentStatus status,
            @RequestParam(required = false) String type) {

        PageResponse<TransactionResponse> response = adminService.getTransactions(page, size, status, type);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/transactions/stats")
    @Operation(summary = "Aggregate revenue stats from CMI payments (whole dataset, not one page)")
    public ResponseEntity<ApiResponse<TransactionStatsResponse>> getTransactionStats() {
        TransactionStatsResponse response = adminService.getTransactionStats();
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    // ── Subscription pricing (admin-editable, dynamic) ─────────────────────────

    @GetMapping("/settings/pricing")
    @Operation(summary = "Get current subscription pricing")
    public ResponseEntity<ApiResponse<PricingSettingsResponse>> getPricing() {
        PricingSettingsResponse response = PricingSettingsResponse.builder()
                .monthlyPrice(settingsService.getMonthlyPrice())
                .yearlyPrice(settingsService.getYearlyPrice())
                .currency(settingsService.getCurrency())
                .masterclassWhatsapp(settingsService.getMasterclassWhatsappNumber())
                .build();
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PutMapping("/settings/pricing")
    @Operation(summary = "Update subscription pricing — takes effect immediately for new payments")
    public ResponseEntity<ApiResponse<PricingSettingsResponse>> updatePricing(
            @Valid @RequestBody UpdatePricingRequest request) {
        settingsService.updateSubscriptionPricing(request.getMonthlyPrice(), request.getYearlyPrice());
        if (request.getMasterclassWhatsapp() != null) {
            settingsService.updateMasterclassWhatsappNumber(request.getMasterclassWhatsapp());
        }
        PricingSettingsResponse response = PricingSettingsResponse.builder()
                .monthlyPrice(settingsService.getMonthlyPrice())
                .yearlyPrice(settingsService.getYearlyPrice())
                .currency(settingsService.getCurrency())
                .masterclassWhatsapp(settingsService.getMasterclassWhatsappNumber())
                .build();
        return ResponseEntity.ok(ApiResponse.success("Subscription pricing updated", response));
    }

    /**
     * Manually reprocess a PENDING payment transaction (ADMIN only).
     *
     * Use this to fix transactions that were authorised by CMI but whose
     * subscription / course-access was never activated due to a processing error.
     *
     * Example:  POST /api/v1/admin/payments/SUB-YEA-C8FC6BC0/reprocess
     */
    @PostMapping("/payments/{orderId}/reprocess")
    @Operation(summary = "Manually reprocess a pending CMI/PayZone payment as SUCCESS (admin only)")
    public ResponseEntity<ApiResponse<Void>> reprocessPayment(
            @PathVariable String orderId) {

        log.info("Admin manually reprocessing payment — orderId={}", orderId);
        paymentService.adminForceReprocessPayment(orderId);
        return ResponseEntity.ok(ApiResponse.success("Payment reprocessed — subscription/access should now be active"));
    }

    // Analytics
    @GetMapping("/analytics")
    @Operation(summary = "Get platform analytics")
    public ResponseEntity<ApiResponse<Object>> getAnalytics(
            @RequestParam(defaultValue = "month") String period) {

        Object response = adminService.getAnalytics(period);
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    // Reports
    @GetMapping("/reports")
    @Operation(summary = "Get reports")
    public ResponseEntity<ApiResponse<Object>> getReports(
            @RequestParam(defaultValue = "revenue") String type) {

        Object response = adminService.getReports(type);
        return ResponseEntity.ok(ApiResponse.success(response));
    }
}
