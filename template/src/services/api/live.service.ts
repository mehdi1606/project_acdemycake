import api, { apiMultipart } from './axios.config';

/** SCHEDULED → LIVE → ENDED, or CANCELLED. Decided by the server. */
export type LiveStatus = 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';
export type LiveRole = 'HOST' | 'STAFF' | 'VIEWER' | 'GUEST';
/** EVERYONE = members with an active membership; STAFF = a test live for instructors and admins only. */
export type LiveAudience = 'EVERYONE' | 'STAFF';

/** Most seats one live can have (server bandwidth). The server enforces it too. */
export const LIVE_HARD_CAP = 300;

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
  audience: LiveAudience;
  capacity: number;
  registered: number;
  seatsLeft: number;
  isRegistered: boolean;
  isHost: boolean;
  /** From this moment the server issues a join token. */
  joinOpensAt: string;
  /** The member the host brought on stage (user id = LiveKit identity), if any. */
  stageGuestId?: string | null;
  /** Questions sent for this live. */
  questions: number;
}

/** A question for the chef, sent once the live is announced. */
export interface LiveQuestion {
  id: number;
  name: string;
  avatarUrl?: string | null;
  text: string;
  /** Photos sent with the question (up to maxImages). */
  images?: string[];
  answered: boolean;
  isMine: boolean;
  at: string;
}

/** The host and staff see every question; everyone else sees their own. */
export interface QuestionsView {
  canAsk: boolean;
  canSeeAll: boolean;
  maxPerPerson: number;
  maxLength: number;
  maxImages?: number;
  total: number;
  questions: LiveQuestion[];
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
  audience: LiveAudience;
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
  audience: LiveAudience;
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

/** One line of the live chat, from the server's copy. */
export interface ChatLineDto {
  clientId: string;
  name: string;
  text: string;
  question: boolean;
  fromHost: boolean;
  mine: boolean;
  at: string;
}

export const liveService = {
  page: () => d<LivesPage>(api.get('/lives')),
  get: (id: string) => d<LiveCard>(api.get(`/lives/${id}`)),
  register: (id: string) => d<LiveCard>(api.post(`/lives/${id}/register`)),
  unregister: (id: string) => d<LiveCard>(api.delete(`/lives/${id}/register`)),
  join: (id: string) => d<JoinInfo>(api.post(`/lives/${id}/join`)),
  goLive: (id: string) => d<LiveCard>(api.post(`/lives/${id}/go-live`)),
  questions: (id: string) => d<QuestionsView>(api.get(`/lives/${id}/questions`)),
  ask: (id: string, text: string, images: string[] = []) => d<QuestionsView>(api.post(`/lives/${id}/questions`, { text, images })),
  editQuestion: (id: string, qid: number, text: string, images: string[] = []) =>
    d<QuestionsView>(api.put(`/lives/${id}/questions/${qid}`, { text, images })),
  /** Uploads one photo for a question and returns its address. */
  uploadQuestionPhoto: (id: string, file: Blob) => {
    const fd = new FormData();
    fd.append('file', file, 'photo.jpg');
    return apiMultipart.post<string>(`/lives/${id}/questions/photo`, fd).then((r) => r.data);
  },
  deleteQuestion: (id: string, qid: number) => d<QuestionsView>(api.delete(`/lives/${id}/questions/${qid}`)),
  markAnswered: (id: string, qid: number, answered: boolean) =>
    d<QuestionsView>(api.put(`/lives/${id}/questions/${qid}/answered`, { answered })),
  /** The chat so far: whoever leaves and comes back gets every line again. */
  chat: (id: string) => d<ChatLineDto[]>(api.get(`/lives/${id}/chat`)),
  postChat: (id: string, body: { clientId: string; kind: 'chat' | 'question'; text: string }) =>
    d<ChatLineDto>(api.post(`/lives/${id}/chat`, body)),
  end: (id: string) => d<LiveCard>(api.post(`/lives/${id}/end`)),
  /** Host: bring this member on stage (the server grants them camera and microphone). */
  inviteToStage: (id: string, userId: string) => d<LiveCard>(api.post(`/lives/${id}/stage/${userId}`)),
  /** Host: send the guest back to watching. Guest: leave the stage. */
  leaveStage: (id: string) => d<LiveCard>(api.delete(`/lives/${id}/stage`)),

  adminConfig: () => d<LiveConfig>(api.get('/admin/lives/config')),
  adminHosts: () => d<HostOption[]>(api.get('/admin/lives/hosts')),
  adminList: () => d<AdminLive[]>(api.get('/admin/lives')),
  adminCreate: (body: LiveRequest) => d<AdminLive>(api.post('/admin/lives', body)),
  adminUpdate: (id: string, body: LiveRequest) => d<AdminLive>(api.put(`/admin/lives/${id}`, body)),
  adminStatus: (id: string, status: LiveStatus) => d<AdminLive>(api.put(`/admin/lives/${id}/status`, { status })),
  adminDelete: (id: string) => d<void>(api.delete(`/admin/lives/${id}`)),
  adminUploadCover: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return apiMultipart.post<string>('/admin/lives/cover', fd).then((r) => r.data);
  },
  adminRegistrants: (id: string) => d<AdminRegistrant[]>(api.get(`/admin/lives/${id}/registrations`)),
};

/** Title / description in the reader's language, falling back to English. */
export const liveText = (l: { title: string; titleAr?: string; description?: string; descriptionAr?: string }, ar: boolean) => ({
  title: (ar && l.titleAr) || l.title,
  description: (ar && l.descriptionAr) || l.description || '',
});
