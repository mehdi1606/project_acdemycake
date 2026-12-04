import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../core/redux/hooks';
import boutiqueService from '../services/api/boutique.service';
import { all_routes } from '../feature-module/router/all_routes';
import './maintenance.css';

/**
 * MaintenanceGate — while the admin has the platform in maintenance, everyone except admins sees
 * the "something is baking" screen instead of the site (the server refuses their requests too).
 * The sign-in page stays reachable so an admin can log in; admins see a thin reminder bar.
 * The screen checks every 30 seconds and lets visitors back in as soon as it is switched off.
 */
const LIONS = `${process.env.PUBLIC_URL}/assets/img/Logos/saralowe-lions-crimson.svg`;
const OPEN_PATHS = ['/login', '/forgot-password', '/reset-password'];

const MaintenanceGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { user } = useAppSelector((s) => s.auth);
  const [on, setOn] = useState(false);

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
  if (!on) return <>{children}</>;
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

  return (
    <div className="sl-mnt" role="main">
      <div className="sl-mnt__card">
        <img className="sl-mnt__crest" src={LIONS} alt="SARALÖWE" width={150} height={60} />

        <div className="sl-mnt__oven" aria-hidden="true">
          <span className="sl-mnt__steam"><i /><i /><i /></span>
          <div className="sl-mnt__oven-body">
            <span className="sl-mnt__knobs"><i /><i /><i /><b className="sl-mnt__lamp" /></span>
            <div className="sl-mnt__window">
              <span className="sl-mnt__glow" />
              <span className="sl-mnt__cake">
                <span className="sl-mnt__cake-top" />
                <span className="sl-mnt__cake-body" />
              </span>
              <span className="sl-mnt__rack" />
            </div>
            <span className="sl-mnt__handle" />
          </div>
          <span className="sl-mnt__feet"><i /><i /></span>
        </div>

        <p className="sl-mnt__kicker">{t('maintenance.kicker', 'SARALÖWE Academy')}</p>
        <h1 className="sl-mnt__title">{t('maintenance.title', 'Something delicious is baking')}</h1>
        <p className="sl-mnt__text">
          {t('maintenance.text', 'We are improving the platform for you. It will be ready very soon: this page opens by itself as soon as we are back.')}
        </p>
        <span className="sl-mnt__timer" aria-hidden="true"><span /></span>
        <p className="sl-mnt__hint">{t('maintenance.hint', 'Your courses, progress and purchases are safe.')}</p>
      </div>
    </div>
  );
};

export default MaintenanceGate;
