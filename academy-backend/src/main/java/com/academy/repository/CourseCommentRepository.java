package com.academy.repository;

import com.academy.entity.Course;
import com.academy.entity.CourseComment;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.UUID;

public interface CourseCommentRepository extends JpaRepository<CourseComment, UUID> {

    /** Top-level comments of a course, pinned first, newest first. */
    @Query("SELECT c FROM CourseComment c WHERE c.course = :course AND c.parentComment IS NULL AND c.isDeleted = false "
            + "ORDER BY c.isPinned DESC, c.createdAt DESC")
    Page<CourseComment> findThreads(@Param("course") Course course, Pageable pageable);

    /** Top-level comments written about one lesson, pinned first, newest first. */
    @Query("SELECT c FROM CourseComment c WHERE c.course = :course AND c.lesson.id = :lessonId "
            + "AND c.parentComment IS NULL AND c.isDeleted = false "
            + "ORDER BY c.isPinned DESC, c.createdAt DESC")
    Page<CourseComment> findLessonThreads(@Param("course") Course course, @Param("lessonId") UUID lessonId, Pageable pageable);

    /** Visible comments of a course: not deleted, and not inside a deleted thread. */
    @Query("SELECT COUNT(c) FROM CourseComment c LEFT JOIN c.parentComment p WHERE c.course.id = :courseId "
            + "AND c.isDeleted = false AND (p IS NULL OR p.isDeleted = false)")
    long countVisible(@Param("courseId") UUID courseId);
}
