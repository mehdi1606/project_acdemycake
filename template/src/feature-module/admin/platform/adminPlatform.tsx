/**
 * Admin: platform switches.
 *  - Maintenance: only admins can use the site; everyone else sees the "strawberry season is coming" screen.
 *  - Boutique on hold: the boutique shows the brand boxes and "coming soon" until it is opened.
 *  - Lives open to free accounts: free accounts book a seat and watch, like members.
 *  - My Business launched: until then members see a trailer and can pre-register; launching notifies them.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../../components/LuxuryDashboardLayout';
import { extractApiError } from '../../../services/api/error.utils';
import boutiqueService, { PlatformStatus } from '../../../services/api/boutique.service';
import { all_routes } from '../../router/all_routes';
import { getLaunch } from '../../business/store';
import '../challenge/adminChallenge.css';
import './adminPlatform.css';

const AdminPlatform: React.FC = () => {
  const { t } = useTranslation();
  const [s, setS] = useState<PlatformStatus | null>(null);
  const [busy, setBusy] = useState<keyof PlatformStatus | null>(null);
  const [err, setErr] = useState('');

  const [preCount, setPreCount] = useState<number | null>(null);
  useEffect(() => {
    boutiqueService.status().then(setS).catch((e) => setErr(extractApiError(e)));
    getLaunch().then((l) => setPreCount(l.preRegisteredCount ?? 0)).catch(() => {});
  }, []);

  const flip = async (key: keyof PlatformStatus) => {
    if (!s) return;
    const next = !s[key];
    if (key === 'maintenance' && next && !window.confirm(t('adminPlatform.confirmMaintenance', 'Put the platform in maintenance? Members and visitors will only see the maintenance screen until you switch it off.'))) return;
    if (key === 'livesOpenToFree' && !next && !window.confirm(t('adminPlatform.confirmLivesClose', 'Close lives to free accounts? Free accounts that booked a seat will no longer be able to join.'))) return;
    if (key === 'businessLaunched' && next && !window.confirm(t('adminPlatform.confirmBizLaunch', 'Launch My Business? Members can open it right away, and the {{count}} pre-registered accounts are notified now.', { count: preCount ?? 0 }))) return;
    if (key === 'businessLaunched' && !next && !window.confirm(t('adminPlatform.confirmBizClose', 'Close My Business again? Members will see the coming-soon page; their data is kept.'))) return;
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
              <p>{t('adminPlatform.maintenanceText', 'The site is closed: members and visitors see a "strawberry season is coming" screen. You and the other admins can still sign in and use everything.')}</p>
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

          <section className="ap-card">
            <span className="ap-card__icon"><i className="isax isax-video" /></span>
            <div className="ap-card__body">
              <h2>{t('adminPlatform.livesFree', 'Lives open to free accounts')}</h2>
              <p>{t('adminPlatform.livesFreeText', 'On: every signed-in account can book a seat in a live and watch it, members and free accounts alike. Off: only members with an active membership can book and join. Seats already booked by free accounts stop working when you switch it off.')}</p>
              <p className="ap-card__state">
                {s == null ? t('common.loading', 'Loading…') : s.livesOpenToFree
                  ? <><i className="isax isax-tick-circle" /> {t('adminPlatform.livesFreeOn', 'On: free accounts can book and watch lives.')}</>
                  : <><i className="isax isax-lock" /> {t('adminPlatform.livesFreeOff', 'Off: lives are for members only.')}</>}
              </p>
              <div className="cha-row__actions">
                <Link to={all_routes.adminLives} className="cha-btn cha-btn--line">{t('adminPlatform.manageLives', 'Manage the lives')}</Link>
              </div>
            </div>
            <Switch k="livesOpenToFree" on={!!s?.livesOpenToFree} />
          </section>

          <section className="ap-card">
            <span className="ap-card__icon"><i className="isax isax-briefcase" /></span>
            <div className="ap-card__body">
              <h2>{t('adminPlatform.biz', 'My Business launched')}</h2>
              <p>{t('adminPlatform.bizText', 'Off: members see a trailer of the ten modules and can pre-register; only you can use it. On: members can open it, and everyone who pre-registered gets a notification once.')}</p>
              <p className="ap-card__state">
                {s == null ? t('common.loading', 'Loading…') : s.businessLaunched
                  ? <><i className="isax isax-tick-circle" /> {t('adminPlatform.bizOn', 'Launched: members can use My Business.')}</>
                  : <><i className="isax isax-clock" /> {t('adminPlatform.bizOff', 'Coming soon: {{count}} accounts pre-registered.', { count: preCount ?? 0 })}</>}
              </p>
              <div className="cha-row__actions">
                <Link to={all_routes.business} className="cha-btn cha-btn--line">{t('adminPlatform.bizOpen', 'Open My Business')}</Link>
              </div>
            </div>
            <Switch k="businessLaunched" on={!!s?.businessLaunched} />
          </section>
        </div>
      </div>
    </LuxuryDashboardLayout>
  );
};

export default AdminPlatform;
