package com.academy.dto.response;

import com.academy.entity.CourseModule;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ModuleResponse {
    private UUID id;
    private String title;
    private String description;
    private String titleEn;
    private String titleAr;
    private String descriptionEn;
    private String descriptionAr;
    /** Title/description in the visitor's language (null = show the original). */
    private String titleTr;
    private String descriptionTr;
    private Integer orderIndex;
    private Integer lessonsCount;
    private Integer totalDurationSeconds;
    private List<LessonResponse> lessons;

    public static ModuleResponse fromEntity(CourseModule module) {
        return fromEntity(module, false);
    }

    public static ModuleResponse fromEntity(CourseModule module, boolean includeLessons) {
        ModuleResponseBuilder builder = ModuleResponse.builder()
                .id(module.getId())
                .title(module.getTitle())
                .description(module.getDescription())
                .titleEn(module.getTitleEn())
                .titleAr(module.getTitleAr())
                .descriptionEn(module.getDescriptionEn())
                .descriptionAr(module.getDescriptionAr())
                .titleTr(com.academy.service.TranslationSupport.translated(module.getTitle()))
                .descriptionTr(com.academy.service.TranslationSupport.translated(module.getDescription()))
                .orderIndex(module.getOrderIndex())
                .lessonsCount(module.getLessons() != null ? module.getLessons().size() : 0)
                .totalDurationSeconds(module.getTotalDurationSeconds());

        if (includeLessons && module.getLessons() != null) {
            builder.lessons(module.getLessons().stream()
                    .map(LessonResponse::fromEntity)   // outline only
                    .collect(Collectors.toList()));
        }

        return builder.build();
    }

    /** Module with full lesson content — for the course owner / admin only. */
    public static ModuleResponse withLessonContent(CourseModule module, com.academy.security.FileUrlSigner signer) {
        ModuleResponse response = fromEntity(module, false);
        if (module.getLessons() != null) {
            response.setLessons(module.getLessons().stream()
                    .map(l -> LessonResponse.withContent(l, signer))
                    .collect(Collectors.toList()));
        }
        return response;
    }
}
