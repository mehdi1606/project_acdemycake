import api from './axios.config';

export interface InstagramMedia {
  id: string;
  kind: 'POST' | 'STORY';
  mediaType: 'IMAGE' | 'VIDEO' | 'CAROUSEL_ALBUM';
  caption?: string | null;
  permalink?: string | null;
  mediaPath?: string | null;
  thumbPath?: string | null;
  extraPaths?: string[];
  likeCount?: number | null;
  commentsCount?: number | null;
  takenAt: string;
  expiresAt?: string | null;
}

export interface InstagramStories {
  connected: boolean;
  username?: string | null;
  stories: InstagramMedia[];
}

export interface InstagramStatus {
  connected: boolean;
  username?: string | null;
  tokenExpiresAt?: string | null;
  lastSyncAt?: string | null;
  lastError?: string | null;
  storiesAvailable?: boolean;
  posts: number;
  liveStories: number;
}

export const instagramService = {
  async stories(): Promise<InstagramStories> {
    const r = await api.get<InstagramStories>('/public/instagram/stories');
    return r.data;
  },
  async posts(limit = 30): Promise<InstagramMedia[]> {
    const r = await api.get<InstagramMedia[]>('/public/instagram/posts', { params: { limit } });
    return r.data ?? [];
  },
  async status(): Promise<InstagramStatus> {
    const r = await api.get<InstagramStatus>('/admin/instagram');
    return r.data;
  },
  async connect(token: string): Promise<InstagramStatus> {
    const r = await api.put<InstagramStatus>('/admin/instagram/token', { token });
    return r.data;
  },
  async sync(): Promise<InstagramStatus> {
    const r = await api.post<InstagramStatus>('/admin/instagram/sync');
    return r.data;
  },
  async disconnect(): Promise<InstagramStatus> {
    const r = await api.delete<InstagramStatus>('/admin/instagram');
    return r.data;
  },
};

export default instagramService;
