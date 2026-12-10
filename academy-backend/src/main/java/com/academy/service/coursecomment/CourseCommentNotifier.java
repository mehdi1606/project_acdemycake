package com.academy.service.coursecomment;

import com.academy.dto.response.CommentResponse.Mention;
import com.academy.entity.Course;
import com.academy.entity.CourseComment;
import com.academy.entity.User;
import com.academy.entity.enums.NotificationType;
import com.academy.repository.UserRepository;
import com.academy.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Who hears about what in a course's discussion, in English and Arabic (bell + push):
 * <ul>
 *   <li>the course's instructor: every new question (top-level comment);</li>
 *   <li>the author of a comment: every reply in their thread;</li>
 *   <li>tagged members (who have the course);</li>
 *   <li>an author whose comment a moderator removed.</li>
 * </ul>
 * Nobody is notified about their own action, and each person gets at most one notification per comment.
 */
@Component
@RequiredArgsConstructor
public class CourseCommentNotifier {

    private final NotificationService notifications;
    private final UserRepository users;

    public void newComment(User actor, Course course, CourseComment parent, CourseComment comment, List<Mention> mentions) {
        String said = actor.getFullName() + ": " + excerpt(comment.getContent());
        String title = excerpt(course.getTitle());
        String titleAr = arTitle(course);
        Set<UUID> done = new LinkedHashSet<>();
        done.add(actor.getId());

        if (parent != null && done.add(parent.getUser().getId())) {
            notifications.notify(parent.getUser(),
                    "New reply in « " + title + " »", said,
                    "ردّ جديد في « " + titleAr + " »", said,
                    NotificationType.COURSE, link(course, comment), null, true);
        }
        mentioned(actor, course, comment, mentions, done);
        User teacher = course.getInstructor();
        if (parent == null && teacher != null && done.add(teacher.getId())) {
            notifications.notify(teacher,
                    "New question on « " + title + " »", said,
                    "سؤال جديد على « " + titleAr + " »", said,
                    NotificationType.COURSE, link(course, comment), null, true);
        }
    }

    public void mentionedOnEdit(User actor, CourseComment comment, List<Mention> added) {
        Set<UUID> done = new LinkedHashSet<>();
        done.add(actor.getId());
        mentioned(actor, comment.getCourse(), comment, added, done);
    }

    public void removedByModerator(User moderator, CourseComment comment) {
        if (comment.getUser() == null || comment.getUser().getId().equals(moderator.getId())) return;
        String title = excerpt(comment.getCourse().getTitle());
        String titleAr = arTitle(comment.getCourse());
        notifications.notify(comment.getUser(),
                "Your comment was removed",
                "Your comment \"" + excerpt(comment.getContent()) + "\" on « " + title + " » was removed by the instructor or a moderator.",
                "تم حذف تعليقكم",
                "تم حذف تعليقكم «" + excerpt(comment.getContent()) + "» على « " + titleAr + " » من طرف الشيف أو أحد المشرفين.",
                NotificationType.COURSE, "/course/course-details/" + comment.getCourse().getSlug() + "?tab=comments", null, true);
    }

    private void mentioned(User actor, Course course, CourseComment comment, List<Mention> mentions, Set<UUID> done) {
        if (mentions == null || mentions.isEmpty()) return;
        List<UUID> ids = mentions.stream().map(Mention::getId).filter(done::add).toList();
        if (ids.isEmpty()) return;
        String said = actor.getFullName() + ": " + excerpt(comment.getContent());
        String title = excerpt(course.getTitle());
        String titleAr = arTitle(course);
        for (User u : users.findAllById(ids)) {
            notifications.notify(u,
                    actor.getFullName() + " tagged you in « " + title + " »", said,
                    "تمت الإشارة إليكم في « " + titleAr + " »", said,
                    NotificationType.COURSE, link(course, comment), null, true);
        }
    }

    private static String link(Course course, CourseComment comment) {
        return "/course/course-details/" + course.getSlug() + "?tab=comments&comment=" + comment.getId();
    }

    private static String arTitle(Course course) {
        String ar = course.getTitleAr();
        return excerpt(ar != null && !ar.isBlank() ? ar : course.getTitle());
    }

    static String excerpt(String text) {
        if (text == null) return "";
        String one = text.replaceAll("\\s+", " ").trim();
        return one.length() <= 90 ? one : one.substring(0, 89) + "…";
    }
}
