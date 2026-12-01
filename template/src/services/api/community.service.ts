import api, { apiMultipart } from './axios.config';
import { CommunityPost, CommunityComment, PostType, PaginatedResponse, CreatePostRequest } from './types';

class CommunityService {
  private base = '/community';

  // ── Posts ──────────────────────────────────────────────────────────────────

  async getPosts(
    page = 0,
    size = 10,
    postType?: PostType,
    search?: string
  ): Promise<PaginatedResponse<CommunityPost>> {
    const response = await api.get<PaginatedResponse<CommunityPost>>(`${this.base}/posts`, {
      params: { page, size, ...(postType ? { postType } : {}), ...(search ? { search } : {}) },
    });
    return response.data;
  }

  async getPostById(id: string): Promise<CommunityPost> {
    const response = await api.get<CommunityPost>(`${this.base}/posts/${id}`);
    return response.data;
  }

  async uploadPostImage(file: File): Promise<string> {
    const form = new FormData();
    form.append('file', file);
    // axios interceptor already unwraps ApiResponse<String> → response.data is the URL string
    const response = await apiMultipart.post<string>(`${this.base}/posts/upload-image`, form);
    return response.data as string;
  }

  async createPost(data: CreatePostRequest): Promise<CommunityPost> {
    const response = await api.post<CommunityPost>(`${this.base}/posts`, data);
    return response.data;
  }

  async updatePost(id: string, data: CreatePostRequest): Promise<CommunityPost> {
    const response = await api.put<CommunityPost>(`${this.base}/posts/${id}`, data);
    return response.data;
  }

  async deletePost(id: string): Promise<void> {
    await api.delete(`${this.base}/posts/${id}`);
  }

  async likePost(id: string): Promise<void> {
    await api.post(`${this.base}/posts/${id}/like`);
  }

  async unlikePost(id: string): Promise<void> {
    await api.delete(`${this.base}/posts/${id}/like`);
  }

  async pinPost(id: string): Promise<void> {
    await api.post(`${this.base}/posts/${id}/pin`);
  }

  async unpinPost(id: string): Promise<void> {
    await api.delete(`${this.base}/posts/${id}/pin`);
  }

  // ── Comments ───────────────────────────────────────────────────────────────

  async getPostComments(
    postId: string,
    page = 0,
    size = 20
  ): Promise<PaginatedResponse<CommunityComment>> {
    const response = await api.get<PaginatedResponse<CommunityComment>>(
      `${this.base}/posts/${postId}/comments`,
      { params: { page, size } }
    );
    return response.data;
  }

  // Alias for getPostComments
  async getComments(postId: string, page = 0, size = 20): Promise<PaginatedResponse<CommunityComment>> {
    return this.getPostComments(postId, page, size);
  }

  async uploadAchievementFile(file: File): Promise<string> {
    const form = new FormData();
    form.append('file', file);
    const response = await apiMultipart.post<string>(
      `${this.base}/comments/upload-achievement-file`,
      form
    );
    return response.data as string;
  }

  async addComment(
    postId: string,
    content: string,
    achievementText?: string,
    achievementIcon?: string,
    achievementFileUrl?: string
  ): Promise<CommunityComment> {
    const body: Record<string, unknown> = { content };
    const hasAchievement = (achievementText && achievementText.trim()) || achievementFileUrl;
    if (hasAchievement) {
      body.achievementText    = achievementText?.trim() || null;
      body.achievementIcon    = achievementIcon ?? null;
      body.achievementFileUrl = achievementFileUrl ?? null;
    }
    const response = await api.post<CommunityComment>(
      `${this.base}/posts/${postId}/comments`,
      body
    );
    return response.data;
  }

  // Alias for addComment
  async createComment(
    postId: string,
    content: string,
    achievementText?: string,
    achievementIcon?: string,
    achievementFileUrl?: string
  ): Promise<CommunityComment> {
    return this.addComment(postId, content, achievementText, achievementIcon, achievementFileUrl);
  }

  /** A comment or a reply, with the members tagged in it. */
  async postComment(
    postId: string,
    content: string,
    opts: { parentCommentId?: string | null; mentionIds?: string[]; achievementText?: string; achievementIcon?: string; achievementFileUrl?: string } = {}
  ): Promise<CommunityComment> {
    const body: Record<string, unknown> = { content, mentionIds: opts.mentionIds ?? [] };
    if (opts.parentCommentId) body.parentCommentId = opts.parentCommentId;
    if ((opts.achievementText && opts.achievementText.trim()) || opts.achievementFileUrl) {
      body.achievementText = opts.achievementText?.trim() || null;
      body.achievementIcon = opts.achievementIcon ?? null;
      body.achievementFileUrl = opts.achievementFileUrl ?? null;
    }
    const response = await api.post<CommunityComment>(`${this.base}/posts/${postId}/comments`, body);
    return response.data;
  }

  /** Edits your own comment. */
  async updateComment(id: string, content: string, mentionIds: string[] = []): Promise<CommunityComment> {
    const response = await api.put<CommunityComment>(`${this.base}/comments/${id}`, { content, mentionIds });
    return response.data;
  }

  /** Members whose name matches, for @ tagging. */
  async searchMembers(search: string, size = 6): Promise<{ id: string; fullName: string; avatarUrl?: string | null; role?: string }[]> {
    const response = await api.get<{ content: { id: string; fullName: string; avatarUrl?: string | null; role?: string }[] }>('/members', { params: { search, size } });
    return response.data?.content ?? [];
  }

  async deleteComment(id: string): Promise<void> {
    await api.delete(`${this.base}/comments/${id}`);
  }

  async likeComment(id: string): Promise<void> {
    await api.post(`${this.base}/comments/${id}/like`);
  }

  async unlikeComment(id: string): Promise<void> {
    await api.delete(`${this.base}/comments/${id}/like`);
  }
}

export const communityService = new CommunityService();
export default communityService;
