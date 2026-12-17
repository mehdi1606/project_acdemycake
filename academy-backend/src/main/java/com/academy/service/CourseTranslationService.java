package com.academy.service;

import com.academy.entity.Course;
import com.academy.entity.CourseLesson;
import com.academy.entity.CourseModule;
import com.academy.entity.User;
import com.academy.entity.enums.UserRole;
import com.academy.exception.ForbiddenException;
import com.academy.exception.ResourceNotFoundException;
import com.academy.repository.CourseRepository;
import com.academy.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.BiConsumer;
import java.util.function.Function;

/**
 * The correction screen: every text of a course with its English / French / Arabic
 * versions. The course owner or an admin can fix any of them; a fix is kept as a
 * reviewed translation that the machine never replaces. The same list can be
 * downloaded as a file, polished outside the platform and imported back.
 *
 * Keys name the text, never its content: "course.title", "module.{id}.title",
 * "lesson.{id}.text". The text itself is always read again from the course, so an
 * imported file can only change translations, never the original.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CourseTranslationService {

    private final CourseRepository courseRepository;
    private final TranslationService translations;
    private final UserService userService;

    public record Version(String text, boolean reviewed) {}

    public record Item(String key, String label, String source, String sourceLang, Map<String, Version> versions) {}

    public record CourseTranslations(UUID courseId, String courseTitle, List<Item> items) {}

    public record Change(String key, String lang, String text) {}

    // ── one entry per translatable text of a course ─────────────────────────────

    /** A course text whose translations may also be typed in the course form (own columns). */
    private record Field(String key, String label, String source,
                         Function<String, String> typed, BiConsumer<String, String> setTyped) {}

    private static boolean has(String s) {
        return s != null && !s.isBlank();
    }

    private static List<Field> fields(Course c) {
        List<Field> out = new ArrayList<>();
        out.add(new Field("course.title", "Course title",
                has(c.getTitleEn()) ? c.getTitleEn() : c.getTitle(),
                lang -> switch (lang) { case "ar" -> c.getTitleAr(); case "fr" -> c.getTitleFr(); default -> c.getTitleEn(); },
                (lang, v) -> { switch (lang) { case "ar" -> c.setTitleAr(v); case "fr" -> c.setTitleFr(v); default -> c.setTitleEn(v); } }));
        out.add(new Field("course.shortDescription", "Short description", c.getShortDescription(), null, null));
        out.add(new Field("course.description", "Description",
                has(c.getDescriptionEn()) ? c.getDescriptionEn() : c.getDescription(),
                lang -> switch (lang) { case "ar" -> c.getDescriptionAr(); case "fr" -> c.getDescriptionFr(); default -> c.getDescriptionEn(); },
                (lang, v) -> { switch (lang) { case "ar" -> c.setDescriptionAr(v); case "fr" -> c.setDescriptionFr(v); default -> c.setDescriptionEn(v); } }));
        out.add(new Field("course.whatYouWillLearn", "What you will learn", c.getWhatYouWillLearn(), null, null));
        out.add(new Field("course.requirements", "Requirements", c.getRequirements(), null, null));
        int mi = 0;
        for (CourseModule m : c.getModules()) {
            mi++;
            out.add(new Field("module." + m.getId() + ".title", "Module " + mi + " · title", m.getTitle(), null, null));
            out.add(new Field("module." + m.getId() + ".description", "Module " + mi + " · description", m.getDescription(), null, null));
            int li = 0;
            for (CourseLesson l : m.getLessons()) {
                li++;
                String p = "Lesson " + mi + "." + li;
                out.add(new Field("lesson." + l.getId() + ".title", p + " · title", l.getTitle(), null, null));
                out.add(new Field("lesson." + l.getId() + ".description", p + " · description", l.getDescription(), null, null));
                out.add(new Field("lesson." + l.getId() + ".text", p + " · text", l.getTextContent(), null, null));
            }
        }
        out.removeIf(f -> !has(f.source()));
        return out;
    }

    // ── read ────────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public CourseTranslations list(UUID courseId) {
        Course c = load(courseId);
        List<Item> items = new ArrayList<>();
        for (Field f : fields(c)) {
            String src = TranslationService.sourceLang(f.source());
            Map<String, Version> versions = new LinkedHashMap<>();
            for (String lang : TranslationService.LANGS) {
                if (lang.equals(src)) continue;
                String typed = f.typed() != null ? f.typed().apply(lang) : null;
                if (has(typed)) {
                    versions.put(lang, new Version(typed, true));
                    continue;
                }
                var row = translations.find(f.source(), lang);
                if (row.isPresent()) {
                    versions.put(lang, new Version(row.get().getTranslated(), Boolean.TRUE.equals(row.get().getReviewed())));
                } else {
                    translations.localize(f.source(), lang);   // queue it; it shows on the next load
                    versions.put(lang, new Version(null, false));
                }
            }
            items.add(new Item(f.key(), f.label(), f.source(), src, versions));
        }
        String title = has(c.getTitleEn()) ? c.getTitleEn() : c.getTitle();
        return new CourseTranslations(c.getId(), title, items);
    }

    // ── write ───────────────────────────────────────────────────────────────────

    /** Save corrections. Unknown keys and the source language are ignored. Returns how many were saved. */
    @Transactional
    public int save(UUID courseId, List<Change> changes) {
        Course c = load(courseId);
        Map<String, Field> byKey = new LinkedHashMap<>();
        for (Field f : fields(c)) byKey.put(f.key(), f);
        int saved = 0;
        boolean courseChanged = false;
        for (Change ch : changes == null ? List.<Change>of() : changes) {
            if (ch == null || ch.key() == null || ch.lang() == null) continue;
            Field f = byKey.get(ch.key());
            if (f == null) continue;
            String lang = TranslationService.normalizeLang(ch.lang());
            if (lang.equals(TranslationService.sourceLang(f.source()))) continue;
            String text = ch.text() == null ? null : ch.text().strip();
            if (text != null && text.length() > 200_000) continue;
            // A correction belongs to the exact original text: when the original changes,
            // the new text gets a fresh translation instead of an outdated one.
            translations.saveReviewed(f.source(), lang, has(text) ? text : null);
            if (f.setTyped() != null && has(f.typed().apply(lang))) {
                // Title/description translations typed in the course form would win over
                // the correction; the correction now holds that text instead.
                f.setTyped().accept(lang, null);
                courseChanged = true;
            }
            saved++;
        }
        if (courseChanged) courseRepository.save(c);
        log.info("Translations: {} saved for course {}", saved, courseId);
        return saved;
    }

    // ── access ──────────────────────────────────────────────────────────────────

    private Course load(UUID courseId) {
        Course c = courseRepository.findById(courseId)
                .orElseThrow(() -> new ResourceNotFoundException("Course", "id", courseId));
        UserPrincipal p = (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        User me = userService.findById(p.getId());
        boolean owner = c.getInstructor() != null && c.getInstructor().getId().equals(me.getId());
        if (me.getRole() != UserRole.ADMIN && !owner)
            throw new ForbiddenException("You can only translate your own courses");
        return c;
    }

    // ── existing content: translate everything once after start-up ─────────────

    @EventListener(ApplicationReadyEvent.class)
    @Transactional(readOnly = true)
    public void prewarmAll() {
        try {
            int n = 0;
            for (Course c : courseRepository.findAll()) {
                for (Field f : fields(c)) {
                    translations.prewarm(f.source());
                    n++;
                }
            }
            log.info("Translations: {} course texts checked for EN/FR/AR", n);
        } catch (Exception e) {
            log.warn("Translations: start-up prewarm failed: {}", e.getMessage());
        }
    }
}
