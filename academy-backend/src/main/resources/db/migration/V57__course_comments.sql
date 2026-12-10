-- Comments and questions on a course, shown on the course's own page and in its lesson player.
-- Only people who have the course (plus its instructor and the admins) can read or write them,
-- so members stop asking course questions in the public community feed.
-- Threads are one level deep: a reply points to a top-level comment.
-- lesson_id is set when the comment was written while watching a lesson.

CREATE TABLE IF NOT EXISTS course_comments (
    id                UUID PRIMARY KEY,
    course_id         UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    lesson_id         UUID REFERENCES course_lessons(id) ON DELETE SET NULL,
    user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    parent_comment_id UUID REFERENCES course_comments(id) ON DELETE CASCADE,
    content           TEXT NOT NULL,
    mentions_json     TEXT,
    is_pinned         BOOLEAN NOT NULL DEFAULT FALSE,
    is_edited         BOOLEAN NOT NULL DEFAULT FALSE,
    is_deleted        BOOLEAN NOT NULL DEFAULT FALSE,
    created_at        TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_course_comments_course  ON course_comments (course_id, is_deleted, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_course_comments_parent  ON course_comments (parent_comment_id);
CREATE INDEX IF NOT EXISTS idx_course_comments_lesson  ON course_comments (lesson_id);
CREATE INDEX IF NOT EXISTS idx_course_comments_user    ON course_comments (user_id);
