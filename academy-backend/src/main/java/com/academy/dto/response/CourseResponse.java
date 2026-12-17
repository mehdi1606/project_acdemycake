package com.academy.dto.response;

import com.academy.entity.Course;
import com.academy.entity.enums.CourseLevel;
import com.academy.entity.enums.CourseStatus;
import com.academy.entity.enums.CourseType;
import com.academy.entity.enums.MasterclassFormat;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.context.i18n.LocaleContextHolder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Locale;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CourseResponse {
    private UUID id;
    private String title;
    private String slug;
    private String description;
    private String shortDescription;
    private String thumbnailUrl;
    private String previewVideoUrl;
    private InstructorSummary instructor;
    private CategoryResponse category;
    private Boolean isBeginner;
    private CourseType courseType;
    private MasterclassFormat masterclassFormat;
    /** Seat limit for a LIVE masterclass; null = unlimited. */
    private Integer maxStudents;
    // ── LIVE masterclass session + seat availability ───────────────────────────
    private LocalDate sessionDate;
    private LocalTime sessionStartTime;
    private LocalTime sessionEndTime;
    private String sessionLocation;
    /** Confirmed paid seats (LIVE masterclass with a seat limit only). */
    private Integer seatsTaken;
    /** Seats still bookable: capacity − paid − seats held by in-progress card payments. */
    private Integer seatsRemaining;
    /** Populated only for LIVE masterclasses; blank when the admin has not set a number. */
    private String reservationWhatsapp;
    private Boolean requiresPurchase;
    private BigDecimal price;
    private BigDecimal originalPrice;
    private String currency;
    private CourseLevel level;
    private Integer durationMinutes;
    private String language;
    private CourseStatus status;
    private LocalDateTime publishedAt;
    private Integer enrolledCount;
    private BigDecimal ratingAverage;
    private Integer ratingCount;
    private String whatYouWillLearn;
    private String requirements;
    private String targetAudience;
    private String tags;
    private Integer modulesCount;
    private Integer lessonsCount;
    private LocalDateTime createdAt;
    private Boolean hasCertificateTemplate;

    // ── Authenticated-user fields (set at request time, never cached) ──────────
    private Boolean isEnrolled;
    private Integer enrollmentProgress; // 0–100
    /** True when the current user already holds a certificate for this course. */
    private Boolean hasMyCertificate;

    // ── Multilingual translation fields ──────────────────────────────────────
    private String titleEn;
    private String descriptionEn;
    private String titleAr;
    private String titleFr;
    private String descriptionAr;
    private String descriptionFr;

    // ── Display text in the visitor's language (null = show the original) ──────
    private String shortDescriptionTr;
    private String whatYouWillLearnTr;
    private String requirementsTr;
    /** The text as typed, never translated: edit forms start from these. */
    private String sourceTitle;
    private String sourceDescription;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class InstructorSummary {
        private UUID id;
        private String fullName;
        private String avatarUrl;
        private String bio;
    }

    public static CourseResponse fromEntity(Course course) {
        // Instructor may be a soft-deleted user (hidden by @SQLRestriction) → null.
        var instr = course.getInstructor();
        InstructorSummary instructor = InstructorSummary.builder()
                .id(instr != null ? instr.getId() : null)
                .fullName(instr != null ? instr.getFullName() : "Deleted User")
                .avatarUrl(instr != null ? instr.getAvatarUrl() : null)
                .bio(instr != null ? instr.getBio() : null)
                .build();

        CategoryResponse category = null;
        if (course.getCategory() != null) {
            category = CategoryResponse.fromEntity(course.getCategory());
        }

        int modulesCount = course.getModules() != null ? course.getModules().size() : 0;
        int lessonsCount = course.getModules() != null ?
                course.getModules().stream()
                        .mapToInt(m -> m.getLessons() != null ? m.getLessons().size() : 0)
                        .sum() : 0;

        return CourseResponse.builder()
                .id(course.getId())
                .title(pickTitle(course))
                .slug(course.getSlug())
                .description(pickDescription(course))
                .shortDescription(course.getShortDescription())
                .thumbnailUrl(course.getThumbnailUrl())
                .previewVideoUrl(course.getPreviewVideoUrl())
                .instructor(instructor)
                .category(category)
                .isBeginner(course.getIsBeginner())
                .courseType(course.getCourseType())
                .masterclassFormat(course.getMasterclassFormat())
                .maxStudents(course.getMaxStudents())
                .sessionDate(course.getSessionDate())
                .sessionStartTime(course.getSessionStartTime())
                .sessionEndTime(course.getSessionEndTime())
                .sessionLocation(course.getSessionLocation())
                .requiresPurchase(course.getRequiresPurchase())
                .price(course.getPrice())
                .originalPrice(course.getOriginalPrice())
                .currency(course.getCurrency())
                .level(course.getLevel())
                .durationMinutes(course.getDurationMinutes())
                .language(course.getLanguage())
                .status(course.getStatus())
                .publishedAt(course.getPublishedAt())
                .enrolledCount(course.getEnrolledCount())
                .ratingAverage(course.getRatingAverage())
                .ratingCount(course.getRatingCount())
                .whatYouWillLearn(course.getWhatYouWillLearn())
                .requirements(course.getRequirements())
                .targetAudience(course.getTargetAudience())
                .tags(course.getTags())
                .modulesCount(modulesCount)
                .lessonsCount(lessonsCount)
                .createdAt(course.getCreatedAt())
                .hasCertificateTemplate(course.getCertificateTemplatePath() != null
                        && !course.getCertificateTemplatePath().isBlank())
                .titleEn(course.getTitleEn())
                .descriptionEn(course.getDescriptionEn())
                .titleAr(course.getTitleAr())
                .titleFr(course.getTitleFr())
                .descriptionAr(course.getDescriptionAr())
                .descriptionFr(course.getDescriptionFr())
                .shortDescriptionTr(com.academy.service.TranslationSupport.translated(course.getShortDescription()))
                .whatYouWillLearnTr(com.academy.service.TranslationSupport.translated(course.getWhatYouWillLearn()))
                .requirementsTr(com.academy.service.TranslationSupport.translated(course.getRequirements()))
                .sourceTitle(course.getTitle())
                .sourceDescription(course.getDescription())
                .build();
    }

    private static boolean has(String s) {
        return s != null && !s.isBlank();
    }

    /**
     * Title in the visitor's language: a translation typed in the course form wins;
     * otherwise the machine (or reviewed) translation of the English/original text.
     */
    private static String pickTitle(Course course) {
        String lang = com.academy.service.TranslationSupport.lang();
        String typed = switch (lang) {
            case "ar" -> course.getTitleAr();
            case "fr" -> course.getTitleFr();
            default -> course.getTitleEn();
        };
        if (has(typed)) return typed;
        String base = has(course.getTitleEn()) ? course.getTitleEn() : course.getTitle();
        return com.academy.service.TranslationSupport.localize(base);
    }

    private static String pickDescription(Course course) {
        String lang = com.academy.service.TranslationSupport.lang();
        String typed = switch (lang) {
            case "ar" -> course.getDescriptionAr();
            case "fr" -> course.getDescriptionFr();
            default -> course.getDescriptionEn();
        };
        if (has(typed)) return typed;
        String base = has(course.getDescriptionEn()) ? course.getDescriptionEn() : course.getDescription();
        return com.academy.service.TranslationSupport.localize(base);
    }
}
