package com.academy.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.List;
import java.util.UUID;

@Data
public class CourseCommentRequest {

    @NotBlank(message = "Content is required")
    @Size(max = 3000, message = "A comment can be at most 3000 characters")
    private String content;

    /** Set to answer a comment (the reply joins that comment's thread). */
    private UUID parentCommentId;

    /** The lesson being watched, when the comment is written from the lesson player. */
    private UUID lessonId;

    /** Members tagged with @ (kept only if their name is in the text and they have the course). */
    private List<UUID> mentionIds;
}
