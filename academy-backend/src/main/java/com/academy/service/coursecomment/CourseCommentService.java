package com.academy.service.coursecomment;

import com.academy.dto.request.CourseCommentRequest;
import com.academy.dto.response.CommentResponse.Mention;
import com.academy.dto.response.CourseCommentResponse;
import com.academy.dto.response.CourseCommentsResponse;
import com.academy.dto.response.PageResponse;
import com.academy.entity.Course;
import com.academy.entity.CourseComment;
import com.academy.entity.CourseLesson;
import com.academy.entity.User;
import com.academy.entity.enums.UserRole;
import com.academy.exception.BadRequestException;
import com.academy.exception.ForbiddenException;
import com.academy.exception.ResourceNotFoundException;
import com.academy.repository.CourseCommentRepository;
import com.academy.repository.CourseLessonRepository;
import com.academy.repository.UserRepository;
import com.academy.service.CourseService;
import com.academy.service.EnrollmentService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * The discussion of one course: comments and questions, readable and writable only by people
 * who have the course (the same rule as watching its lessons: {@link EnrollmentService#hasAccess}),
 * which already includes the course's instructor and the admins.
 *
 * <ul>
 *   <li>Threads are one level deep: answering a reply answers its thread.</li>
 *   <li>Authors edit and delete their own comments.</li>
 *   <li>The course's instructor and admins pin top-level comments and remove any comment.</li>
 * </ul>
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CourseCommentService {

    private static final int MAX_PAGE_SIZE = 50;

    private final CourseCommentRepository comments;
    private final CourseLessonRepository lessons;
    private final CourseService courseService;
    private final EnrollmentService enrollmentService;
    private final UserRepository users;
    private final CourseCommentNotifier notifier;
    private final ObjectMapper objectMapper;

    public CourseCommentsResponse list(User me, UUID courseId, UUID lessonId, int page, int size) {
        Course course = courseService.findById(courseId);
        boolean access = enrollmentService.hasAccess(me, course);
        long total = comments.countVisible(course.getId());
        if (!access) {
            return CourseCommentsResponse.builder().totalCount(total).build();
        }
        PageRequest pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), MAX_PAGE_SIZE));
        Page<CourseComment> threads = lessonId != null
                ? comments.findLessonThreads(course, lessonId, pageable)
                : comments.findThreads(course, pageable);
        return CourseCommentsResponse.builder()
                .canRead(true)
                .canPost(true)
                .canModerate(canModerate(me, course))
                .totalCount(total)
                .threads(PageResponse.from(threads, c -> CourseCommentResponse.fromEntity(c, true)))
                .build();
    }

    @Transactional
    public CourseCommentResponse create(User me, UUID courseId, CourseCommentRequest req) {
        Course course = courseService.findById(courseId);
        requireAccess(me, course);
        String content = clean(req.getContent());

        CourseComment parent = null;
        if (req.getParentCommentId() != null) {
            parent = find(req.getParentCommentId());
            if (!parent.getCourse().getId().equals(course.getId())) {
                throw new BadRequestException("The comment you answer belongs to another course");
            }
            // one level deep: answering a reply answers its thread
            while (parent.getParentComment() != null) parent = parent.getParentComment();
            if (Boolean.TRUE.equals(parent.getIsDeleted())) {
                throw new ResourceNotFoundException("Comment", "id", parent.getId());
            }
        }

        CourseLesson lesson = null;
        if (parent != null) {
            lesson = parent.getLesson(); // a reply is about the same lesson as its thread
        } else if (req.getLessonId() != null) {
            lesson = lessons.findById(req.getLessonId())
                    .filter(l -> l.getModule() != null && l.getModule().getCourse() != null
                            && l.getModule().getCourse().getId().equals(course.getId()))
                    .orElseThrow(() -> new BadRequestException("This lesson is not part of the course"));
        }

        List<Mention> mentions = resolveMentions(content, req.getMentionIds(), me, course);
        CourseComment comment = CourseComment.builder()
                .course(course)
                .lesson(lesson)
                .user(me)
                .parentComment(parent)
                .content(content)
                .mentionsJson(mentionsJson(mentions))
                .build();
        comment = comments.save(comment);
        if (parent != null) parent.getReplies().add(comment);
        log.info("Course comment {} on course {} by {}", comment.getId(), course.getId(), me.getEmail());

        notifier.newComment(me, course, parent, comment, mentions);
        return CourseCommentResponse.fromEntity(comment, parent == null);
    }

    @Transactional
    public CourseCommentResponse update(User me, UUID commentId, CourseCommentRequest req) {
        CourseComment comment = find(commentId);
        if (!comment.getUser().getId().equals(me.getId())) {
            throw new ForbiddenException("You can only edit your own comments");
        }
        requireAccess(me, comment.getCourse());
        String content = clean(req.getContent());

        Set<UUID> before = new HashSet<>();
        com.academy.dto.response.CommentResponse.parseMentions(comment.getMentionsJson()).forEach(m -> before.add(m.getId()));
        List<Mention> mentions = resolveMentions(content, req.getMentionIds(), me, comment.getCourse());

        comment.setContent(content);
        comment.setMentionsJson(mentionsJson(mentions));
        comment.setIsEdited(true);
        comment = comments.save(comment);

        notifier.mentionedOnEdit(me, comment, mentions.stream().filter(m -> !before.contains(m.getId())).toList());
        return CourseCommentResponse.fromEntity(comment, comment.getParentComment() == null);
    }

    @Transactional
    public void delete(User me, UUID commentId) {
        CourseComment comment = find(commentId);
        boolean mine = comment.getUser().getId().equals(me.getId());
        if (!mine && !canModerate(me, comment.getCourse())) {
            throw new ForbiddenException("You don't have permission to delete this comment");
        }
        comment.setIsDeleted(true);
        comment.setIsPinned(false);
        comments.save(comment);
        log.info("Course comment {} deleted by {}", commentId, me.getEmail());
        if (!mine) notifier.removedByModerator(me, comment);
    }

    @Transactional
    public CourseCommentResponse setPinned(User me, UUID commentId, boolean pinned) {
        CourseComment comment = find(commentId);
        if (!canModerate(me, comment.getCourse())) {
            throw new ForbiddenException("Only the course instructor or an admin can pin comments");
        }
        if (comment.getParentComment() != null) {
            throw new BadRequestException("Only a top-level comment can be pinned");
        }
        comment.setIsPinned(pinned);
        comment = comments.save(comment);
        return CourseCommentResponse.fromEntity(comment, true);
    }

    /** Admins, and the instructor who teaches the course. */
    private boolean canModerate(User me, Course course) {
        if (me.getRole() == UserRole.ADMIN) return true;
        return me.getRole() == UserRole.INSTRUCTOR && course.getInstructor() != null
                && course.getInstructor().getId().equals(me.getId());
    }

    private void requireAccess(User me, Course course) {
        if (!enrollmentService.hasAccess(me, course)) {
            throw new ForbiddenException("Only members who have this course can take part in its discussion");
        }
    }

    private CourseComment find(UUID id) {
        return comments.findById(id)
                .filter(c -> !Boolean.TRUE.equals(c.getIsDeleted()))
                .orElseThrow(() -> new ResourceNotFoundException("Comment", "id", id));
    }

    private static String clean(String content) {
        if (content == null || content.isBlank()) throw new BadRequestException("Content is required");
        String s = content.trim();
        if (s.length() > 3000) throw new BadRequestException("A comment can be at most 3000 characters");
        return s;
    }

    /**
     * Keeps the tagged members whose "@Full Name" really appears in the text (at most 10, never the
     * author) and who have the course, so nobody is sent to a discussion they cannot open.
     */
    private List<Mention> resolveMentions(String content, List<UUID> ids, User author, Course course) {
        if (content == null || ids == null || ids.isEmpty()) return List.of();
        Set<UUID> wanted = new LinkedHashSet<>(ids);
        wanted.remove(author.getId());
        List<Mention> out = new ArrayList<>();
        for (User u : users.findAllById(wanted.stream().limit(10).toList())) {
            if (Boolean.TRUE.equals(u.getIsDeleted()) || u.getFullName() == null) continue;
            if (!content.contains("@" + u.getFullName())) continue;
            if (!enrollmentService.hasAccess(u, course)) continue;
            out.add(new Mention(u.getId(), u.getFullName()));
        }
        return out;
    }

    private String mentionsJson(List<Mention> mentions) {
        if (mentions.isEmpty()) return null;
        try {
            return objectMapper.writeValueAsString(mentions);
        } catch (JsonProcessingException e) {
            return null;
        }
    }
}
