package com.academy.monitoring;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerMapping;

import java.io.IOException;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Counts every API request: per minute for the last 24 hours (requests, client errors, server
 * errors, time spent), per endpoint since the server started, and the last server errors.
 * Kept in memory only, for the monitoring page and its alerts.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 5)
public class RequestStats extends OncePerRequestFilter {

    public record ServerError(long at, String method, String path, int status, long ms) {}

    private static final int MINUTES = 24 * 60;
    private static final int MAX_ENDPOINTS = 400;

    /** [slot] = {requests, 4xx, 5xx, totalMs, maxMs} */
    private final long[][] perMinute = new long[MINUTES][5];
    private final long[] minuteOf = new long[MINUTES];
    private final Map<String, long[]> endpoints = new HashMap<>(); // {count, 4xx, 5xx, totalMs, maxMs}
    private final Deque<ServerError> lastErrors = new ArrayDeque<>();
    private final long startedAt = System.currentTimeMillis();
    private long total;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith("/api/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        long t0 = System.nanoTime();
        boolean failed = false;
        try {
            chain.doFilter(req, res);
        } catch (IOException | ServletException | RuntimeException ex) {
            failed = !com.academy.exception.GlobalExceptionHandler.isClientGoneStatic(ex);
            if (!failed) req.setAttribute(com.academy.exception.GlobalExceptionHandler.CLIENT_GONE_ATTR, Boolean.TRUE);
            throw ex;
        } finally {
            long ms = (System.nanoTime() - t0) / 1_000_000;
            Object pattern = req.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE);
            String key = req.getMethod() + " " + (pattern != null ? pattern.toString() : "(unmatched)");
            int status = Boolean.TRUE.equals(req.getAttribute(com.academy.exception.GlobalExceptionHandler.CLIENT_GONE_ATTR))
                    ? 499 // client closed the connection: not our error
                    : failed ? 500 : res.getStatus();
            record(key, req.getMethod(), req.getRequestURI(), status, ms);
        }
    }

    private synchronized void record(String key, String method, String uri, int status, long ms) {
        total++;
        long minute = System.currentTimeMillis() / 60_000;
        int slot = (int) (minute % MINUTES);
        long[] b = perMinute[slot];
        if (minuteOf[slot] != minute) { minuteOf[slot] = minute; java.util.Arrays.fill(b, 0); }
        b[0]++;
        if (status >= 400 && status < 500) b[1]++;
        if (status >= 500) b[2]++;
        b[3] += ms;
        b[4] = Math.max(b[4], ms);

        long[] e = endpoints.get(key);
        if (e == null && endpoints.size() < MAX_ENDPOINTS) endpoints.put(key, e = new long[5]);
        if (e != null) {
            e[0]++;
            if (status >= 400 && status < 500) e[1]++;
            if (status >= 500) e[2]++;
            e[3] += ms;
            e[4] = Math.max(e[4], ms);
        }
        if (status >= 500) {
            if (lastErrors.size() >= 60) lastErrors.removeFirst();
            lastErrors.addLast(new ServerError(System.currentTimeMillis(), method, uri, status, ms));
        }
    }

    /** Totals over the last n minutes: requests, 4xx, 5xx, average ms, max ms. */
    public synchronized Map<String, Object> window(int minutes) {
        long now = Instant.now().toEpochMilli() / 60_000, req = 0, c4 = 0, c5 = 0, sum = 0, max = 0;
        for (int i = 0; i < Math.min(minutes, MINUTES); i++) {
            long m = now - i;
            int slot = (int) (m % MINUTES);
            if (minuteOf[slot] != m) continue;
            long[] b = perMinute[slot];
            req += b[0]; c4 += b[1]; c5 += b[2]; sum += b[3]; max = Math.max(max, b[4]);
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("requests", req);
        out.put("clientErrors", c4);
        out.put("serverErrors", c5);
        out.put("avgMs", req == 0 ? 0 : sum / req);
        out.put("maxMs", max);
        return out;
    }

    /** Per minute, oldest first: {minuteStartMillis, requests, 4xx, 5xx, avgMs}. */
    public synchronized List<long[]> series(int minutes) {
        long now = Instant.now().toEpochMilli() / 60_000;
        List<long[]> out = new ArrayList<>();
        for (int i = minutes - 1; i >= 0; i--) {
            long m = now - i;
            int slot = (int) (m % MINUTES);
            long[] b = minuteOf[slot] == m ? perMinute[slot] : new long[5];
            out.add(new long[]{m * 60_000, b[0], b[1], b[2], b[0] == 0 ? 0 : b[3] / b[0]});
        }
        return out;
    }

    /** Endpoints since start, sorted by "traffic" (count) or "slow" (average time). */
    public synchronized List<Map<String, Object>> endpoints(String sort, int limit) {
        Comparator<Map.Entry<String, long[]>> cmp = "slow".equals(sort)
                ? Comparator.comparingDouble(en -> -(double) en.getValue()[3] / Math.max(1, en.getValue()[0]))
                : Comparator.comparingLong(en -> -en.getValue()[0]);
        return endpoints.entrySet().stream()
                .filter(en -> !"slow".equals(sort) || en.getValue()[0] >= 3)
                .sorted(cmp).limit(limit)
                .map(en -> {
                    long[] v = en.getValue();
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("endpoint", en.getKey());
                    m.put("count", v[0]);
                    m.put("clientErrors", v[1]);
                    m.put("serverErrors", v[2]);
                    m.put("avgMs", v[0] == 0 ? 0 : v[3] / v[0]);
                    m.put("maxMs", v[4]);
                    return m;
                }).toList();
    }

    public synchronized List<ServerError> lastServerErrors() {
        List<ServerError> l = new ArrayList<>(lastErrors);
        java.util.Collections.reverse(l);
        return l;
    }

    public synchronized long totalSinceStart() {
        return total;
    }

    public long startedAt() {
        return startedAt;
    }
}
