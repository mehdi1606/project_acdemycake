import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LiveStatus } from '../../services/api/live.service';

/** Milliseconds to add to Date.now() to get the server's clock (set from serverNow). */
let serverOffset = 0;
export const setServerNow = (iso?: string) => {
  if (iso) serverOffset = new Date(iso).getTime() - Date.now();
};
export const serverNowMs = () => Date.now() + serverOffset;

/** Re-renders every second (or every `ms`). */
export const useTick = (ms = 1000) => {
  const [, set] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => set((n) => n + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
};

export const useIsArabic = () => {
  const { i18n } = useTranslation();
  return (i18n.language || '').startsWith('ar');
};

/** Date and time in the reader's language and own time zone. */
export const fmtWhen = (iso: string, ar: boolean) =>
  new Date(iso).toLocaleString(ar ? 'ar-MA' : undefined, {
    weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
  });

export const Countdown: React.FC<{ to: string }> = ({ to }) => {
  const { t } = useTranslation();
  useTick();
  const left = Math.max(0, new Date(to).getTime() - serverNowMs());
  const s = Math.floor(left / 1000);
  const parts: [number, string][] = [
    [Math.floor(s / 86400), t('lives.cd.days', 'days')],
    [Math.floor((s % 86400) / 3600), t('lives.cd.hours', 'hrs')],
    [Math.floor((s % 3600) / 60), t('lives.cd.minutes', 'min')],
    [s % 60, t('lives.cd.seconds', 'sec')],
  ];
  const shown = parts[0][0] > 0 ? parts : parts.slice(1);
  return (
    <span className="lv-count" role="timer" aria-label={t('lives.cd.label', 'Time left before the start')}>
      {shown.map(([n, label]) => (
        <span key={label}><b>{String(n).padStart(2, '0')}</b><small>{label}</small></span>
      ))}
    </span>
  );
};

export const StatusPill: React.FC<{ status: LiveStatus }> = ({ status }) => {
  const { t } = useTranslation();
  const label: Record<LiveStatus, string> = {
    SCHEDULED: t('lives.status.scheduled', 'Upcoming'),
    LIVE: t('lives.status.live', 'Live now'),
    ENDED: t('lives.status.ended', 'Ended'),
    CANCELLED: t('lives.status.cancelled', 'Cancelled'),
  };
  return <span className={`lv-pill lv-pill--${status.toLowerCase()}`}>{label[status] ?? status}</span>;
};

export const Avatar: React.FC<{ name: string; src?: string }> = ({ name, src }) =>
  src ? <img src={src} alt="" /> : <span className="lv-avatar" aria-hidden="true">{(name || '?').trim().charAt(0).toUpperCase()}</span>;

/** Line icons for the live controls (the site's icon font has no microphone or "off" icons). */
type LvIconName = 'cam' | 'camOff' | 'mic' | 'micOff' | 'flip';
export const LvIcon: React.FC<{ name: LvIconName }> = ({ name }) => (
  <svg className="lv-icon" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor"
       strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {(name === 'cam' || name === 'camOff') && <><rect x="3" y="6.5" width="12.5" height="11" rx="3" /><path d="M15.5 10.5 21 7.5v9l-5.5-3" /></>}
    {(name === 'mic' || name === 'micOff') && <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></>}
    {(name === 'camOff' || name === 'micOff') && <path d="M3.5 3.5l17 17" />}
    {name === 'flip' && <><path d="M4 11a8 8 0 0 1 13.7-4.6L20 8.5" /><path d="M20 3.5v5h-5" /><path d="M20 13a8 8 0 0 1-13.7 4.6L4 15.5" /><path d="M4 20.5v-5h5" /></>}
  </svg>
);
