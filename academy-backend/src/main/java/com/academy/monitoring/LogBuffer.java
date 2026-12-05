package com.academy.monitoring;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.LoggerContext;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.IThrowableProxy;
import ch.qos.logback.classic.spi.StackTraceElementProxy;
import ch.qos.logback.core.AppenderBase;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Keeps the most recent server log lines in memory (whatever the log levels let through: in
 * production warnings and errors from everything, plus the app's own info lines), so the super
 * admin can read them on the monitoring page without opening the server. Also counts warnings and
 * errors per minute for the last 24 hours. Nothing is written anywhere: a restart starts afresh.
 */
@Component
public class LogBuffer {

    public record Entry(long seq, long at, String level, String logger, String thread, String message, String error) {}

    private static final int MAX = 4000;
    private static final int MINUTES = 24 * 60;

    private final Deque<Entry> entries = new ArrayDeque<>(MAX);
    /** [minute index][0 = warn, 1 = error] */
    private final long[][] perMinute = new long[MINUTES][2];
    private final long[] minuteOf = new long[MINUTES];
    private long seq;
    private Appender appender;

    @PostConstruct
    void attach() {
        if (!(LoggerFactory.getILoggerFactory() instanceof LoggerContext ctx)) return;
        appender = new Appender();
        appender.setContext(ctx);
        appender.setName("MONITORING_BUFFER");
        appender.start();
        ctx.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME).addAppender(appender);
    }

    @PreDestroy
    void detach() {
        if (appender == null) return;
        if (LoggerFactory.getILoggerFactory() instanceof LoggerContext ctx) {
            Logger root = ctx.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
            root.detachAppender(appender);
        }
        appender.stop();
    }

    private synchronized void add(ILoggingEvent e) {
        String error = null;
        IThrowableProxy tp = e.getThrowableProxy();
        if (tp != null) {
            StringBuilder sb = new StringBuilder(tp.getClassName()).append(": ").append(String.valueOf(tp.getMessage()));
            StackTraceElementProxy[] st = tp.getStackTraceElementProxyArray();
            for (int i = 0; st != null && i < Math.min(st.length, 12); i++) sb.append("\n  at ").append(st[i].getSTEAsString());
            for (IThrowableProxy c = tp.getCause(); c != null; c = c.getCause()) {
                sb.append("\nCaused by: ").append(c.getClassName()).append(": ").append(String.valueOf(c.getMessage()));
            }
            error = cut(sb.toString(), 4000);
        }
        if (entries.size() >= MAX) entries.removeFirst();
        entries.addLast(new Entry(++seq, e.getTimeStamp(), e.getLevel().toString(), shortName(e.getLoggerName()),
                e.getThreadName(), cut(e.getFormattedMessage(), 2000), error));
        int lv = e.getLevel().isGreaterOrEqual(Level.ERROR) ? 1 : e.getLevel().isGreaterOrEqual(Level.WARN) ? 0 : -1;
        if (lv >= 0) {
            long minute = e.getTimeStamp() / 60_000;
            int slot = (int) (minute % MINUTES);
            if (minuteOf[slot] != minute) { minuteOf[slot] = minute; perMinute[slot][0] = 0; perMinute[slot][1] = 0; }
            perMinute[slot][lv]++;
        }
    }

    /** Newest first. level = ALL / ERROR / WARN / INFO (at least that level); q = text to find. */
    public synchronized List<Entry> recent(String level, String q, int limit, Long beforeSeq) {
        Level min = switch (level == null ? "ALL" : level.toUpperCase(Locale.ROOT)) {
            case "ERROR" -> Level.ERROR;
            case "WARN" -> Level.WARN;
            case "INFO" -> Level.INFO;
            default -> Level.ALL;
        };
        String needle = q == null || q.isBlank() ? null : q.toLowerCase(Locale.ROOT);
        List<Entry> out = new ArrayList<>();
        var it = entries.descendingIterator();
        while (it.hasNext() && out.size() < limit) {
            Entry e = it.next();
            if (beforeSeq != null && e.seq() >= beforeSeq) continue;
            if (!Level.toLevel(e.level()).isGreaterOrEqual(min)) continue;
            if (needle != null && !(e.message() + " " + e.logger() + " " + (e.error() == null ? "" : e.error()))
                    .toLowerCase(Locale.ROOT).contains(needle)) continue;
            out.add(e);
        }
        return out;
    }

    /** Warnings and errors in the last n minutes. */
    public synchronized long[] countLast(int minutes) {
        long now = Instant.now().toEpochMilli() / 60_000, warn = 0, err = 0;
        for (int i = 0; i < Math.min(minutes, MINUTES); i++) {
            long m = now - i;
            int slot = (int) (m % MINUTES);
            if (minuteOf[slot] == m) { warn += perMinute[slot][0]; err += perMinute[slot][1]; }
        }
        return new long[]{warn, err};
    }

    /** Per minute for the last n minutes, oldest first: {minuteStartMillis, warn, error}. */
    public synchronized List<long[]> series(int minutes) {
        long now = Instant.now().toEpochMilli() / 60_000;
        List<long[]> out = new ArrayList<>();
        for (int i = minutes - 1; i >= 0; i--) {
            long m = now - i;
            int slot = (int) (m % MINUTES);
            boolean hit = minuteOf[slot] == m;
            out.add(new long[]{m * 60_000, hit ? perMinute[slot][0] : 0, hit ? perMinute[slot][1] : 0});
        }
        return out;
    }

    public synchronized Map<String, Object> summary() {
        return Map.of("kept", entries.size(), "max", MAX);
    }

    private static String shortName(String logger) {
        if (logger == null) return "";
        int i = logger.lastIndexOf('.');
        return i < 0 ? logger : logger.substring(i + 1);
    }

    private static String cut(String s, int max) {
        return s == null ? "" : s.length() <= max ? s : s.substring(0, max) + "…";
    }

    private final class Appender extends AppenderBase<ILoggingEvent> {
        @Override
        protected void append(ILoggingEvent e) {
            try { add(e); } catch (RuntimeException ignored) { /* never break logging */ }
        }
    }
}
