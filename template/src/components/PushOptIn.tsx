/**
 * PushOptIn — "Get a notification when there's something new".
 * - variant "inline": a compact row (community updates card, profile).
 * - variant "banner": a slim, closable note at the top of the dashboards.
 * Also re-links an existing subscription to the signed-in member and their language.
 */
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../core/redux/hooks';
import pushService, { PushState } from '../services/api/push.service';
import './push-optin.css';

const CLOSED_KEY = 'sl_push_banner_closed';

const PushOptIn: React.FC<{ variant?: 'inline' | 'banner' }> = ({ variant = 'inline' }) => {
  const { t, i18n } = useTranslation();
  const userId = useAppSelector((s) => s.auth.user?.id);
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [closed, setClosed] = useState(() => {
    try { return variant === 'banner' && !!localStorage.getItem(CLOSED_KEY); } catch { return false; }
  });

  useEffect(() => {
    let alive = true;
    pushService.state().then((s) => { if (alive) setState(s); }).catch(() => alive && setState('unsupported'));
    pushService.refresh(i18n.language).catch(() => { /* offline: next visit */ });
    return () => { alive = false; };
  }, [userId, i18n.language]);

  const turnOn = async () => {
    setBusy(true); setError(false);
    try { setState(await pushService.enable(i18n.language)); } catch { setError(true); } finally { setBusy(false); }
  };
  const turnOff = async () => {
    setBusy(true);
    try { setState(await pushService.disable()); } catch { /* ignore */ } finally { setBusy(false); }
  };
  const close = () => {
    try { localStorage.setItem(CLOSED_KEY, '1'); } catch { /* storage blocked */ }
    setClosed(true);
  };

  if (!state || state === 'unsupported') return null;

  if (variant === 'banner') {
    if (closed || state === 'on' || state === 'denied') return null;
    return (
      <div className="sl-push sl-push--banner" role="status">
        <span className="sl-push__icon" aria-hidden="true"><i className="isax isax-notification-bing" /></span>
        <p className="sl-push__text">
          <strong>{t('push.bannerTitle', 'Never miss a new course')}</strong>
          <span>{state === 'ios-homescreen'
            ? t('push.iosHelp', 'On iPhone: tap Share, then "Add to Home Screen", open SARALÖWE from your home screen and turn notifications on there.')
            : t('push.bannerText', 'Turn on notifications and your phone will tell you about new courses, lives and news from the Academy.')}</span>
        </p>
        {state === 'off' && (
          <button type="button" className="sl-push__btn" onClick={turnOn} disabled={busy}>
            {busy ? t('common.loading', 'Loading…') : t('push.turnOn', 'Turn on notifications')}
          </button>
        )}
        <button type="button" className="sl-push__close" onClick={close} aria-label={t('common.close', 'Close')}>
          <i className="isax isax-close-circle" aria-hidden="true" />
        </button>
        {error && <span className="sl-push__err">{t('push.error', 'That did not work. Please try again.')}</span>}
      </div>
    );
  }

  return (
    <div className={`sl-push sl-push--inline${state === 'on' ? ' is-on' : ''}`}>
      <i className={`isax ${state === 'on' ? 'isax-notification-bing' : 'isax-notification'}`} aria-hidden="true" />
      <span className="sl-push__text">
        {state === 'on' && t('push.onText', 'Notifications are on for this device')}
        {state === 'off' && t('push.offText', 'Get a notification on your phone for every new update')}
        {state === 'denied' && t('push.deniedText', 'Notifications are blocked for this site. Allow them in your browser settings, then reload the page.')}
        {state === 'ios-homescreen' && t('push.iosHelp', 'On iPhone: tap Share, then "Add to Home Screen", open SARALÖWE from your home screen and turn notifications on there.')}
      </span>
      {state === 'off' && (
        <button type="button" className="sl-push__btn" onClick={turnOn} disabled={busy}>
          {busy ? t('common.loading', 'Loading…') : t('push.turnOnShort', 'Turn on')}
        </button>
      )}
      {state === 'on' && (
        <button type="button" className="sl-push__off" onClick={turnOff} disabled={busy}>{t('push.turnOff', 'Turn off')}</button>
      )}
      {error && <span className="sl-push__err">{t('push.error', 'That did not work. Please try again.')}</span>}
    </div>
  );
};

export default PushOptIn;
