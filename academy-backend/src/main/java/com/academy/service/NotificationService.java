package com.academy.service;

import com.academy.dto.response.NotificationResponse;
import com.academy.dto.response.PageResponse;
import com.academy.entity.User;
import com.academy.entity.enums.NotificationType;

import java.util.UUID;

public interface NotificationService {

    PageResponse<NotificationResponse> getNotifications(int page, int size, NotificationType type);

    long getUnreadCount();

    void markAsRead(UUID notificationId);

    void markAllAsRead();

    void deleteNotification(UUID notificationId);

    void createNotification(User user, String title, String message, NotificationType type, String linkUrl);

    /**
     * A notification in English and Arabic. It appears in the member's bell and is sent to
     * their phone/computer when {@code push} is true (each device in its own language).
     * When {@code dedupeKey} is set, the same notification is not repeated within 24 hours
     * (a like, unlike and like again notifies once).
     */
    void notify(User user, String title, String message, String titleAr, String messageAr,
                NotificationType type, String linkUrl, String dedupeKey, boolean push);

    void sendCourseNotification(UUID courseId, String title, String message);

    void sendSubscriptionNotification(User user, String title, String message);

    void sendMessageNotification(User user, String senderName, String preview, UUID senderId);


    void cleanupOldNotifications();
}
