/**
 * Admin: platform switches.
 *  - Maintenance: only admins can use the site; everyone else sees the "something is baking" screen.
 *  - Boutique on hold: the boutique shows the brand boxes and "coming soon" until it is opened.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../../components/LuxuryDashboardLayout';
import { extractApiError } from '../../../services/api/error.utils';
import boutiqueService, { PlatformStatus } from '../../../services/api/boutique.service';
import { all_routes } from '../../router/all_routes';
import '../challenge/adminChallenge.css';
import './adminPlatform.css';

const AdminPlatform: React.FC = () => {
  const { t } = useTranslation();
  const [s, setS] = useState<PlatformStatus | null>(null);
  const [busy, setBusy] = useState<keyof PlatformStatus | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    boutiqueService.status().then(setS).catch((e) => setErr(extractApiError(e)));
  }, []);

  const flip = async (key: keyof PlatformStatus) => {
    if (!s) return;
    const next = !s[key];
    if (key === 'maintenance' && next && !window.confirm(t('adminPlatform.confirmMaintenance', 'Put the platform in maintenance? Members and visitors will only see the maintenance screen until you switch it off.'))) return;
    if (key === 'boutiqueOnHold' && !next && !window.confirm(t('adminPlatform.confirmOpen', 'Open the boutique to everyone? Customers will be able to see the products and order.'))) return;
    setBusy(key);
    setErr('');
    try {
      setS(await boutiqueService.setSwitches({ [key]: next }));
    } catch (e) {
      setErr(extractApiError(e));
    } finally {
      setBusy(null);
    }
  };

  const Switch: React.FC<{ k: keyof PlatformStatus; on: boolean }> = ({ k, on }) => (
    <button type="button" role="switch" aria-checked={on} className={`ap-switch${on ? ' is-on' : ''}`}
            disabled={!s || busy !== null} onClick={() => flip(k)}>
      <span className="ap-switch__knob" />
    </button>
  );

  return (
    <LuxuryDashboardLayout>
      <div className="cha">
        <div className="cha__head">
          <div>
            <h1>{t('adminPlatform.title', 'Platform control')}</h1>
            <p>{t('adminPlatform.sub', 'Switches that change the whole site at once. They take effect within a few seconds.')}</p>
          </div>
        </div>
        {err && <p className="cha__err" role="alert">{err}</p>}

        <div className="ap-cards">
          <section className={`ap-card${s?.maintenance ? ' is-alert' : ''}`}>
            <span className="ap-card__icon"><i className="isax isax-cake" /></span>
            <div className="ap-card__body">
              <h2>{t('adminPlatform.maintenance', 'Maintenance')}</h2>
              <p>{t('adminPlatform.maintenanceText', 'The site is closed: members and visitors see a "something is baking" screen. You and the other admins can still sign in and use everything.')}</p>
              <p className="ap-card__state">
                {s == null ? t('common.loading', 'Loading…') : s.maintenance
                  ? <><i className="isax isax-warning-2" /> {t('adminPlatform.maintenanceOn', 'On: the site is closed to members.')}</>
                  : <><i className="isax isax-tick-circle" /> {t('adminPlatform.maintenanceOff', 'Off: the site is open.')}</>}
              </p>
            </div>
            <Switch k="maintenance" on={!!s?.maintenance} />
          </section>

          <section className="ap-card">
            <span className="ap-card__icon"><i className="isax isax-shopping-cart" /></span>
            <div className="ap-card__body">
              <h2>{t('adminPlatform.hold', 'Boutique on hold')}</h2>
              <p>{t('adminPlatform.holdText', 'While on hold, the boutique only shows the brand boxes with "coming soon". Brands can already add their products. Switch it off to open the boutique to everyone.')}</p>
              <p className="ap-card__state">
                {s == null ? t('common.loading', 'Loading…') : s.boutiqueOnHold
                  ? <><i className="isax isax-clock" /> {t('adminPlatform.holdOn', 'On hold: customers see "coming soon".')}</>
                  : <><i className="isax isax-tick-circle" /> {t('adminPlatform.holdOff', 'Open: customers can order.')}</>}
              </p>
              <div className="cha-row__actions">
                <Link to={all_routes.boutique} className="cha-btn cha-btn--line" target="_blank">{t('adminPlatform.seeBoutique', 'See the boutique')}</Link>
                <Link to={all_routes.adminBoutique} className="cha-btn cha-btn--line">{t('adminPlatform.manageBrands', 'Manage the brands')}</Link>
              </div>
            </div>
            <Switch k="boutiqueOnHold" on={!!s?.boutiqueOnHold} />
          </section>
        </div>
      </div>
    </LuxuryDashboardLayout>
  );
};

export default AdminPlatform;
