package com.academy.dto.response;

import com.academy.entity.CommunityComment;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CommentResponse {
    private UUID id;
    private UUID postId;
    private UUID userId;
    private String userName;
    private String userAvatar;
    private String userRole;
    private UUID parentCommentId;
    private String content;
    private Integer likesCount;
    private Boolean isEdited;
    private Boolean isLikedByCurrentUser;
    private List<CommentResponse> replies;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private String achievementText;
    private String achievementIcon;
    private String achievementFileUrl;
    /** People tagged in the comment. */
    private List<Mention> mentions;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Mention {
        private UUID id;
        private String name;
    }

    private static final com.fasterxml.jackson.databind.ObjectMapper JSON = new com.fasterxml.jackson.databind.ObjectMapper();

    public static List<Mention> parseMentions(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return List.of(JSON.readValue(json, Mention[].class));
        } catch (Exception e) {
            return List.of();
        }
    }

    public static CommentResponse fromEntity(CommunityComment comment) {
        return fromEntity(comment, false, false);
    }

    public static CommentResponse fromEntity(CommunityComment comment, boolean isLikedByCurrentUser, boolean includeReplies) {
        return fromEntity(comment, isLikedByCurrentUser, includeReplies, java.util.Set.of());
    }

    /** {@code likedReplyIds}: replies the current member has liked, so their hearts show filled. */
    public static CommentResponse fromEntity(CommunityComment comment, boolean isLikedByCurrentUser, boolean includeReplies,
                                             java.util.Set<UUID> likedReplyIds) {
        CommentResponseBuilder builder = CommentResponse.builder()
                .id(comment.getId())
                .postId(comment.getPost().getId())
                .userId(comment.getUser() != null ? comment.getUser().getId() : null)
                .userName(comment.getUser() != null ? comment.getUser().getFullName() : "Deleted User")
                .userAvatar(comment.getUser() != null ? comment.getUser().getAvatarUrl() : null)
                .userRole(comment.getUser() != null && comment.getUser().getRole() != null ? comment.getUser().getRole().name() : null)
                .parentCommentId(comment.getParentComment() != null ? comment.getParentComment().getId() : null)
                .content(comment.getContent())
                .likesCount(comment.getLikesCount())
                .isEdited(comment.getIsEdited())
                .isLikedByCurrentUser(isLikedByCurrentUser)
                .createdAt(comment.getCreatedAt())
                .updatedAt(comment.getUpdatedAt())
                .achievementText(comment.getAchievementText())
                .achievementIcon(comment.getAchievementIcon())
                .achievementFileUrl(comment.getAchievementFileUrl())
                .mentions(parseMentions(comment.getMentionsJson()));

        if (includeReplies && comment.getReplies() != null && !comment.getReplies().isEmpty()) {
            builder.replies(comment.getReplies().stream()
                    .filter(r -> !r.getIsDeleted())
                    .map(r -> CommentResponse.fromEntity(r, likedReplyIds.contains(r.getId()), false))
                    .collect(Collectors.toList()));
        }

        return builder.build();
    }
}
