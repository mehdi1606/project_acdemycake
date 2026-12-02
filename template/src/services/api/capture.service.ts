import api from './axios.config';

export type CaptureKind = 'PRINT_SCREEN' | 'WIN_SHIFT_S' | 'MAC_SHIFT_3' | 'MAC_SHIFT_4' | 'MAC_SHIFT_5';

export interface CaptureEvent {
  id: string;
  kind: CaptureKind;
  page?: string | null;
  device?: string | null;
  status: 'NEW' | 'CARDED' | 'DISMISSED';
  createdAt: string;
  userId: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  banned: boolean;
  lesson?: string | null;
  course?: string | null;
  ebook?: string | null;
  cards: number;
}

export interface CaptureCardEntry {
  source: 'DETECTED' | 'LEAK';
  reason: string;
  createdAt: string;
  issuedBy?: string | null;
}

export interface CaptureMember {
  userId: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  banned: boolean;
  cards: number;
  toBan: boolean;
  lastCardAt?: string | null;
  history: CaptureCardEntry[];
}

export const CAPTURE_BAN_AT = 3;

export const captureService = {
  /** A member pressed a screenshot shortcut on a protected page (never blocks the page). */
  report(kind: CaptureKind, extra: { lessonId?: string; ebookId?: string } = {}) {
    return api.post('/captures', { kind, page: window.location.pathname, ...extra }).catch(() => undefined);
  },
  async events(status: 'NEW' | 'ALL', search: string, page: number, size: number) {
    const r = await api.get<{ content: CaptureEvent[]; totalElements: number; toReview: number }>('/admin/captures', {
      params: { status, search: search || undefined, page, size },
    });
    return r.data;
  },
  async members() {
    const r = await api.get<CaptureMember[]>('/admin/captures/members');
    return r.data || [];
  },
  async giveCard(body: { eventId?: string; userId?: string; source?: 'LEAK'; reason: string }) {
    const r = await api.post<{ cards: number; toBan: boolean }>('/admin/captures/cards', body);
    return r.data;
  },
  async dismiss(eventId: string) {
    await api.post(`/admin/captures/${eventId}/dismiss`);
  },
};
