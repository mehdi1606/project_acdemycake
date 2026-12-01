/**
 * Phone notifications for people who added SARALÖWE to their home screen:
 * - asks them, once, to turn notifications on (a phone only asks after a tap, so it is a button);
 *   "Later" asks again after 3 days;
 * - keeps the number on the app icon equal to their unread notifications (cleared for visitors).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../core/redux/hooks';
import pushService, { PushState } from '../services/api/push.service';
import { notificationService } from '../services/api/notification.service';
import './push-optin.css';

const LATER_KEY = 'sl_push_sheet_later';
const LATER_DAYS = 3;

const isHomeScreenApp = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;

function setIconNumber(n: number) {
  const nav = navigator as any;
  try {
    if (n > 0 && nav.setAppBadge) nav.setAppBadge(n).catch(() => {});
    else if (nav.clearAppBadge) nav.clearAppBadge().catch(() => {});
  } catch { /* not supported */ }
}

const PhoneNotifications: React.FC = () => {
  const { t, i18n } = useTranslation();
  const signedIn = useAppSelector((s) => !!s.auth.user?.id);
  const [state, setState] = useState<PushState | null>(null);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  // the number on the app icon follows the unread notifications
  const syncIcon = useCallback(() => {
    if (!signedIn) { setIconNumber(0); return; }
    notificationService.getUnreadCount().then(setIconNumber).catch(() => {});
  }, [signedIn]);

  useEffect(() => {
    syncIcon();
    const onVisible = () => { if (document.visibilityState === 'visible') syncIcon(); };
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(syncIcon, 60_000);
    return () => { document.removeEventListener('visibilitychange', onVisible); window.clearInterval(timer); };
  }, [syncIcon]);

  // the one-time question, only inside the home-screen app
  useEffect(() => {
    if (!isHomeScreenApp()) return;
    let alive = true;
    const later = Number((() => { try { return localStorage.getItem(LATER_KEY); } catch { return null; } })() || 0);
    if (later && Date.now() - later < LATER_DAYS * 86400_000) return;
    pushService.state().then((s) => {
      if (!alive) return;
      setState(s);
      if (s === 'off') window.setTimeout(() => alive && setShow(true), 1500);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!show || state !== 'off') return null;

  const turnOn = async () => {
    setBusy(true); setError(false);
    try {
      const s = await pushService.enable(i18n.language);
      setState(s);
      if (s !== 'off') setShow(false);
    } catch { setError(true); } finally { setBusy(false); }
  };
  const later = () => {
    try { localStorage.setItem(LATER_KEY, String(Date.now())); } catch { /* storage blocked */ }
    setShow(false);
  };

  return (
    <div className="sl-push-sheet" role="dialog" aria-modal="true" aria-labelledby="sl-push-sheet-title">
      <div className="sl-push-sheet__card">
        <img src="/assets/img/brand-icon/icon-192.png" alt="" className="sl-push-sheet__logo" />
        <h2 id="sl-push-sheet-title">{t('push.sheetTitle', 'Turn on notifications')}</h2>
        <p>{t('push.sheetText', 'Like Instagram or WhatsApp: your phone tells you when someone replies to you, tags you or likes your post, and when a new course or live is out.')}</p>
        <button type="button" className="sl-push-sheet__on" onClick={turnOn} disabled={busy}>
          {busy ? t('common.loading', 'Loading…') : t('push.turnOn', 'Turn on notifications')}
        </button>
        <button type="button" className="sl-push-sheet__later" onClick={later} disabled={busy}>
          {t('push.later', 'Later')}
        </button>
        {error && <p className="sl-push-sheet__err">{t('push.error', 'That did not work. Please try again.')}</p>}
      </div>
    </div>
  );
};

export default PhoneNotifications;
