package com.academy.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * A course's discussion as seen by the current member. Without access to the course only the
 * number of comments is given (threads is null), so the page can invite them to join.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CourseCommentsResponse {
    private boolean canRead;
    private boolean canPost;
    /** Course instructor or admin: may pin comments and remove anyone's comment. */
    private boolean canModerate;
    private long totalCount;
    private PageResponse<CourseCommentResponse> threads;
}
