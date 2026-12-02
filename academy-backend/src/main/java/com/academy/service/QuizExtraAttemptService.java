package com.academy.service;

import com.academy.entity.Quiz;
import com.academy.entity.QuizExtraAttempt;
import com.academy.entity.User;
import com.academy.entity.enums.AttemptStatus;
import com.academy.entity.enums.NotificationType;
import com.academy.entity.enums.UserRole;
import com.academy.exception.BadRequestException;
import com.academy.exception.ForbiddenException;
import com.academy.exception.ResourceNotFoundException;
import com.academy.repository.QuizAttemptRepository;
import com.academy.repository.QuizExtraAttemptRepository;
import com.academy.repository.QuizRepository;
import com.academy.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Extra attempts at a quiz for one student, after their own attempts are used up, when they have a
 * reason (illness, connection lost, a mistake…). Only the quiz's instructor or an admin can give
 * them; the reason and who gave them are kept, and the student is told.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class QuizExtraAttemptService {

    public static final int MAX_PER_GRANT = 5;

    private final QuizRepository quizzes;
    private final QuizAttemptRepository attempts;
    private final QuizExtraAttemptRepository extras;
    private final UserService userService;
    private final NotificationService notifications;

    /** Attempts the quiz itself allows: its limit when retakes are on, otherwise one. */
    public static int baseAttempts(Quiz quiz) {
        if (!Boolean.TRUE.equals(quiz.getAllowRetake())) return 1;
        return quiz.getMaxAttempts() != null ? quiz.getMaxAttempts() : 3;
    }

    /** Extra attempts this student was given for this quiz. */
    public int extraAttempts(Quiz quiz, User student) {
        return extras.sumAttempts(quiz, student);
    }

    /** All the attempts this student may use: the quiz's own plus the extra ones they were given. */
    public int allowedAttempts(Quiz quiz, User student) {
        return baseAttempts(quiz) + extraAttempts(quiz, student);
    }

    @Transactional
    public Map<String, Object> grant(UUID quizId, UUID studentId, Integer count, String reason) {
        User staff = currentUser();
        Quiz quiz = quizzes.findById(quizId).orElseThrow(() -> new ResourceNotFoundException("Quiz not found"));
        requireManager(staff, quiz);

        int n = count == null ? 1 : count;
        if (n < 1 || n > MAX_PER_GRANT) throw new BadRequestException("Give between 1 and " + MAX_PER_GRANT + " attempts");
        String why = reason == null ? "" : reason.trim();
        if (why.length() < 5) throw new BadRequestException("Please write the reason (at least 5 characters)");
        if (why.length() > 500) why = why.substring(0, 500);

        User student = userService.findById(studentId);
        long used = attempts.countByQuizAndStudentAndStatus(quiz, student, AttemptStatus.SUBMITTED);
        if (used == 0) throw new BadRequestException("This student has not taken this quiz yet");

        extras.save(QuizExtraAttempt.builder()
                .quiz(quiz).student(student).grantedBy(staff).attempts(n).reason(why).build());
        int allowed = allowedAttempts(quiz, student);
        log.info("Quiz {}: {} extra attempt(s) for student {} by {} ({})", quizId, n, studentId, staff.getId(), why);

        String slug = quiz.getCourse() != null ? quiz.getCourse().getSlug() : null;
        String link = slug != null ? "/course/course-watch/" + slug : "/student/student-quiz";
        String title = quiz.getTitle();
        notifications.notify(student,
                n == 1 ? "You have a new attempt" : "You have " + n + " new attempts",
                "You can take the quiz \"" + title + "\" again. Good luck!",
                n == 1 ? "لديكم محاولة جديدة" : "لديكم " + n + " محاولات جديدة",
                "يمكنكم إعادة اختبار «" + title + "». بالتوفيق!",
                NotificationType.COURSE, link, null, true);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("studentId", studentId);
        out.put("used", used);
        out.put("allowed", allowed);
        out.put("remaining", Math.max(0, allowed - used));
        return out;
    }

    /** Every extra attempt given for this quiz, newest first. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> list(UUID quizId) {
        User staff = currentUser();
        Quiz quiz = quizzes.findById(quizId).orElseThrow(() -> new ResourceNotFoundException("Quiz not found"));
        requireManager(staff, quiz);
        return extras.findByQuizWithPeople(quiz).stream().map(e -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", e.getId());
            m.put("studentId", e.getStudent().getId());
            m.put("studentName", e.getStudent().getFullName());
            m.put("attempts", e.getAttempts());
            m.put("reason", e.getReason());
            m.put("grantedBy", e.getGrantedBy() != null ? e.getGrantedBy().getFullName() : null);
            m.put("createdAt", e.getCreatedAt());
            return m;
        }).toList();
    }

    /** The quiz's own instructor, or any admin. */
    public static boolean canManage(User user, Quiz quiz) {
        return user.getRole() == UserRole.ADMIN
                || (quiz.getInstructor() != null && quiz.getInstructor().getId().equals(user.getId()));
    }

    private void requireManager(User user, Quiz quiz) {
        if (!canManage(user, quiz)) throw new ForbiddenException("You don't have access to this quiz");
    }

    private User currentUser() {
        UserPrincipal p = (UserPrincipal) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return userService.findById(p.getId());
    }
}
