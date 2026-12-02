package com.academy.controller;

import com.academy.entity.BaseEntity;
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
import org.springframework.data.domain.PageRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;

/**
 * The sitemap search engines read (nginx serves it at /sitemap.xml): the public pages,
 * every published course and masterclass, and every published ebook.
 */
@RestController
@RequiredArgsConstructor
@Tag(name = "Sitemap", description = "sitemap.xml for search engines")
public class SitemapController {

    private static final List<String> PAGES = List.of(
            "/", "/course/course-grid", "/masterclass", "/ebooks", "/challenge",
            "/pages/pricing-plan", "/pages/about-us", "/pages/contact-us", "/pages/faq",
            "/pages/become-an-instructor", "/terms-conditions", "/pages/privacy-policy");

    private final CourseRepository courseRepository;
    private final EbookRepository ebookRepository;

    @Value("${app.frontend-url}")
    private String site;

    @GetMapping(value = "/api/v1/public/sitemap.xml", produces = MediaType.APPLICATION_XML_VALUE)
    @Operation(summary = "Sitemap of the public site")
    @Transactional(readOnly = true)
    public ResponseEntity<String> sitemap() {
        StringBuilder x = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n")
                .append("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n");
        for (String p : PAGES) url(x, p, null);
        for (Course c : courseRepository.findByStatus(CourseStatus.PUBLISHED, PageRequest.of(0, 1000)).getContent()) {
            if (c.getSlug() != null && !c.getSlug().isBlank()) url(x, "/course/course-details/" + enc(c.getSlug()), changed(c));
        }
        for (Ebook e : ebookRepository.findByStatusOrderByDisplayOrderAsc(EbookStatus.PUBLISHED)) {
            if (e.getSlug() != null && !e.getSlug().isBlank()) url(x, "/ebooks/" + enc(e.getSlug()), changed(e));
        }
        x.append("</urlset>\n");
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofHours(6)).cachePublic())
                .contentType(MediaType.APPLICATION_XML)
                .body(x.toString());
    }

    private void url(StringBuilder x, String path, LocalDateTime changed) {
        x.append("  <url><loc>").append(xml(site + path)).append("</loc>");
        if (changed != null) x.append("<lastmod>").append(changed.toLocalDate()).append("</lastmod>");
        x.append("</url>\n");
    }

    private static LocalDateTime changed(BaseEntity b) {
        return b.getUpdatedAt() != null ? b.getUpdatedAt() : b.getCreatedAt();
    }

    private static String enc(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20");
    }

    private static String xml(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }
}
