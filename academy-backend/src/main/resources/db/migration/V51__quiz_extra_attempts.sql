-- Extra quiz attempts given to one student by an instructor or admin, with the reason.
-- A student's allowed attempts = the quiz's own limit + the sum of these.
CREATE TABLE IF NOT EXISTS quiz_extra_attempts (
    id          UUID PRIMARY KEY,
    quiz_id     UUID NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
    student_id  UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    granted_by  UUID REFERENCES users(id) ON DELETE SET NULL,
    attempts    INTEGER NOT NULL CHECK (attempts BETWEEN 1 AND 5),
    reason      TEXT NOT NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_quiz_extra_attempts_quiz_student ON quiz_extra_attempts (quiz_id, student_id);
