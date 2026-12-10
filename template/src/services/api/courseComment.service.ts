import api from './axios.config';
import { CommentMention, PaginatedResponse } from './types';

/** A comment or question on a course, seen only by people who have the course. */
export interface CourseComment {
  id: string;
  courseId: string;
  lessonId?: string | null;
  lessonTitle?: string | null;
  userId: string;
  userName: string;
  userAvatar?: string | null;
  userRole?: string;
  /** The author teaches this course. */
  isCourseInstructor?: boolean;
  parentCommentId?: string | null;
  content: string;
  mentions?: CommentMention[];
  isPinned?: boolean;
  isEdited?: boolean;
  createdAt: string;
  replies?: CourseComment[];
}

export interface CourseCommentsPage {
  canRead: boolean;
  canPost: boolean;
  /** Course instructor or admin: pins and removes comments. */
  canModerate: boolean;
  totalCount: number;
  /** Null when the member does not have the course. */
  threads?: PaginatedResponse<CourseComment> | null;
}

class CourseCommentService {
  private base = '/course-comments';

  async list(courseId: string, opts: { lessonId?: string | null; page?: number; size?: number } = {}): Promise<CourseCommentsPage> {
    const params: Record<string, unknown> = { page: opts.page ?? 0, size: opts.size ?? 10 };
    if (opts.lessonId) params.lessonId = opts.lessonId;
    const response = await api.get<CourseCommentsPage>(`${this.base}/courses/${courseId}`, { params });
    return response.data;
  }

  async create(
    courseId: string,
    content: string,
    opts: { parentCommentId?: string | null; lessonId?: string | null; mentionIds?: string[] } = {},
  ): Promise<CourseComment> {
    const body: Record<string, unknown> = { content, mentionIds: opts.mentionIds ?? [] };
    if (opts.parentCommentId) body.parentCommentId = opts.parentCommentId;
    if (opts.lessonId) body.lessonId = opts.lessonId;
    const response = await api.post<CourseComment>(`${this.base}/courses/${courseId}`, body);
    return response.data;
  }

  async update(id: string, content: string, mentionIds: string[] = []): Promise<CourseComment> {
    const response = await api.put<CourseComment>(`${this.base}/${id}`, { content, mentionIds });
    return response.data;
  }

  async remove(id: string): Promise<void> {
    await api.delete(`${this.base}/${id}`);
  }

  async pin(id: string, pinned: boolean): Promise<CourseComment> {
    const response = pinned
      ? await api.post<CourseComment>(`${this.base}/${id}/pin`)
      : await api.delete<CourseComment>(`${this.base}/${id}/pin`);
    return response.data;
  }
}

export const courseCommentService = new CourseCommentService();
