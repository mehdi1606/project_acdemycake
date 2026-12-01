package com.academy.dto.response;

import com.academy.entity.Notification;
import com.academy.entity.enums.NotificationType;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.UUID;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class NotificationResponse {
    private UUID id;
    private String title;
    private String message;
    /** Arabic version, when the notification was written in both languages. */
    private String titleAr;
    private String messageAr;
    private NotificationType type;
    private String linkUrl;
    private String imageUrl;
    private Boolean isRead;
    private LocalDateTime createdAt;

    private static final com.fasterxml.jackson.databind.ObjectMapper JSON = new com.fasterxml.jackson.databind.ObjectMapper();

    public static NotificationResponse fromEntity(Notification notification) {
        String titleAr = null, messageAr = null;
        if (notification.getMetadata() != null && notification.getMetadata().startsWith("{")) {
            try {
                com.fasterxml.jackson.databind.JsonNode m = JSON.readTree(notification.getMetadata());
                titleAr = m.hasNonNull("titleAr") ? m.get("titleAr").asText() : null;
                messageAr = m.hasNonNull("messageAr") ? m.get("messageAr").asText() : null;
            } catch (Exception ignored) { }
        }
        return NotificationResponse.builder()
                .titleAr(titleAr)
                .messageAr(messageAr)
                .id(notification.getId())
                .title(notification.getTitle())
                .message(notification.getMessage())
                .type(notification.getType())
                .linkUrl(notification.getLinkUrl())
                .imageUrl(notification.getImageUrl())
                .isRead(notification.getIsRead())
                .createdAt(notification.getCreatedAt())
                .build();
    }
}
