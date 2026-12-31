package com.academy.monitoring;

import com.academy.service.EmailService;
import com.zaxxer.hikari.HikariDataSource;
import com.zaxxer.hikari.HikariPoolMXBean;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.io.File;
import java.lang.management.GarbageCollectorMXBean;
import java.lang.management.ManagementFactory;
import java.lang.management.MemoryMXBean;
import java.lang.management.RuntimeMXBean;
import java.lang.management.ThreadMXBean;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;
import java.util.stream.Stream;

/**
 * Everything the super admin's monitoring page shows: the server, the Java process, the database,
 * the services the site depends on, backups, traffic, logs, today's business numbers and alerts.
 * Every part is read on its own, so one failing check never hides the others.
 * Configuration secrets are never returned: only whether they are set.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MonitoringService {

    private final JdbcTemplate jdbc;
    private final DataSource dataSource;
    private final RequestStats requests;
    private final LogBuffer logs;
    private final EmailService emailService;

    @Value("${app.monitoring.public-url:https://www.saralowe.ma}") private String publicUrl;
    @Value("${app.monitoring.frontend-url:http://frontend}") private String frontendUrl;
    @Value("${app.monitoring.translate-url:${translation.libretranslate-url:}}") private String translateUrl;
    @Value("${app.monitoring.backups-dir:/host-backups}") private String backupsDir;
    @Value("${app.file.upload-dir:./uploads}") private String uploadDir;
    @Value("${spring.mail.host:}") private String mailHost;
    @Value("${spring.mail.port:587}") private int mailPort;
    @Value("${paypal.mode:sandbox}") private String paypalMode;
    @Value("${paypal.client-id:}") private String paypalId;
    @Value("${cmi.store-key:}") private String cmiKey;
    @Value("${mux.token-id:}") private String muxId;
    @Value("${spring.profiles.active:}") private String profile;

    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(4)).followRedirects(HttpClient.Redirect.NORMAL).build();

    // ─────────────────────────────────────────────────────────────────────────────────────────
    // Snapshot
    // ─────────────────────────────────────────────────────────────────────────────────────────

    public Map<String, Object> snapshot() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("at", Instant.now().toString());
        out.put("server", safe(this::server));
        out.put("jvm", safe(this::jvm));
        out.put("database", safe(this::database));
        out.put("services", safe(this::services));
        out.put("backups", safe(this::backups));
        out.put("traffic", safe(this::traffic));
        out.put("logs", safe(this::logSummary));
        out.put("business", safe(this::business));
        out.put("alerts", currentAlerts(out));
        out.put("alertHistory", new ArrayList<>(alertHistory));
        out.put("superAdmins", SuperAdmins.emails().size());
        return out;
    }

    private Object safe(Supplier<Object> s) {
        try {
            return s.get();
        } catch (RuntimeException e) {
            return Map.of("error", e.getClass().getSimpleName() + ": " + String.valueOf(e.getMessage()));
        }
    }

    // ── server ─────────────────────────────────────────────────────────────────────────────
    private Map<String, Object> server() {
        Map<String, Object> m = new LinkedHashMap<>();
        var os = ManagementFactory.getOperatingSystemMXBean();
        m.put("os", os.getName() + " " + os.getVersion() + " (" + os.getArch() + ")");
        m.put("cpus", os.getAvailableProcessors());
        double[] load = readLoad();
        m.put("load", load);
        if (os instanceof com.sun.management.OperatingSystemMXBean sun) {
            m.put("cpuPercent", pct(sun.getCpuLoad()));
            m.put("processCpuPercent", pct(sun.getProcessCpuLoad()));
            m.put("containerMemoryTotal", sun.getTotalMemorySize());
            m.put("containerMemoryFree", sun.getFreeMemorySize());
        }
        Map<String, Long> mem = readMeminfo();
        if (!mem.isEmpty()) {
            long total = mem.getOrDefault("MemTotal", 0L) * 1024, avail = mem.getOrDefault("MemAvailable", 0L) * 1024;
            m.put("hostMemoryTotal", total);
            m.put("hostMemoryUsed", total - avail);
            m.put("hostSwapTotal", mem.getOrDefault("SwapTotal", 0L) * 1024);
            m.put("hostSwapUsed", (mem.getOrDefault("SwapTotal", 0L) - mem.getOrDefault("SwapFree", 0L)) * 1024);
        }
        m.put("hostUptimeSeconds", readUptime());
        List<Map<String, Object>> disks = new ArrayList<>();
        disk(disks, "Server disk (uploads)", uploadDir);
        disk(disks, "Container root", "/");
        m.put("disks", disks);
        m.put("uploadsBytes", uploadsBytesCached());
        return m;
    }

    private volatile long uploadsBytes = -1, uploadsBytesAt = 0;

    /** Adding up every uploaded file is the slow part of the page: done at most every 15 minutes. */
    private long uploadsBytesCached() {
        long now = System.currentTimeMillis();
        if (uploadsBytes < 0 || now - uploadsBytesAt > 15 * 60_000L) {
            Long v = dirSize(Path.of(uploadDir), 200_000);
            uploadsBytes = v == null ? 0 : v;
            uploadsBytesAt = now;
        }
        return uploadsBytes;
    }

    private static Double pct(double v) {
        return v < 0 ? null : Math.round(v * 1000) / 10.0;
    }

    private static double[] readLoad() {
        try {
            String[] p = Files.readString(Path.of("/proc/loadavg")).trim().split("\\s+");
            return new double[]{Double.parseDouble(p[0]), Double.parseDouble(p[1]), Double.parseDouble(p[2])};
        } catch (Exception e) {
            double l = ManagementFactory.getOperatingSystemMXBean().getSystemLoadAverage();
            return new double[]{l, l, l};
        }
    }

    private static Map<String, Long> readMeminfo() {
        Map<String, Long> m = new LinkedHashMap<>();
        try {
            for (String line : Files.readAllLines(Path.of("/proc/meminfo"))) {
                String[] p = line.split(":\\s+");
                if (p.length == 2) m.put(p[0], Long.parseLong(p[1].replace(" kB", "").trim()));
            }
        } catch (Exception ignored) { /* not on Linux */ }
        return m;
    }

    private static Long readUptime() {
        try {
            return (long) Double.parseDouble(Files.readString(Path.of("/proc/uptime")).trim().split("\\s+")[0]);
        } catch (Exception e) {
            return null;
        }
    }

    private static void disk(List<Map<String, Object>> out, String label, String path) {
        File f = new File(path);
        if (!f.exists()) return;
        long total = f.getTotalSpace(), free = f.getUsableSpace();
        if (total <= 0) return;
        for (Map<String, Object> d : out) if (d.get("total").equals(total) && d.get("free").equals(free)) return; // same disk
        Map<String, Object> d = new LinkedHashMap<>();
        d.put("label", label);
        d.put("total", total);
        d.put("free", free);
        d.put("usedPercent", Math.round((total - free) * 1000.0 / total) / 10.0);
        out.add(d);
    }

    private static Long dirSize(Path root, int maxFiles) {
        if (!Files.isDirectory(root)) return null;
        long[] sum = {0};
        int[] n = {0};
        try (Stream<Path> s = Files.walk(root)) {
            s.filter(Files::isRegularFile).limit(maxFiles).forEach(p -> {
                n[0]++;
                try { sum[0] += Files.size(p); } catch (Exception ignored) { /* vanished */ }
            });
        } catch (Exception e) {
            return null;
        }
        return sum[0];
    }

    // ── java process ───────────────────────────────────────────────────────────────────────
    private Map<String, Object> jvm() {
        Map<String, Object> m = new LinkedHashMap<>();
        RuntimeMXBean rt = ManagementFactory.getRuntimeMXBean();
        MemoryMXBean mem = ManagementFactory.getMemoryMXBean();
        ThreadMXBean th = ManagementFactory.getThreadMXBean();
        m.put("java", System.getProperty("java.version") + " · " + rt.getVmName());
        m.put("profile", profile);
        m.put("startedAt", Instant.ofEpochMilli(rt.getStartTime()).toString());
        m.put("uptimeSeconds", rt.getUptime() / 1000);
        m.put("heapUsed", mem.getHeapMemoryUsage().getUsed());
        m.put("heapMax", mem.getHeapMemoryUsage().getMax());
        m.put("nonHeapUsed", mem.getNonHeapMemoryUsage().getUsed());
        m.put("threads", th.getThreadCount());
        m.put("threadsPeak", th.getPeakThreadCount());
        long gcCount = 0, gcMs = 0;
        for (GarbageCollectorMXBean gc : ManagementFactory.getGarbageCollectorMXBeans()) {
            gcCount += Math.max(0, gc.getCollectionCount());
            gcMs += Math.max(0, gc.getCollectionTime());
        }
        m.put("gcCount", gcCount);
        m.put("gcMillis", gcMs);
        return m;
    }

    // ── database ───────────────────────────────────────────────────────────────────────────
    private Map<String, Object> database() {
        Map<String, Object> m = new LinkedHashMap<>();
        long t0 = System.nanoTime();
        jdbc.queryForObject("SELECT 1", Integer.class);
        m.put("pingMs", (System.nanoTime() - t0) / 1_000_000);
        m.put("version", jdbc.queryForObject("SELECT split_part(version(), ',', 1)", String.class));
        m.put("sizeBytes", jdbc.queryForObject("SELECT pg_database_size(current_database())", Long.class));
        m.put("maxConnections", jdbc.queryForObject("SELECT current_setting('max_connections')::int", Integer.class));
        m.put("connections", jdbc.queryForList(
                "SELECT coalesce(state, 'other') AS state, count(*) AS n FROM pg_stat_activity WHERE datname = current_database() GROUP BY 1 ORDER BY 2 DESC"));
        m.put("longestQuerySeconds", jdbc.queryForObject(
                "SELECT coalesce(max(extract(epoch FROM now() - query_start)), 0)::int FROM pg_stat_activity "
                        + "WHERE datname = current_database() AND state = 'active' AND pid <> pg_backend_pid()", Integer.class));
        m.put("migration", jdbc.queryForObject(
                "SELECT version || ' · ' || description FROM flyway_schema_history WHERE success ORDER BY installed_rank DESC LIMIT 1", String.class));
        m.put("tables", jdbc.queryForList(
                "SELECT c.relname AS name, pg_total_relation_size(c.oid) AS bytes, greatest(c.reltuples, 0)::bigint AS rows "
                        + "FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace "
                        + "WHERE c.relkind = 'r' AND n.nspname = 'public' ORDER BY 2 DESC LIMIT 12"));
        if (dataSource instanceof HikariDataSource h && h.getHikariPoolMXBean() != null) {
            HikariPoolMXBean p = h.getHikariPoolMXBean();
            m.put("pool", Map.of("active", p.getActiveConnections(), "idle", p.getIdleConnections(),
                    "waiting", p.getThreadsAwaitingConnection(), "max", h.getMaximumPoolSize()));
        }
        return m;
    }

    // ── services ───────────────────────────────────────────────────────────────────────────
    private List<Map<String, Object>> services() {
        // The network checks run side by side, so the page waits for the slowest one, not their sum.
        List<java.util.concurrent.CompletableFuture<Map<String, Object>>> checks = new ArrayList<>();
        checks.add(java.util.concurrent.CompletableFuture.supplyAsync(() -> httpCheck("Public website", publicUrl + "/", true)));
        checks.add(java.util.concurrent.CompletableFuture.supplyAsync(() -> httpCheck("Public API", publicUrl + "/api/v1/public/platform", true)));
        checks.add(java.util.concurrent.CompletableFuture.supplyAsync(() -> httpCheck("Web server (inside)", frontendUrl + "/", false)));
        if (translateUrl != null && !translateUrl.isBlank()) {
            checks.add(java.util.concurrent.CompletableFuture.supplyAsync(() -> httpCheck("Translation", translateUrl + "/languages", false)));
        }
        checks.add(java.util.concurrent.CompletableFuture.supplyAsync(() -> tcpCheck("Email server (SMTP)", mailHost, mailPort)));
        List<Map<String, Object>> out = new ArrayList<>();
        for (var c : checks) out.add(c.join());
        out.add(config("PayPal", !paypalId.isBlank(), paypalId.isBlank() ? "not set" : ("live".equalsIgnoreCase(paypalMode) ? "live" : "sandbox")));
        out.add(config("CMI card payments", !cmiKey.isBlank(), cmiKey.isBlank() ? "not set" : "set"));
        out.add(config("Mux video", !muxId.isBlank(), muxId.isBlank() ? "not set" : "set"));
        return out;
    }

    /** One retry after a short pause, so a single lost packet or DNS hiccup is not reported as an outage. */
    private Map<String, Object> httpCheck(String name, String url, boolean external) {
        Map<String, Object> first = httpCheckOnce(name, url, external);
        if (Boolean.TRUE.equals(first.get("ok"))) return first;
        try { Thread.sleep(1500); } catch (InterruptedException e) { Thread.currentThread().interrupt(); return first; }
        return httpCheckOnce(name, url, external);
    }

    private Map<String, Object> httpCheckOnce(String name, String url, boolean external) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", name);
        m.put("kind", external ? "external" : "internal");
        long t0 = System.nanoTime();
        try {
            HttpResponse<Void> r = http.send(HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(6))
                    .header("User-Agent", "saralowe-monitor").GET().build(), HttpResponse.BodyHandlers.discarding());
            m.put("ms", (System.nanoTime() - t0) / 1_000_000);
            m.put("ok", r.statusCode() < 500);
            m.put("detail", "HTTP " + r.statusCode());
        } catch (Exception e) {
            m.put("ms", (System.nanoTime() - t0) / 1_000_000);
            m.put("ok", false);
            m.put("detail", e.getClass().getSimpleName());
        }
        return m;
    }

    private static Map<String, Object> tcpCheck(String name, String host, int port) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", name);
        m.put("kind", "external");
        if (host == null || host.isBlank()) {
            m.put("ok", false);
            m.put("detail", "not set");
            return m;
        }
        long t0 = System.nanoTime();
        try (Socket s = new Socket()) {
            s.connect(new InetSocketAddress(host, port), 4000);
            m.put("ok", true);
            m.put("detail", "reachable");
        } catch (Exception e) {
            m.put("ok", false);
            m.put("detail", e.getClass().getSimpleName());
        }
        m.put("ms", (System.nanoTime() - t0) / 1_000_000);
        return m;
    }

    private static Map<String, Object> config(String name, boolean ok, String detail) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", name);
        m.put("kind", "config");
        m.put("ok", ok);
        m.put("detail", detail);
        return m;
    }

    // ── backups (the server's /root/backups, mounted read-only) ─────────────────────────────
    private Map<String, Object> backups() {
        Map<String, Object> m = new LinkedHashMap<>();
        Path root = Path.of(backupsDir);
        m.put("mounted", Files.isDirectory(root));
        if (!Files.isDirectory(root)) return m;
        List<Map<String, Object>> items = new ArrayList<>();
        try (Stream<Path> s = Files.walk(root, 2)) {
            s.filter(Files::isRegularFile)
                    .filter(p -> p.getFileName().toString().matches("(?i).*\\.(dump|sql|gz|tar|tgz|zip)$"))
                    .forEach(p -> {
                        try {
                            Map<String, Object> b = new LinkedHashMap<>();
                            b.put("name", root.relativize(p).toString());
                            b.put("bytes", Files.size(p));
                            b.put("at", Files.getLastModifiedTime(p).toInstant().toString());
                            items.add(b);
                        } catch (Exception ignored) { /* vanished */ }
                    });
        } catch (Exception e) {
            m.put("error", e.getClass().getSimpleName());
        }
        items.sort(Comparator.comparing((Map<String, Object> b) -> (String) b.get("at")).reversed());
        m.put("count", items.size());
        m.put("totalBytes", items.stream().mapToLong(b -> (Long) b.get("bytes")).sum());
        m.put("latest", items.stream().limit(10).toList());
        if (!items.isEmpty()) {
            Instant latest = Instant.parse((String) items.get(0).get("at"));
            m.put("latestAgeHours", Duration.between(latest, Instant.now()).toHours());
        }
        m.put("offsite", false);
        return m;
    }

    // ── traffic and logs ───────────────────────────────────────────────────────────────────
    private Map<String, Object> traffic() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("last5m", requests.window(5));
        m.put("last1h", requests.window(60));
        m.put("last24h", requests.window(24 * 60));
        m.put("series", requests.series(60));
        m.put("series24h", hourly(requests.series(24 * 60)));
        m.put("topEndpoints", requests.endpoints("traffic", 12));
        m.put("slowEndpoints", requests.endpoints("slow", 8));
        m.put("lastServerErrors", requests.lastServerErrors().stream().limit(20).toList());
        m.put("sinceStart", requests.totalSinceStart());
        return m;
    }

    /** Minute series → 24 hourly points {hourStart, requests, 4xx, 5xx, avgMs}. */
    private static List<long[]> hourly(List<long[]> minutes) {
        List<long[]> out = new ArrayList<>();
        for (int i = 0; i < minutes.size(); i += 60) {
            long req = 0, c4 = 0, c5 = 0, weighted = 0;
            for (int j = i; j < Math.min(i + 60, minutes.size()); j++) {
                long[] b = minutes.get(j);
                req += b[1]; c4 += b[2]; c5 += b[3]; weighted += b[4] * b[1];
            }
            out.add(new long[]{minutes.get(i)[0], req, c4, c5, req == 0 ? 0 : weighted / req});
        }
        return out;
    }

    private Map<String, Object> logSummary() {
        long[] h = logs.countLast(60), d = logs.countLast(24 * 60);
        Map<String, Object> m = new LinkedHashMap<>(logs.summary());
        m.put("warn1h", h[0]);
        m.put("error1h", h[1]);
        m.put("warn24h", d[0]);
        m.put("error24h", d[1]);
        return m;
    }

    // ── today's business ───────────────────────────────────────────────────────────────────
    private Map<String, Object> business() {
        Map<String, Object> m = new LinkedHashMap<>();
        count(m, "members", "SELECT count(*) FROM users");
        count(m, "newMembersToday", "SELECT count(*) FROM users WHERE created_at >= date_trunc('day', now())");
        count(m, "newMembers7d", "SELECT count(*) FROM users WHERE created_at >= now() - interval '7 days'");
        count(m, "signedIn24h", "SELECT count(*) FROM users WHERE last_login_at >= now() - interval '24 hours'");
        count(m, "premiumActive", "SELECT count(*) FROM users WHERE subscription_status = 'ACTIVE'");
        count(m, "paymentsToday", "SELECT count(*) FROM payment_transactions WHERE status = 'COMPLETED' AND created_at >= date_trunc('day', now())");
        count(m, "revenueToday", "SELECT coalesce(sum(amount), 0) FROM payment_transactions WHERE status = 'COMPLETED' AND created_at >= date_trunc('day', now())");
        count(m, "revenue30d", "SELECT coalesce(sum(amount), 0) FROM payment_transactions WHERE status = 'COMPLETED' AND created_at >= now() - interval '30 days'");
        count(m, "failedPayments24h", "SELECT count(*) FROM payment_transactions WHERE status = 'FAILED' AND created_at >= now() - interval '24 hours'");
        count(m, "pendingPayments24h", "SELECT count(*) FROM payment_transactions WHERE status = 'PENDING' AND created_at >= now() - interval '24 hours'");
        count(m, "openTickets", "SELECT count(*) FROM support_tickets WHERE status IN ('OPEN', 'IN_PROGRESS')");
        count(m, "screenshotAttempts24h", "SELECT count(*) FROM capture_events WHERE created_at >= now() - interval '24 hours'");
        count(m, "boutiqueNewOrders", "SELECT count(*) FROM shop_orders WHERE status = 'NEW'");
        count(m, "boutiqueOrdersToday", "SELECT count(*) FROM shop_orders WHERE created_at >= date_trunc('day', now())");
        return m;
    }

    private void count(Map<String, Object> m, String key, String sql) {
        try {
            m.put(key, jdbc.queryForObject(sql, Number.class));
        } catch (RuntimeException e) {
            m.put(key, null);
        }
    }

    // ─────────────────────────────────────────────────────────────────────────────────────────
    // Alerts: worked out from a snapshot; emailed to the super admins at most every 3 hours each
    // ─────────────────────────────────────────────────────────────────────────────────────────

    public record Alert(String key, String level, String title, String detail) {}

    private final Map<String, Long> lastSent = new ConcurrentHashMap<>();
    private volatile java.util.Set<String> downBefore = java.util.Set.of();
    private final Deque<Map<String, Object>> alertHistory = new ArrayDeque<>();

    @SuppressWarnings("unchecked")
    private List<Alert> currentAlerts(Map<String, Object> s) {
        List<Alert> a = new ArrayList<>();
        Map<String, Object> server = s.get("server") instanceof Map<?, ?> x ? (Map<String, Object>) x : Map.of();
        for (Object o : (List<Object>) server.getOrDefault("disks", List.of())) {
            Map<String, Object> d = (Map<String, Object>) o;
            double used = ((Number) d.get("usedPercent")).doubleValue();
            if (used >= 90) a.add(new Alert("disk", "critical", "Disk almost full", d.get("label") + ": " + used + "% used"));
            else if (used >= 80) a.add(new Alert("disk", "warning", "Disk filling up", d.get("label") + ": " + used + "% used"));
        }
        if (server.get("hostMemoryTotal") instanceof Number t && server.get("hostMemoryUsed") instanceof Number u && t.longValue() > 0) {
            double p = u.doubleValue() * 100 / t.doubleValue();
            if (p >= 92) a.add(new Alert("memory", "warning", "Server memory almost full", Math.round(p) + "% used"));
        }
        if (server.get("load") instanceof double[] l && server.get("cpus") instanceof Number c && l[1] > c.doubleValue() * 1.5) {
            a.add(new Alert("load", "warning", "Server is overloaded", "Load " + l[1] + " for " + c + " processors (5 min)"));
        }
        Map<String, Object> db = s.get("database") instanceof Map<?, ?> x ? (Map<String, Object>) x : Map.of();
        if (db.containsKey("error")) a.add(new Alert("db", "critical", "Database not answering", String.valueOf(db.get("error"))));
        else if (db.get("pingMs") instanceof Number p && p.longValue() > 500) a.add(new Alert("db-slow", "warning", "Database is slow", p + " ms to answer"));
        if (s.get("services") instanceof List<?> sv) {
            for (Object o : sv) {
                Map<String, Object> x = (Map<String, Object>) o;
                if (!Boolean.TRUE.equals(x.get("ok")) && !"config".equals(x.get("kind"))) {
                    a.add(new Alert("svc-" + x.get("name"), "critical", x.get("name") + " is down", String.valueOf(x.get("detail"))));
                }
            }
        }
        Map<String, Object> win = requests.window(10);
        long req = ((Number) win.get("requests")).longValue(), c5 = ((Number) win.get("serverErrors")).longValue();
        if (c5 >= 10 && c5 * 10 >= req) a.add(new Alert("5xx", "critical", "Many server errors", c5 + " of " + req + " requests failed in the last 10 minutes"));
        long errLogs = logs.countLast(10)[1];
        if (errLogs >= 25) a.add(new Alert("errlogs", "warning", "Many errors in the logs", errLogs + " errors in the last 10 minutes"));
        Map<String, Object> biz = s.get("business") instanceof Map<?, ?> x ? (Map<String, Object>) x : Map.of();
        if (biz.get("failedPayments24h") instanceof Number f && f.longValue() >= 10) {
            a.add(new Alert("payments", "warning", "Many failed payments", f + " failed payments in 24 hours"));
        }
        Map<String, Object> bk = s.get("backups") instanceof Map<?, ?> x ? (Map<String, Object>) x : Map.of();
        if (Boolean.TRUE.equals(bk.get("mounted"))) {
            if (!(bk.get("latestAgeHours") instanceof Number h)) a.add(new Alert("backup", "warning", "No backup found", "Nothing in the backups folder"));
            else if (h.longValue() > 26) a.add(new Alert("backup", "warning", "Backup is old", "Latest backup is " + h + " hours old"));
        }
        return a;
    }

    @Scheduled(initialDelay = 120_000, fixedDelay = 300_000)
    public void checkAndAlert() {
        try {
            List<Alert> found = currentAlerts(snapshot());
            // A service counts as down only when two checks in a row (5 minutes apart) fail.
            java.util.Set<String> downNow = new java.util.HashSet<>();
            List<Alert> alerts = new ArrayList<>();
            for (Alert a : found) {
                if (a.key().startsWith("svc-")) {
                    downNow.add(a.key());
                    if (!downBefore.contains(a.key())) continue;
                }
                alerts.add(a);
            }
            downBefore = downNow;
            long now = System.currentTimeMillis();
            List<Alert> toSend = new ArrayList<>();
            for (Alert a : alerts) {
                Long last = lastSent.get(a.key());
                if (last == null || now - last > 3 * 3600_000L) {
                    lastSent.put(a.key(), now);
                    toSend.add(a);
                    remember(a);
                }
            }
            lastSent.keySet().removeIf(k -> alerts.stream().noneMatch(a -> a.key().equals(k))
                    && now - lastSent.get(k) > 3600_000L);
            if (toSend.isEmpty() || SuperAdmins.emails().isEmpty()) return;
            List<String[]> rows = toSend.stream().map(a -> new String[]{a.title(), a.detail()}).toList();
            for (String to : SuperAdmins.emails()) emailService.sendMonitoringAlert(to, rows);
            log.warn("Monitoring alert sent: {}", toSend.stream().map(Alert::title).toList());
        } catch (RuntimeException e) {
            log.warn("Monitoring check failed: {}", e.getMessage());
        }
    }

    private synchronized void remember(Alert a) {
        Map<String, Object> h = new LinkedHashMap<>();
        h.put("at", Instant.now().toString());
        h.put("level", a.level());
        h.put("title", a.title());
        h.put("detail", a.detail());
        if (alertHistory.size() >= 50) alertHistory.removeLast();
        alertHistory.addFirst(h);
    }

    /** Sends a test alert email to the super admins. */
    public int sendTest() {
        List<String[]> rows = new ArrayList<>();
        rows.add(new String[]{"Test alert", "Monitoring alerts reach this inbox."});
        for (String to : SuperAdmins.emails()) emailService.sendMonitoringAlert(to, rows);
        return SuperAdmins.emails().size();
    }

    public Map<String, Object> logs(String level, String q, int limit, Long before) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("entries", logs.recent(level, q, Math.max(1, Math.min(limit, 500)), before));
        m.put("series", logs.series(60));
        return m;
    }
}
