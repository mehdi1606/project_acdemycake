package com.academy.dto.response;

import com.academy.entity.CourseCategory;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.context.i18n.LocaleContextHolder;

import java.util.Locale;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CategoryResponse {
    private UUID id;
    private String name;
    private String slug;
    private String description;
    private String imageUrl;
    private Integer displayOrder;
    private Integer coursesCount;

    private String nameEn;
    private String nameAr;
    private String descriptionEn;
    private String descriptionAr;

    // Raw (untranslated) base fields - what the admin edit form must load and save.
    // name/description above are localized for display and must not be written back.
    private String baseName;
    private String baseDescription;

    public static CategoryResponse fromEntity(CourseCategory category) {
        return CategoryResponse.builder()
                .id(category.getId())
                .name(pickName(category))
                .slug(category.getSlug())
                .description(pickDescription(category))
                .imageUrl(category.getImageUrl())
                .displayOrder(category.getDisplayOrder())
                .coursesCount(0)
                .nameEn(category.getNameEn())
                .nameAr(category.getNameAr())
                .descriptionEn(category.getDescriptionEn())
                .descriptionAr(category.getDescriptionAr())
                .baseName(category.getName())
                .baseDescription(category.getDescription())
                .build();
    }

    public static CategoryResponse fromEntityWithCount(CourseCategory category, int coursesCount) {
        return CategoryResponse.builder()
                .id(category.getId())
                .name(pickName(category))
                .slug(category.getSlug())
                .description(pickDescription(category))
                .imageUrl(category.getImageUrl())
                .displayOrder(category.getDisplayOrder())
                .coursesCount(coursesCount)
                .nameEn(category.getNameEn())
                .nameAr(category.getNameAr())
                .descriptionEn(category.getDescriptionEn())
                .descriptionAr(category.getDescriptionAr())
                .baseName(category.getName())
                .baseDescription(category.getDescription())
                .build();
    }

    private static boolean has(String s) {
        return s != null && !s.isBlank();
    }

    private static String pickName(CourseCategory category) {
        String lang = com.academy.service.TranslationSupport.lang();
        if ("ar".equals(lang) && has(category.getNameAr())) return category.getNameAr();
        if ("en".equals(lang) && has(category.getNameEn())) return category.getNameEn();
        String base = has(category.getNameEn()) ? category.getNameEn() : category.getName();
        return "en".equals(lang) || "fr".equals(lang)
                ? com.academy.service.TranslationSupport.localize(base) : category.getName();
    }

    private static String pickDescription(CourseCategory category) {
        String lang = com.academy.service.TranslationSupport.lang();
        if ("ar".equals(lang) && has(category.getDescriptionAr())) return category.getDescriptionAr();
        if ("en".equals(lang) && has(category.getDescriptionEn())) return category.getDescriptionEn();
        String base = has(category.getDescriptionEn()) ? category.getDescriptionEn() : category.getDescription();
        return "en".equals(lang) || "fr".equals(lang)
                ? com.academy.service.TranslationSupport.localize(base) : category.getDescription();
    }
}
