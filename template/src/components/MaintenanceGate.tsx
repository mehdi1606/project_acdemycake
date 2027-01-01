import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../core/redux/hooks';
import boutiqueService from '../services/api/boutique.service';
import { all_routes } from '../feature-module/router/all_routes';
import CoulisSilk from './CoulisSilk';
import StrawberryGame from './StrawberryGame';
import './maintenance.css';

/**
 * MaintenanceGate — while the admin has the platform in maintenance, everyone except admins sees
 * the "strawberry season is coming" screen instead of the site (the server refuses their requests too).
 * The sign-in page stays reachable so an admin can log in; admins see a thin reminder bar.
 * The screen checks every 30 seconds and lets visitors back in as soon as it is switched off;
 * someone in the middle of the strawberry game gets a button instead, so the round is not cut.
 * It speaks the phone's language (French, Arabic or English) unless the visitor picks another at the top.
 */
const LOGO = `${process.env.PUBLIC_URL}/assets/img/entrance/logo-crimson.webp`;
const FONTS = 'https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=EB+Garamond:ital,wght@0,400;1,400;1,500&display=swap';
const LANGS: [string, string][] = [['fr', 'Français'], ['ar', 'العربية'], ['en', 'English']];
const PICKED = 'sl-mnt-lang', SAVED = 'i18nextLng';
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
/** The first language of the phone that we speak; French otherwise. */
const phoneLang = () => (navigator.languages?.length ? navigator.languages : [navigator.language || ''])
  .map((l) => l.slice(0, 2).toLowerCase()).find((l) => LANGS.some(([c]) => c === l)) ?? 'fr';
const OPEN_PATHS = ['/login', '/forgot-password', '/reset-password'];

const MaintenanceGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const { user } = useAppSelector((s) => s.auth);
  const [on, setOn] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [record, setRecord] = useState(0);
  const leave = useCallback(() => setPlaying(false), []);

  const check = useCallback(() => {
    boutiqueService.status().then((s) => { setOn(!!s?.maintenance); setRecord(s?.berryBest ?? 0); }).catch(() => undefined);
  }, []);

  useEffect(() => {
    check();
    const onSignal = () => setOn(true);
    window.addEventListener('sl:maintenance', onSignal);
    return () => window.removeEventListener('sl:maintenance', onSignal);
  }, [check]);

  // Poll often while closed (to reopen quickly), rarely otherwise.
  useEffect(() => {
    const id = window.setInterval(check, on ? 30_000 : 180_000);
    return () => window.clearInterval(id);
  }, [on, check]);

  const isAdmin = user?.role === 'ADMIN';
  const shown = (on || playing) && !isAdmin && !OPEN_PATHS.some((p) => pathname.startsWith(p));

  // The phone's language applies to this screen only: the site gets its own back when it reopens.
  const picked = useRef(false);
  useEffect(() => {
    if (!shown) return undefined;
    const before = i18n.language, saved = store.get(SAVED), want = store.get(PICKED) ?? phoneLang();
    if (before.startsWith(want)) return undefined;
    i18n.changeLanguage(want).then(() => { if (saved && !picked.current) store.set(SAVED, saved); });
    return () => { if (!picked.current) i18n.changeLanguage(before); };
  }, [shown, i18n]);
  const choose = (code: string) => { picked.current = true; store.set(PICKED, code); i18n.changeLanguage(code); };

  if (!on && !playing) return <>{children}</>;
  if (isAdmin) {
    return (
      <>
        <Link to={all_routes.adminPlatform} className="sl-mnt-bar" role="status">
          <i className="isax isax-warning-2" /> {t('maintenance.adminBar', 'Maintenance is on: only admins can use the site. Switch it off here.')}
        </Link>
        {children}
      </>
    );
  }
  if (!shown) return <>{children}</>;

  const rtl = i18n.language?.startsWith('ar');
  const title = t('maintenance.title', 'Strawberry season is coming');
  return (
    <div className={`sl-mnt${playing ? ' is-playing' : ''}`} role="main" dir={rtl ? 'rtl' : 'ltr'}>
      <link rel="stylesheet" href={FONTS} />
      <CoulisSilk clear={playing} />
      {!playing && (
        <div className="sl-mnt__langs" role="group" aria-label="Langue / اللغة / Language" dir="ltr">
          {LANGS.map(([code, name]) => (
            <button key={code} type="button" lang={code} aria-pressed={!!i18n.language?.startsWith(code)} onClick={() => choose(code)}>{name}</button>
          ))}
        </div>
      )}
      <div className="sl-mnt__stage">
        <img className="sl-mnt__logo" src={LOGO} alt="SARALÖWE" draggable={false} />
        <h1 className="sl-mnt__title" key={title} aria-label={title}>
          {title.split(' ').map((w, i) => (
            <React.Fragment key={i}>{i > 0 && ' '}<span className="sl-mnt__word" aria-hidden="true"><span style={{ '--i': i } as React.CSSProperties}>{w}</span></span></React.Fragment>
          ))}
        </h1>
        <p className="sl-mnt__text">
          {t('maintenance.text', 'Let us prepare something for you. The platform will be back very soon with a new look: this page opens by itself.')}
        </p>
        <button type="button" className="sl-mnt__btn" onClick={() => setPlaying(true)}>{t('berryGame.play', 'Play while you wait')}</button>
        {record > 0 && <p className="sl-mnt__record">{t('berryGame.record', 'Highest score')} <b>{record}</b></p>}
        <p className="sl-mnt__hint">{t('maintenance.hint', 'Your courses, progress and purchases are safe.')}</p>
      </div>
      {playing && <StrawberryGame onExit={leave} record={record} onRecord={setRecord} />}
      {playing && !on && (
        <button type="button" className="sl-mnt__btn sl-mnt__back" onClick={leave}>{t('berryGame.back', 'We are back! Enter the platform')}</button>
      )}
    </div>
  );
};

export default MaintenanceGate;
