package com.academy.security;

import com.academy.service.SettingsService;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * While the admin has the platform in maintenance, only admins can use the API; everyone else
 * gets 503 "MAINTENANCE" and the site shows its "something is baking" screen.
 *
 * Still open during maintenance: signing in (so an admin can log in), the platform status the
 * site reads, and payment gateway callbacks (a payment already made must still be recorded).
 * Not a Spring bean on purpose: it runs only inside the security chain, after the JWT is read.
 */
public class MaintenanceFilter extends OncePerRequestFilter {

    private static final List<String> OPEN = List.of(
            "/api/v1/auth/",
            "/api/v1/public/platform",
            "/api/v1/payments/cmi/callback",
            "/api/v1/payments/cmi/return",
            "/api/v1/payments/paypal/return",
            "/api/v1/payments/paypal/cancel",
            "/api/v1/payments/paypal/webhook",
            "/api/v1/payments/webhook",
            "/api/v1/subscriptions/webhook",
            "/api/v1/mux/webhook",
            "/actuator/health"
    );

    private final SettingsService settings;

    public MaintenanceFilter(SettingsService settings) {
        this.settings = settings;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        if (!path.startsWith("/api/")) return true;              // files, websocket, actuator…
        return OPEN.stream().anyMatch(path::startsWith);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (!settings.isMaintenance() || isAdmin()) {
            chain.doFilter(request, response);
            return;
        }
        response.setStatus(HttpServletResponse.SC_SERVICE_UNAVAILABLE);
        response.setHeader("Retry-After", "600");
        response.setHeader("Cache-Control", "no-store");
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write("{\"success\":false,\"message\":\"MAINTENANCE\",\"maintenance\":true}");
    }

    private static boolean isAdmin() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }
}
