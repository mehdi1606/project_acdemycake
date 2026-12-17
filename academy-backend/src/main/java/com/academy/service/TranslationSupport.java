package com.academy.service;

import org.springframework.stereotype.Component;

/**
 * Bridges the Spring-managed {@link TranslationService} to the static response
 * mappers (CourseResponse.fromEntity, etc.) so they can localise text fields to
 * the current request language without changing every call site.
 */
@Component
public class TranslationSupport {

    private static TranslationService service;

    public TranslationSupport(TranslationService translationService) {
        TranslationSupport.service = translationService;
    }

    /** Localise to the current request's language; safe no-op if the context isn't ready. */
    public static String localize(String text) {
        return service != null ? service.localizeCurrent(text) : text;
    }

    /**
     * The text in the current request's language, or null when it is already in that
     * language or no translation exists yet (the original is then shown).
     */
    public static String translated(String text) {
        if (service == null || text == null || text.isBlank()) return null;
        String t = service.localizeCurrent(text);
        return (t == null || t.isBlank() || t.equals(text)) ? null : t;
    }

    /**
     * For fields stored as a base text plus a typed Arabic copy (lives): the text to show
     * in the base slot (non-Arabic visitors) and in the Arabic slot.
     */
    public static String base(String base) {
        return "ar".equals(lang()) ? base : localize(base);
    }

    public static String arabic(String base, String typedAr) {
        if (!"ar".equals(lang())) return typedAr;
        if (typedAr != null && !typedAr.isBlank()) return typedAr;
        return base == null ? null : localize(base);
    }

    /** Current request language: en / fr / ar. */
    public static String lang() {
        return TranslationService.currentLang();
    }
}
