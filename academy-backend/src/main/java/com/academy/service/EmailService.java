package com.academy.service;

import com.academy.entity.User;
import com.academy.service.email.PendingPaymentInfo;

public interface EmailService {

    /** A guest's vote in the cake challenge: one click on the link makes it count. */
    void sendChallengeVoteConfirmation(String to, String firstName, String cakeTitle, String confirmUrl);

    void sendWelcomeEmail(User user);

    void sendVerificationEmail(User user, String token);

    void sendPasswordResetEmail(User user, String token);

    void sendSubscriptionConfirmation(User user);

    void sendSubscriptionExpiryReminder(User user, int daysLeft);

    void sendSubscriptionExpired(User user);

    void sendCoursePurchaseConfirmation(User user, String courseTitle);

    void sendCoursePurchaseConfirmation(User user, com.academy.entity.Course course);

    /** Same email; {@code withInvoice} adds where to download the invoice (card payments only). */
    void sendCoursePurchaseConfirmation(User user, com.academy.entity.Course course, boolean withInvoice);

    void sendCourseEnrollmentConfirmation(User user, String courseTitle);

    void sendNewLessonNotification(User user, String courseTitle, String lessonTitle);

    void sendCertificateEarned(User user, String courseTitle, String downloadUrl);

    void sendPostReplyNotification(User user, String postTitle, String replierName);

    void sendNewMessageNotification(User user, String senderName);

    void sendGenericEmail(String to, String subject, String templateName, Object context);

    void sendAccountCreatedEmail(User user, String temporaryPassword);

    /** Confirms an ebook purchase; the book is read inside the platform. */
    void sendEbookPurchaseConfirmation(User user, String ebookTitle, String ebookSlug);

    /**
     * Reminder for a payment started but never finished.
     * @param reminderNumber 1, 2 or 3 — the 3rd warns that it will be cancelled.
     */
    void sendPaymentReminder(User user, PendingPaymentInfo info, int reminderNumber);

    /** Tells the customer their unfinished payment was cancelled automatically. */
    void sendPaymentCancelled(User user, PendingPaymentInfo info);

    /** Tells an instructor whether the admin published or sent back their course (with the reason). */
    void sendCourseReviewResult(User instructor, String courseTitle, String courseSlug, boolean approved, String reason);

    /** A yellow card for capturing protected content: card {@code number} of {@code banAt}. */
    /** New boutique order or reservation, sent to the brand. */
    void sendShopOrderAlert(String to, String recipientName, String brandName, String ref, boolean reservation,
                            String product, int quantity, String total, String customer, String phone,
                            String city, String address, String note);

    void sendCaptureWarning(User user, int number, int banAt, String reason);

    /** Platform monitoring alert for a super admin: one {title, detail} row per problem. */
    void sendMonitoringAlert(String to, java.util.List<String[]> rows);
}
