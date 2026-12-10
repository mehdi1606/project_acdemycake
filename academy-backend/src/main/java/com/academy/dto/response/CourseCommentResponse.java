package com.academy.dto.response;

import com.academy.dto.response.CommentResponse.Mention;
import com.academy.entity.CourseComment;
import com.academy.entity.User;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CourseCommentResponse {
    private UUID id;
    private UUID courseId;
    private UUID lessonId;
    private String lessonTitle;
    private UUID userId;
    private String userName;
    private String userAvatar;
    private String userRole;
    /** The author is the instructor who teaches this course. */
    private Boolean isCourseInstructor;
    private UUID parentCommentId;
    private String content;
    private List<Mention> mentions;
    private Boolean isPinned;
    private Boolean isEdited;
    private LocalDateTime createdAt;
    private List<CourseCommentResponse> replies;

    public static CourseCommentResponse fromEntity(CourseComment c, boolean includeReplies) {
        User u = c.getUser();
        User teacher = c.getCourse().getInstructor();
        CourseCommentResponseBuilder b = CourseCommentResponse.builder()
                .id(c.getId())
                .courseId(c.getCourse().getId())
                .lessonId(c.getLesson() != null ? c.getLesson().getId() : null)
                .lessonTitle(c.getLesson() != null ? c.getLesson().getTitle() : null)
                .userId(u != null ? u.getId() : null)
                .userName(u != null ? u.getFullName() : "Deleted User")
                .userAvatar(u != null ? u.getAvatarUrl() : null)
                .userRole(u != null && u.getRole() != null ? u.getRole().name() : null)
                .isCourseInstructor(u != null && teacher != null && teacher.getId().equals(u.getId()))
                .parentCommentId(c.getParentComment() != null ? c.getParentComment().getId() : null)
                .content(c.getContent())
                .mentions(CommentResponse.parseMentions(c.getMentionsJson()))
                .isPinned(Boolean.TRUE.equals(c.getIsPinned()))
                .isEdited(Boolean.TRUE.equals(c.getIsEdited()))
                .createdAt(c.getCreatedAt());
        if (includeReplies) {
            b.replies(c.getReplies() == null ? List.of() : c.getReplies().stream()
                    .filter(r -> !Boolean.TRUE.equals(r.getIsDeleted()))
                    .map(r -> fromEntity(r, false))
                    .toList());
        }
        return b.build();
    }
}
