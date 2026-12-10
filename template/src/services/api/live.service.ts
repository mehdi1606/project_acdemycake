import api from './axios.config';

/** SCHEDULED → LIVE → ENDED, or CANCELLED. Decided by the server. */
export type LiveStatus = 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';
export type LiveRole = 'HOST' | 'STAFF' | 'VIEWER';

export interface LiveCard {
  id: string;
  title: string;
  titleAr?: string;
  description?: string;
  descriptionAr?: string;
  coverUrl?: string;
  hostId: string;
  hostName: string;
  hostAvatar?: string;
  startAt: string;
  endAt: string;
  status: LiveStatus;
  capacity: number;
  registered: number;
  seatsLeft: number;
  isRegistered: boolean;
  isHost: boolean;
  /** From this moment the server issues a join token. */
  joinOpensAt: string;
}

export interface LivesPage {
  serverNow: string;
  premium: boolean;
  staff: boolean;
  upcoming: LiveCard[];
  past: LiveCard[];
}

export interface JoinInfo {
  url: string;
  token: string;
  roomName: string;
  role: LiveRole;
  expiresAt: string;
  live: LiveCard;
}

export interface LiveRequest {
  title: string;
  titleAr?: string;
  description?: string;
  descriptionAr?: string;
  coverUrl?: string;
  hostId: string;
  startAt: string;
  endAt: string;
  capacity: number;
}

export interface AdminLive {
  id: string;
  title: string;
  titleAr?: string;
  description?: string;
  descriptionAr?: string;
  coverUrl?: string;
  hostId: string;
  hostName: string;
  startAt: string;
  endAt: string;
  status: LiveStatus;
  capacity: number;
  registered: number;
  joined: number;
  announcedAt?: string;
  reminderSentAt?: string;
  wentLiveAt?: string;
  endedAt?: string;
}

export interface AdminRegistrant {
  userId: string;
  userName: string;
  userEmail: string;
  userPhone?: string;
  registeredAt: string;
  firstJoinedAt?: string;
  premiumNow: boolean;
}

export interface HostOption {
  id: string;
  name: string;
  role: string;
  avatarUrl?: string;
}

export interface LiveConfig {
  maxCapacity: number;
  defaultCapacity: number;
  streamingConfigured: boolean;
}

// The axios interceptor unwraps { success, data } into response.data.
const d = <T,>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const liveService = {
  page: () => d<LivesPage>(api.get('/lives')),
  get: (id: string) => d<LiveCard>(api.get(`/lives/${id}`)),
  register: (id: string) => d<LiveCard>(api.post(`/lives/${id}/register`)),
  unregister: (id: string) => d<LiveCard>(api.delete(`/lives/${id}/register`)),
  join: (id: string) => d<JoinInfo>(api.post(`/lives/${id}/join`)),
  goLive: (id: string) => d<LiveCard>(api.post(`/lives/${id}/go-live`)),
  end: (id: string) => d<LiveCard>(api.post(`/lives/${id}/end`)),

  adminConfig: () => d<LiveConfig>(api.get('/admin/lives/config')),
  adminHosts: () => d<HostOption[]>(api.get('/admin/lives/hosts')),
  adminList: () => d<AdminLive[]>(api.get('/admin/lives')),
  adminCreate: (body: LiveRequest) => d<AdminLive>(api.post('/admin/lives', body)),
  adminUpdate: (id: string, body: LiveRequest) => d<AdminLive>(api.put(`/admin/lives/${id}`, body)),
  adminStatus: (id: string, status: LiveStatus) => d<AdminLive>(api.put(`/admin/lives/${id}/status`, { status })),
  adminDelete: (id: string) => d<void>(api.delete(`/admin/lives/${id}`)),
  adminRegistrants: (id: string) => d<AdminRegistrant[]>(api.get(`/admin/lives/${id}/registrations`)),
};

/** Title / description in the reader's language, falling back to English. */
export const liveText = (l: { title: string; titleAr?: string; description?: string; descriptionAr?: string }, ar: boolean) => ({
  title: (ar && l.titleAr) || l.title,
  description: (ar && l.descriptionAr) || l.description || '',
});
