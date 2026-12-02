import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import './network-status.css';

/**
 * "No connection" screen, like a phone app.
 *
 * Our two lions are tied together by the SARALÖWE bow. When the connection drops
 * the bow comes undone and the lions drift apart, a little sad. When it comes
 * back they meet again, the bow is tied and they roar, then the screen goes away.
 *
 * Offline is detected from the browser (offline/online events) and from API calls
 * that get no answer at all: then a tiny same-site file is fetched to tell
 * "no internet" apart from "the server had a problem".
 */

const LIONS = `${process.env.PUBLIC_URL}/assets/img/Logos/saralowe-lions-crimson.svg`;

type Phase = 'online' | 'offline' | 'back';

/** True when this device can reach our own site right now. */
const reachable = async (): Promise<boolean> => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(`${process.env.PUBLIC_URL}/manifest.json?ping=${Date.now()}`, { cache: 'no-store', signal: ctrl.signal });
    return r.ok || r.status < 500;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
};

const NetworkStatus: React.FC = () => {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>(() => (typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'online'));
  const [checking, setChecking] = useState(false);
  const phaseRef = useRef<Phase>(phase);
  phaseRef.current = phase;
  const backTimer = useRef<number | undefined>(undefined);

  const goOnline = useCallback(() => {
    if (phaseRef.current !== 'offline') return;
    setPhase('back');
    window.clearTimeout(backTimer.current);
    backTimer.current = window.setTimeout(() => setPhase('online'), 2200);
  }, []);

  const check = useCallback(async () => {
    setChecking(true);
    const ok = await reachable();
    setChecking(false);
    if (ok) goOnline(); else setPhase('offline');
    return ok;
  }, [goOnline]);

  useEffect(() => {
    const onOffline = () => setPhase('offline');
    const onOnline = () => { check(); };
    // An API call got no answer: is it the internet, or the server?
    const onNetError = async (e: Event) => {
      if (phaseRef.current === 'offline') return;
      const ok = await reachable();
      if (!ok) { setPhase('offline'); return; }
      const msg = (e as CustomEvent<{ message?: string }>).detail?.message;
      if (msg) window.dispatchEvent(new CustomEvent('app:api-error', { detail: { message: msg } }));
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    window.addEventListener('sl:net-error', onNetError);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('sl:net-error', onNetError);
      window.clearTimeout(backTimer.current);
    };
  }, [check]);

  // While offline, look again every few seconds (the "online" event is not always sent).
  useEffect(() => {
    if (phase !== 'offline') return;
    const iv = window.setInterval(() => { if (!document.hidden) check(); }, 8000);
    return () => window.clearInterval(iv);
  }, [phase, check]);

  // The page behind should not scroll while the screen is up.
  useEffect(() => {
    if (phase === 'online') return;
    document.documentElement.classList.add('sl-net-lock');
    return () => document.documentElement.classList.remove('sl-net-lock');
  }, [phase]);

  if (phase === 'online') return null;
  const back = phase === 'back';

  return (
    <div className={`sl-net${back ? ' is-back' : ''}`} role="alertdialog" aria-live="assertive" aria-labelledby="sl-net-title">
      <div className="sl-net__card">
        <div className="sl-net__stage" aria-hidden="true">
          <span className="sl-net__roar sl-net__roar--l"><i /><i /><i /></span>
          <span className="sl-net__lion sl-net__lion--l"><img src={LIONS} alt="" /></span>
          <span className="sl-net__lion sl-net__lion--r"><img src={LIONS} alt="" /></span>
          <img className="sl-net__whole" src={LIONS} alt="" />
          <span className="sl-net__roar sl-net__roar--r"><i /><i /><i /></span>
          <span className="sl-net__signal">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 8.8a15 15 0 0 1 20 0" /><path d="M5 12.6a10 10 0 0 1 14 0" /><path d="M8.5 16.3a5 5 0 0 1 7 0" /><path d="M12 20h.01" />
              <path className="sl-net__slash" d="M3 3l18 18" />
            </svg>
          </span>
        </div>

        <h2 id="sl-net-title" className="sl-net__title">
          {back ? t('network.backTitle', "You're back online") : t('network.title', 'No internet connection')}
        </h2>
        <p className="sl-net__text">
          {back
            ? t('network.backText', 'The lions are back together. Carry on where you left off.')
            : t('network.text', "Check your Wi-Fi or mobile data. We'll reconnect by ourselves as soon as it's back.")}
        </p>
        {!back && (
          <button type="button" className="sl-net__btn" onClick={check} disabled={checking}>
            {checking ? <span className="sl-net__spin" /> : <i className="isax isax-refresh" />}
            {checking ? t('network.checking', 'Checking…') : t('network.retry', 'Try again')}
          </button>
        )}
      </div>
    </div>
  );
};

export default NetworkStatus;
