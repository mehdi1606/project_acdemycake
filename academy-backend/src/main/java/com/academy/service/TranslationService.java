package com.academy.service;

import com.academy.config.CacheConfig;
import com.academy.entity.ContentTranslation;
import com.academy.repository.ContentTranslationRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;

/**
 * Translates dynamic DB content between English, French and Arabic using the
 * self-hosted LibreTranslate instance, with a two-level cache (in-memory + DB) so
 * each unique text is translated only once. Being self-hosted, there is no quota.
 *
 * Reads are NON-BLOCKING: a cache hit returns instantly; a miss returns the original
 * text immediately and schedules the translation in the background, so the next view
 * is translated. Call {@link #prewarm} at create/edit time to translate proactively.
 *
 * A translation a person checked or corrected is stored as "reviewed" and the
 * machine never replaces it.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TranslationService {

    public static final java.util.List<String> LANGS = java.util.List.of("en", "fr", "ar");

    private static final Pattern HTML_TAG = Pattern.compile("<[a-zA-Z/][^>]*>");

    private final ContentTranslationRepository repository;
    private final CacheManager cacheManager;

    /** Base URL of the self-hosted LibreTranslate service (trailing slash optional). */
    @Value("${app.translation.libretranslate-url:http://localhost:5000}")
    private String libreUrl;

    /** Optional LibreTranslate API key — only if your instance enforces one. */
    @Value("${app.translation.api-key:}")
    private String apiKey;

    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(6)).build();
    private final ObjectMapper json = new ObjectMapper();
    // Bounded: the cache evicts old entries, a full queue refuses new work (the text
    // simply gets translated on a later read), and a text already queued is not
    // queued again on every read.
    private final Map<String, String> memCache = com.github.benmanes.caffeine.cache.Caffeine.newBuilder()
            .maximumSize(50_000).<String, String>build().asMap();
    private final java.util.Set<String> inFlight = ConcurrentHashMap.newKeySet();
    private final ExecutorService pool = new java.util.concurrent.ThreadPoolExecutor(
            2, 2, 0L, java.util.concurrent.TimeUnit.MILLISECONDS,
            new java.util.concurrent.ArrayBlockingQueue<>(4_000),
            new java.util.concurrent.ThreadPoolExecutor.AbortPolicy());
    /** Last time cached course pages were dropped because new translations arrived. */
    private final AtomicLong lastEvict = new AtomicLong();

    // ── Public API ──────────────────────────────────────────────────────────────

    /** The current request's language, as one of en / fr / ar. */
    public static String currentLang() {
        Locale locale = LocaleContextHolder.getLocale();
        return normalizeLang(locale != null ? locale.getLanguage() : "en");
    }

    public static String normalizeLang(String lang) {
        String l = lang == null ? "en" : lang.toLowerCase(Locale.ROOT);
        if (l.startsWith("ar")) return "ar";
        if (l.startsWith("fr")) return "fr";
        return "en";
    }

    /** The language a text is written in: Arabic script → ar, anything else → en. */
    public static String sourceLang(String text) {
        return text != null && containsArabic(text) ? "ar" : "en";
    }

    /** Localise text to the current request's language (from the Accept-Language header). */
    public String localizeCurrent(String text) {
        return localize(text, currentLang());
    }

    /** Localise text to {@code targetLang} (en/fr/ar). Non-blocking; see class doc. */
    public String localize(String text, String targetLang) {
        if (text == null || text.isBlank() || targetLang == null) return text;

        String target = normalizeLang(targetLang);
        String source = sourceLang(text);
        if (source.equals(target)) return sameLanguage(text, target);   // already in the wanted language

        String hash   = sha256(text);
        String memKey = hash + ':' + target;

        String cached = memCache.get(memKey);
        if (cached != null) return cached;

        try {
            var row = repository.findByTextHashAndTargetLang(hash, target);
            if (row.isPresent()) {
                memCache.put(memKey, row.get().getTranslated());
                return row.get().getTranslated();
            }
        } catch (Exception e) {
            log.debug("translation cache lookup failed: {}", e.getMessage());
        }

        // Miss → translate in the background; return the original for now.
        if (inFlight.add(memKey)) {
            try {
                pool.execute(() -> {
                    try {
                        translateAndStore(text, hash, source, target);
                    } finally {
                        inFlight.remove(memKey);
                    }
                });
            } catch (RejectedExecutionException e) {
                inFlight.remove(memKey);
            }
        }
        return text;
    }

    private static final String NO_OVERRIDE = "\u0000";
    private static final java.util.regex.Pattern LATIN_WORD = java.util.regex.Pattern.compile("[A-Za-z]{3,}");

    /**
     * A text already in the visitor's language is shown as written, unless a person
     * stored a checked version for that language: used for Arabic texts written
     * bilingually (Arabic + English), where Arabic visitors get the Arabic part only.
     */
    private String sameLanguage(String text, String target) {
        if (!"ar".equals(target) || !LATIN_WORD.matcher(text).find()) return text;
        String key = sha256(text) + ':' + target;
        String cached = memCache.get(key);
        if (cached != null) return NO_OVERRIDE.equals(cached) ? text : cached;
        String out = text;
        try {
            var row = repository.findByTextHashAndTargetLang(sha256(text), target);
            if (row.isPresent() && Boolean.TRUE.equals(row.get().getReviewed())
                    && row.get().getTranslated() != null && !row.get().getTranslated().isBlank()) {
                out = row.get().getTranslated();
            }
        } catch (Exception e) {
            log.debug("translation override lookup failed: {}", e.getMessage());
            return text;
        }
        memCache.put(key, out.equals(text) ? NO_OVERRIDE : out);
        return out;
    }

    /** Like {@link #localize} but null when no translation is available (yet) or none is needed. */
    public String translatedOrNull(String text, String targetLang) {
        String t = localize(text, targetLang);
        return (t == null || t.isBlank() || t.equals(text)) ? null : t;
    }

    /** Proactively translate into every other language at create/edit time so reads are instant. */
    public void prewarm(String text) {
        if (text == null || text.isBlank()) return;
        for (String lang : LANGS) localize(text, lang);
    }

    /** The stored translation, without scheduling one. */
    public Optional<ContentTranslation> find(String text, String targetLang) {
        if (text == null || text.isBlank()) return Optional.empty();
        return repository.findByTextHashAndTargetLang(sha256(text), normalizeLang(targetLang));
    }

    /**
     * Store a translation a person checked or wrote. A blank value removes the
     * stored translation, so the machine translates the text again.
     */
    public void saveReviewed(String text, String targetLang, String translated) {
        if (text == null || text.isBlank()) return;
        String target = normalizeLang(targetLang);
        String hash = sha256(text);
        var existing = repository.findByTextHashAndTargetLang(hash, target);
        if (translated == null || translated.isBlank()) {
            existing.ifPresent(repository::delete);
            memCache.remove(hash + ':' + target);
            evictPages(true);
            localize(text, target);
            return;
        }
        ContentTranslation row = existing.orElseGet(() -> ContentTranslation.builder()
                .textHash(hash).targetLang(target).sourceLang(sourceLang(text)).build());
        row.setTranslated(translated.trim());
        row.setReviewed(true);
        row.setSourceText(text);
        repository.save(row);
        memCache.put(hash + ':' + target, row.getTranslated());
        evictPages(true);
    }

    // ── Internals ───────────────────────────────────────────────────────────────

    private void translateAndStore(String text, String hash, String source, String target) {
        try {
            if (repository.findByTextHashAndTargetLang(hash, target).isPresent()) return;
            String translated = translateViaApi(text, source, target);
            if (translated == null || translated.isBlank() || translated.equals(text)) return;
            memCache.put(hash + ':' + target, translated);
            try {
                repository.save(ContentTranslation.builder()
                        .textHash(hash).targetLang(target).sourceLang(source)
                        .sourceText(text).translated(translated).reviewed(false).build());
            } catch (Exception duplicate) {
                // Concurrent insert for the same key — fine, it's already cached.
            }
            evictPages(false);
        } catch (Exception e) {
            log.warn("LibreTranslate translation failed ({}→{}): {}", source, target, e.getMessage());
        }
    }

    /**
     * Cached course pages hold the text as it was when cached; drop them so new
     * translations show. Machine translations arrive in bursts, so at most every 20s.
     */
    private void evictPages(boolean now) {
        long t = System.currentTimeMillis();
        long last = lastEvict.get();
        if (!now && t - last < 20_000) return;
        if (!lastEvict.compareAndSet(last, t) && !now) return;
        for (String name : new String[] { CacheConfig.COURSES, CacheConfig.COURSE_DETAIL, CacheConfig.CATEGORIES }) {
            Cache c = cacheManager.getCache(name);
            if (c != null) c.clear();
        }
    }

    /** Multi-line text (lists) is translated line by line so the lines stay apart. */
    private String translateViaApi(String text, String source, String target) throws Exception {
        boolean html = HTML_TAG.matcher(text).find();
        if (!html && text.contains("\n")) {
            String[] lines = text.split("\n", -1);
            StringBuilder out = new StringBuilder();
            for (int i = 0; i < lines.length; i++) {
                if (i > 0) out.append('\n');
                String line = lines[i];
                out.append(line.isBlank() ? line : callApi(line, source, target, false));
            }
            return out.toString();
        }
        return callApi(text, source, target, html);
    }

    private String callApi(String text, String source, String target, boolean html) throws Exception {
        Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("q", normalizeCase(text, source));
        body.put("source", source);
        body.put("target", target);
        body.put("format", html ? "html" : "text");
        if (apiKey != null && !apiKey.isBlank()) body.put("api_key", apiKey);

        String endpoint = libreUrl.replaceAll("/+$", "") + "/translate";
        HttpRequest req = HttpRequest.newBuilder(URI.create(endpoint))
                .timeout(Duration.ofSeconds(html ? 90 : 30))
                .header("Content-Type", "application/json")
                .header("Accept", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body), StandardCharsets.UTF_8))
                .build();
        HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() != 200)
            throw new RuntimeException("LibreTranslate HTTP " + resp.statusCode() + ": " + resp.body());
        JsonNode node = json.readTree(resp.body()).path("translatedText");
        if (node.isMissingNode() || node.asText().isBlank())
            throw new RuntimeException("LibreTranslate empty response: " + resp.body());
        return node.asText();
    }

    /**
     * LibreTranslate's argos models leave ALL-CAPS short phrases untranslated
     * (treating them as proper nouns/acronyms) — e.g. "CAKE DESIGN" stays as-is.
     * Title-case all-caps English input so it translates correctly.
     */
    private static String normalizeCase(String text, String source) {
        if (!"en".equals(source) || text == null) return text;
        String letters = text.replaceAll("[^A-Za-z]", "");
        if (letters.isEmpty() || !letters.equals(letters.toUpperCase(Locale.ROOT))) return text;
        StringBuilder sb = new StringBuilder(text.length());
        boolean startOfWord = true;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (Character.isLetter(c)) {
                sb.append(startOfWord ? Character.toUpperCase(c) : Character.toLowerCase(c));
                startOfWord = false;
            } else {
                sb.append(c);
                startOfWord = true;
            }
        }
        return sb.toString();
    }

    private static boolean containsArabic(String text) {
        return text.codePoints().anyMatch(c -> c >= 0x0600 && c <= 0x06FF);
    }

    public static String sha256(String text) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] d = md.digest(text.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : d) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception e) {
            return Integer.toHexString(text.hashCode());
        }
    }
}
