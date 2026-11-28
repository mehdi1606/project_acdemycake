package com.academy.controller;

import com.academy.entity.Course;
import com.academy.entity.Ebook;
import com.academy.entity.enums.CourseStatus;
import com.academy.entity.enums.EbookStatus;
import com.academy.repository.CourseRepository;
import com.academy.repository.EbookRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Arrays;
import java.util.stream.Collectors;

/**
 * Link previews for course, masterclass and ebook pages.
 *
 * nginx sends link-preview robots (WhatsApp, Instagram/Facebook, Telegram, X…) that open
 * /course/course-details/{slug} or /ebooks/{slug} here, so the shared link shows that item's
 * photo, title and price instead of the site-wide card. People are sent on to the real page.
 */
@RestController
@RequiredArgsConstructor
@Tag(name = "Share previews", description = "Open Graph pages for link previews")
public class SharePreviewController {

    private static final String FALLBACK_IMAGE = "/assets/img/brand-icon/saralowe-share.jpg";

    private final CourseRepository courseRepository;
    private final EbookRepository ebookRepository;

    @Value("${app.frontend-url}")
    private String site;

    @GetMapping(value = "/api/v1/public/share/course/{slug}", produces = MediaType.TEXT_HTML_VALUE)
    @Operation(summary = "Link preview page for a course or masterclass")
    @Transactional(readOnly = true)
    public ResponseEntity<String> course(@PathVariable String slug) {
        String target = site + "/course/course-details/" + enc(slug);
        Course c = courseRepository.findBySlug(slug).filter(x -> x.getStatus() == CourseStatus.PUBLISHED).orElse(null);
        if (c == null) return page(target, "SARALÖWE Academy", defaultText(), site + FALLBACK_IMAGE);
        String text = firstNonBlank(c.getShortDescription(), c.getDescription());
        text = clip(text, 180);
        String price = price(c.getPrice(), Boolean.TRUE.equals(c.getRequiresPurchase()));
        String desc = (price.isEmpty() ? "" : price + " · ") + (text.isEmpty() ? defaultText() : text);
        return page(target, c.getTitle() + " · SARALÖWE Academy", desc, image(c.getThumbnailUrl()));
    }

    @GetMapping(value = "/api/v1/public/share/ebook/{slug}", produces = MediaType.TEXT_HTML_VALUE)
    @Operation(summary = "Link preview page for an ebook")
    @Transactional(readOnly = true)
    public ResponseEntity<String> ebook(@PathVariable String slug) {
        String target = site + "/ebooks/" + enc(slug);
        Ebook e = ebookRepository.findBySlug(slug).filter(x -> x.getStatus() == EbookStatus.PUBLISHED).orElse(null);
        if (e == null) return page(target, "SARALÖWE Academy", defaultText(), site + FALLBACK_IMAGE);
        String text = clip(firstNonBlank(e.getSubtitle(), e.getDescriptionEn(), e.getDescription()), 180);
        String price = price(e.getPrice(), true);
        String desc = (price.isEmpty() ? "" : price + " · ") + (text.isEmpty() ? "An ebook from SARALÖWE Academy." : text);
        return page(target, e.getTitle() + " · SARALÖWE Academy", desc, image(e.getCoverUrl()));
    }

    // ── helpers ───────────────────────────────────────────────────────────────

    private ResponseEntity<String> page(String target, String title, String text, String image) {
        String html = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">"
                + "<title>" + esc(title) + "</title>"
                + "<meta name=\"description\" content=\"" + esc(text) + "\">"
                + "<meta property=\"og:type\" content=\"website\">"
                + "<meta property=\"og:site_name\" content=\"SARALÖWE Academy\">"
                + "<meta property=\"og:title\" content=\"" + esc(title) + "\">"
                + "<meta property=\"og:description\" content=\"" + esc(text) + "\">"
                + "<meta property=\"og:image\" content=\"" + esc(image) + "\">"
                + "<meta property=\"og:url\" content=\"" + esc(target) + "\">"
                + "<meta name=\"twitter:card\" content=\"summary_large_image\">"
                + "<meta name=\"twitter:title\" content=\"" + esc(title) + "\">"
                + "<meta name=\"twitter:description\" content=\"" + esc(text) + "\">"
                + "<meta name=\"twitter:image\" content=\"" + esc(image) + "\">"
                + "<meta http-equiv=\"refresh\" content=\"0; url=" + esc(target) + "\">"
                + "<link rel=\"canonical\" href=\"" + esc(target) + "\">"
                + "</head><body style=\"background:#2B0F1E;color:#F3D58E;font-family:Georgia,serif;text-align:center;padding-top:20vh\">"
                + "<p><a style=\"color:#F3D58E\" href=\"" + esc(target) + "\">" + esc(title) + "</a></p>"
                + "</body></html>";
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofMinutes(10)).cachePublic())
                .contentType(MediaType.TEXT_HTML)
                .body(html);
    }

    /** Absolute image URL: stored files are served under /files/, full URLs are kept. */
    private String image(String path) {
        if (path == null || path.isBlank()) return site + FALLBACK_IMAGE;
        if (path.startsWith("http")) return path;
        if (path.startsWith("/")) return site + path;   // a file of the site itself (e.g. /assets/img/...)
        String encoded = Arrays.stream(path.split("\\?")[0].split("/")).map(SharePreviewController::enc)
                .collect(Collectors.joining("/"));
        return site + "/files/" + encoded;
    }

    private static String price(BigDecimal p, boolean paid) {
        if (!paid || p == null || p.signum() <= 0) return "";
        return p.stripTrailingZeros().toPlainString() + " MAD";
    }

    private static String defaultText() {
        return "Couture cake design and French pâtisserie, taught online by Chef Sara and our chefs.";
    }

    private static String firstNonBlank(String... v) {
        for (String s : v) if (s != null && !s.isBlank()) return s;
        return "";
    }

    /** Plain text (tags stripped), cut at a word near max. */
    private static String clip(String s, int max) {
        String t = s == null ? "" : s.replaceAll("<[^>]*>", " ").replaceAll("\\s+", " ").trim();
        if (t.length() <= max) return t;
        int cut = t.lastIndexOf(' ', max);
        return t.substring(0, cut > 60 ? cut : max) + "…";
    }

    private static String enc(String v) {
        return URLEncoder.encode(v, StandardCharsets.UTF_8).replace("+", "%20");
    }

    private static String esc(String v) {
        return v == null ? "" : v.replace("&", "&amp;").replace("\"", "&quot;").replace("<", "&lt;").replace(">", "&gt;");
    }
}
