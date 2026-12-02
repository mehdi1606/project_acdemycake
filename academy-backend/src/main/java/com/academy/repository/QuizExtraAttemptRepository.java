package com.academy.repository;

import com.academy.entity.Quiz;
import com.academy.entity.QuizExtraAttempt;
import com.academy.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface QuizExtraAttemptRepository extends JpaRepository<QuizExtraAttempt, UUID> {

    @Query("select coalesce(sum(e.attempts), 0) from QuizExtraAttempt e where e.quiz = :quiz and e.student = :student")
    int sumAttempts(@Param("quiz") Quiz quiz, @Param("student") User student);

    @Query("select e from QuizExtraAttempt e left join fetch e.student left join fetch e.grantedBy where e.quiz = :quiz order by e.createdAt desc")
    List<QuizExtraAttempt> findByQuizWithPeople(@Param("quiz") Quiz quiz);
}
