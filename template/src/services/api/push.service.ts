/**
 * Phone/computer notifications (Web Push) and the official Academy updates.
 */
import api from './axios.config';

export interface AcademyUpdate {
  id: string;
  title: string;
  body: string;
  titleAr?: string | null;
  bodyAr?: string | null;
  linkUrl?: string | null;
  createdAt: string;
  pushSent?: number;
  pushFailed?: number;
}

export interface AdminUpdates {
  devices: number;
  members: number;
  updates: AcademyUpdate[];
}

export type PushState = 'unsupported' | 'ios-homescreen' | 'denied' | 'on' | 'off';

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function keyToBytes(b64: string): Uint8Array {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) return existing;
  return navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

async function send(sub: PushSubscription, lang: string) {
  const j = sub.toJSON();
  await api.post('/public/push/subscribe', { endpoint: j.endpoint, keys: j.keys, lang: lang.startsWith('ar') ? 'ar' : 'en' });
}

export const pushService = {
  async state(): Promise<PushState> {
    if (isIOS() && !isStandalone()) return 'ios-homescreen';
    if (!supported()) return 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    if (Notification.permission !== 'granted') return 'off';
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    return sub ? 'on' : 'off';
  },

  /** Asks permission and registers this device. Must run from a tap/click. */
  async enable(lang: string): Promise<PushState> {
    if (!supported()) return 'unsupported';
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
    const reg = await registration();
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const { data } = await api.get<{ publicKey: string }>('/public/push/key');
      // The first registration with the phone's push service can take a few seconds; give up after 45.
      sub = await Promise.race([
        reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(data.publicKey) as BufferSource }),
        new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error('push subscribe timeout')), 45000)),
      ]);
    }
    await send(sub, lang);
    return 'on';
  },

  async disable(): Promise<PushState> {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      try { await api.post('/public/push/unsubscribe', { endpoint: sub.endpoint }); } catch { /* still unsubscribe locally */ }
      await sub.unsubscribe();
    }
    return 'off';
  },

  /** Re-sends an existing subscription (links it to the member after sign-in, keeps the language right). */
  async refresh(lang: string): Promise<void> {
    if (!supported() || Notification.permission !== 'granted') return;
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) await send(sub, lang);
  },

  async updates(limit = 20): Promise<AcademyUpdate[]> {
    const r = await api.get<AcademyUpdate[]>('/public/updates', { params: { limit } });
    return r.data;
  },

  admin: {
    async list(): Promise<AdminUpdates> {
      const r = await api.get<AdminUpdates>('/admin/updates');
      return r.data;
    },
    async publish(d: { title: string; body: string; titleAr?: string; bodyAr?: string; linkUrl?: string; sendNotification: boolean }): Promise<AcademyUpdate> {
      const r = await api.post<AcademyUpdate>('/admin/updates', d);
      return r.data;
    },
    async remove(id: string): Promise<void> {
      await api.delete(`/admin/updates/${id}`);
    },
    async test(): Promise<{ sent: number; failed: number }> {
      const r = await api.post<{ sent: number; failed: number }>('/admin/updates/test');
      return r.data;
    },
  },
};

export default pushService;
