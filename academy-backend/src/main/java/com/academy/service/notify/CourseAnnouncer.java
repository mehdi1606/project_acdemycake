package com.academy.service.notify;

import com.academy.entity.User;
import com.academy.entity.enums.NotificationType;
import com.academy.repository.UserRepository;
import com.academy.service.NotificationService;
import com.academy.service.push.PushSender;
import com.academy.service.push.WebPushService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/** A course goes online: every member sees it in their bell, and every phone/computer with notifications on gets it. */
@Slf4j
@Component
@RequiredArgsConstructor
public class CourseAnnouncer {

    private final UserRepository users;
    private final NotificationService notifications;
    private final PushSender push;

    @Async
    @Transactional
    public void newCourse(String title, String slug, UUID instructorId) {
        String link = "/course/course-details/" + slug;
        String t = "New course: " + title;
        String m = "A new course is now available at the Academy.";
        String tAr = "دورة جديدة: " + title;
        String mAr = "دورة جديدة متاحة الآن في الأكاديمية.";
        int n = 0;
        for (User u : users.findByIsDeletedFalse()) {
            if (u.getId().equals(instructorId)) continue;
            if (u.getRole() == com.academy.entity.enums.UserRole.BRAND) continue; // boutique logins: not academy members
            try {
                // the phone notification goes out once to every device below, not member by member
                notifications.notify(u, t, m, tAr, mAr, NotificationType.COURSE, link, null, false);
                n++;
            } catch (Exception e) {
                log.warn("Could not notify {} of the new course: {}", u.getId(), e.getMessage());
            }
        }
        push.toEveryone(new WebPushService.Message(t, m, tAr, mAr, link, "course-" + slug));
        log.info("New course '{}' announced to {} member(s)", title, n);
    }
}
