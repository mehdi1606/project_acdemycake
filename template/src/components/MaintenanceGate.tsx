import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../core/redux/hooks';
import boutiqueService from '../services/api/boutique.service';
import { all_routes } from '../feature-module/router/all_routes';
import StrawberryGame from './StrawberryGame';
import './maintenance.css';

/**
 * MaintenanceGate — while the admin has the platform in maintenance, everyone except admins sees
 * the "strawberry season is coming" screen instead of the site (the server refuses their requests too).
 * The sign-in page stays reachable so an admin can log in; admins see a thin reminder bar.
 * The screen checks every 30 seconds and lets visitors back in as soon as it is switched off;
 * someone in the middle of the strawberry game gets a button instead, so the round is not cut.
 */
const IMG = `${process.env.PUBLIC_URL}/assets/img/fraise/`;
const LOGO = `${process.env.PUBLIC_URL}/assets/img/entrance/logo-crimson.webp`;
const FONTS = 'https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=EB+Garamond:ital,wght@0,400;1,400;1,500&display=swap';
const OPEN_PATHS = ['/login', '/forgot-password', '/reset-password'];

const MaintenanceGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const { user } = useAppSelector((s) => s.auth);
  const [on, setOn] = useState(false);
  const [playing, setPlaying] = useState(false);
  const leave = useCallback(() => setPlaying(false), []);

  const check = useCallback(() => {
    boutiqueService.status().then((s) => setOn(!!s?.maintenance)).catch(() => undefined);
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
  if (OPEN_PATHS.some((p) => pathname.startsWith(p))) return <>{children}</>;

  const rtl = i18n.language?.startsWith('ar');
  const url = (f: string) => `url("${IMG}${f}.webp")`;
  return (
    <div className={`sl-mnt${playing ? ' is-playing' : ''}`} role="main" dir={rtl ? 'rtl' : 'ltr'}
      style={{ '--toile': url('toile'), '--speck': url('speck'), '--drip': url('drip'), '--jam': url('tubej'), '--turn': url('berry-turn') } as React.CSSProperties}>
      <link rel="stylesheet" href={FONTS} />
      <span className="sl-mnt__drip" aria-hidden="true" />
      <div className="sl-mnt__stage">
        <div className="sl-mnt__label">
          <img className="sl-mnt__logo" src={LOGO} alt="SARALÖWE" draggable={false} />
          <h1 className="sl-mnt__title">{t('maintenance.title', 'Strawberry season is coming')}</h1>
          <p className="sl-mnt__text">
            {t('maintenance.text', 'Let us prepare something for you. The platform will be back very soon with a new look: this page opens by itself.')}
          </p>
          <button type="button" className="sl-mnt__btn" onClick={() => setPlaying(true)}>{t('berryGame.play', 'Play while you wait')}</button>
          <p className="sl-mnt__hint">{t('maintenance.hint', 'Your courses, progress and purchases are safe.')}</p>
        </div>
        <div className="sl-mnt__life" aria-hidden="true">
          <img className="sl-mnt__berry" src={`${IMG}berry.webp`} alt="" draggable={false} />
          <img className="sl-mnt__jar" src={`${IMG}jar.webp`} alt="" draggable={false} />
          <span className="sl-mnt__pan">
            <span className="sl-mnt__steam"><i /><i /><i /></span>
            <span className="sl-mnt__hop"><i /></span>
            <picture>
              <source media="(prefers-reduced-motion: reduce)" srcSet={`${IMG}pan-still.webp`} />
              <img src={`${IMG}pan-stir.webp`} alt="" draggable={false} />
            </picture>
          </span>
          <img className="sl-mnt__lemon" src={`${IMG}lemon.webp`} alt="" draggable={false} />
          <img className="sl-mnt__vanilla" src={`${IMG}vanilla.webp`} alt="" draggable={false} />
        </div>
      </div>
      {playing && <StrawberryGame onExit={leave} />}
      {playing && !on && (
        <button type="button" className="sl-mnt__btn sl-mnt__back" onClick={leave}>{t('berryGame.back', 'We are back! Enter the platform')}</button>
      )}
    </div>
  );
};

export default MaintenanceGate;
