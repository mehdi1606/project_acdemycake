package com.academy.config;

import com.academy.security.CustomAccessDeniedHandler;
import com.academy.security.CustomUserDetailsService;
import com.academy.security.JwtAuthenticationEntryPoint;
import com.academy.security.JwtAuthenticationFilter;
import com.academy.security.MaintenanceFilter;
import com.academy.security.RateLimitingFilter;
import com.academy.service.SettingsService;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity(prePostEnabled = true)
@RequiredArgsConstructor
public class SecurityConfig {

    private final CustomUserDetailsService userDetailsService;
    private final JwtAuthenticationEntryPoint jwtAuthenticationEntryPoint;
    private final CustomAccessDeniedHandler customAccessDeniedHandler;
    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final RateLimitingFilter rateLimitingFilter;
    private final Environment environment;
    private final SettingsService settingsService;

    @Value("${app.cors.allowed-origins}")
    private List<String> allowedOrigins;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public DaoAuthenticationProvider authenticationProvider() {
        DaoAuthenticationProvider authProvider = new DaoAuthenticationProvider();
        authProvider.setUserDetailsService(userDetailsService);
        authProvider.setPasswordEncoder(passwordEncoder());
        return authProvider;
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration authConfig) throws Exception {
        return authConfig.getAuthenticationManager();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        // ── Standard config for all app endpoints ─────────────────────────────
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(allowedOrigins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "X-Requested-With", "Range"));
        config.setExposedHeaders(List.of("Content-Range", "Accept-Ranges", "Content-Length", "Content-Disposition"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        // ── Permissive config for CMI gateway endpoints ────────────────────────
        // CMI's servers POST to /cmi/callback and /cmi/return with
        // Origin: https://test-chaabipayment.cmi.co.ma (or production CMI domain).
        // These are NOT browser-to-backend calls — no credentials needed.
        // Must be registered BEFORE "/**" so they take priority.
        CorsConfiguration cmiConfig = new CorsConfiguration();
        cmiConfig.setAllowedOriginPatterns(List.of("*"));
        cmiConfig.setAllowedMethods(List.of("GET", "POST", "OPTIONS"));
        cmiConfig.setAllowedHeaders(List.of("*"));
        cmiConfig.setAllowCredentials(false);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/v1/payments/cmi/callback",  cmiConfig);
        source.registerCorsConfiguration("/api/v1/payments/cmi/return",    cmiConfig);
        source.registerCorsConfiguration("/api/v1/payments/cmi/return/**", cmiConfig);
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .exceptionHandling(exception -> exception
                        .authenticationEntryPoint(jwtAuthenticationEntryPoint)
                        .accessDeniedHandler(customAccessDeniedHandler))
                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        // Public auth endpoints — register-admin excluded
                        .requestMatchers("/api/v1/auth/register").permitAll()
                        .requestMatchers("/api/v1/auth/login").permitAll()
                        .requestMatchers("/api/v1/auth/refresh-token").permitAll()
                        .requestMatchers("/api/v1/auth/logout").permitAll()
                        .requestMatchers("/api/v1/auth/logout-all").authenticated()
                        .requestMatchers("/api/v1/auth/verify-email").permitAll()
                        .requestMatchers("/api/v1/auth/resend-verification").permitAll()
                        .requestMatchers("/api/v1/auth/forgot-password").permitAll()
                        .requestMatchers("/api/v1/auth/reset-password").permitAll()
                        .requestMatchers("/api/v1/auth/me").authenticated()
                        // register-admin: ADMIN only
                        .requestMatchers("/api/v1/auth/register-admin").hasRole("ADMIN")
                        .requestMatchers("/api/v1/public/**").permitAll()
                        .requestMatchers("/api/v1/payments/webhook").permitAll()
                        .requestMatchers("/api/v1/subscriptions/webhook").permitAll()
                        .requestMatchers("/api/v1/mux/webhook").permitAll()
                        // CMI browser return after payment — GET/POST from CMI, no JWT.
                        // okUrl → /return/success, failUrl → /return/failed (distinct URLs).
                        .requestMatchers(HttpMethod.POST, "/api/v1/payments/cmi/return", "/api/v1/payments/cmi/return/**").permitAll()
                        .requestMatchers(HttpMethod.GET,  "/api/v1/payments/cmi/return", "/api/v1/payments/cmi/return/**").permitAll()
                        // CMI Chaabi server-to-server callback — no JWT (CMI posts without auth header)
                        .requestMatchers(HttpMethod.POST, "/api/v1/payments/cmi/callback").permitAll()
                        // PayPal: browser return/cancel, webhook (re-reads the order from PayPal) and public config.
                        .requestMatchers(HttpMethod.GET, "/api/v1/payments/paypal/return", "/api/v1/payments/paypal/cancel",
                                "/api/v1/payments/paypal/config").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/payments/paypal/webhook").permitAll()
                        // Public transaction status polling — used by payment callback page even if JWT expired
                        .requestMatchers(HttpMethod.GET, "/api/v1/payments/cmi/status/*").permitAll()
                        // Personal lists need a login (they used to fail with a 500 for guests)
                        .requestMatchers(HttpMethod.GET, "/api/v1/courses/my-courses", "/api/v1/courses/wishlist").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/v1/courses/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/categories/**").permitAll()
                        // Ebook shop is browsable by anyone. ORDER MATTERS: the
                        // authenticated paths must precede the public /ebooks/* slug rule,
                        // otherwise /my-library and /{id}/content would fall through to permitAll.
                        .requestMatchers(HttpMethod.GET, "/api/v1/ebooks/my-library").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/v1/ebooks/*/content").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/v1/ebooks/*/download").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/v1/ebooks").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/ebooks/*").permitAll()
                        // Subscription plans (price) must be visible to guests on the pricing page
                        .requestMatchers(HttpMethod.GET, "/api/v1/subscriptions/plans").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/certificates/verify/**").permitAll()
                        .requestMatchers("/files/**").permitAll()
                        // Video streaming — token-gated, not JWT-gated
                        .requestMatchers(HttpMethod.GET, "/api/v1/videos/*/stream").permitAll()
                        // WebSocket
                        .requestMatchers("/ws/**").permitAll()
                        // Actuator: ADMIN only
                        .requestMatchers("/actuator/**").hasRole("ADMIN")
                        // Swagger: public in dev, ADMIN-only in prod
                        .requestMatchers("/swagger-ui/**", "/v3/api-docs/**", "/swagger-ui.html")
                            .access((authentication, context) -> {
                                if (environment.acceptsProfiles(Profiles.of("prod"))) {
                                    return new org.springframework.security.authorization.AuthorizationDecision(
                                        authentication.get().getAuthorities().stream()
                                            .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"))
                                    );
                                }
                                return new org.springframework.security.authorization.AuthorizationDecision(true);
                            })
                        // Admin endpoints
                        .requestMatchers("/api/v1/superadmin/**").hasRole("SUPERADMIN")
                        // Setup and technical pages: super admins only. Normal admins keep the daily work.
                        .requestMatchers("/api/v1/admin/settings/**", "/api/v1/admin/analytics/**", "/api/v1/admin/reports/**",
                                "/api/v1/admin/coupons/**", "/api/v1/admin/captures/**", "/api/v1/admin/instagram/**",
                                "/api/v1/admin/updates/**", "/api/v1/admin/platform/**", "/api/v1/admin/challenges/**",
                                "/api/v1/admin/campaigns/**", "/api/v1/admin/translations/**").hasRole("SUPERADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/v1/categories/**").hasRole("SUPERADMIN")
                        .requestMatchers(HttpMethod.PUT, "/api/v1/categories/**").hasRole("SUPERADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/v1/categories/**").hasRole("SUPERADMIN")
                        .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                        // Boutique brand space: brand logins, and the admin naming a brand
                        .requestMatchers("/api/v1/brand/**").hasAnyRole("BRAND", "ADMIN")
                        // Instructor endpoints
                        .requestMatchers("/api/v1/instructor/**").hasAnyRole("INSTRUCTOR", "ADMIN")
                        // All other requests need authentication
                        .anyRequest().authenticated()
                )
                .headers(headers -> headers
                        .frameOptions(frameOptions -> frameOptions.disable())
                )
                .authenticationProvider(authenticationProvider())
                .addFilterBefore(rateLimitingFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                // Maintenance switch: needs the signed-in user, so it runs after the JWT filter.
                .addFilterAfter(new MaintenanceFilter(settingsService), JwtAuthenticationFilter.class);

        return http.build();
    }
}
