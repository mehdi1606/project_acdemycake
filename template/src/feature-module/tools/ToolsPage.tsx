/**
 * Members' pastry tools (/tools). One card per tool; the Cake Serving Calculator is the first.
 * Members with an active membership and the staff use them; others see them with a lock.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../components/LuxuryDashboardLayout';
import { useAppSelector } from '../../core/redux/hooks';
import { all_routes } from '../router/all_routes';
import { ShapeIcon } from './CakeArt';
import { getLaunch } from '../business/store';
import { GelArt } from './GelArt';
import './gelatin.css';
import '../business/business.css';
import './tools.css';

type ToolUser = { role?: string; subscriptionStatus?: string; subscriptionEndDate?: string } | null | undefined;

/** Active membership, or staff. The same rule the rest of the members' area uses. */
export const hasToolAccess = (user: ToolUser) => {
  if (!user) return false;
  if (user.role === 'ADMIN' || user.role === 'INSTRUCTOR') return true;
  if (user.subscriptionStatus !== 'ACTIVE') return false;
  return !user.subscriptionEndDate || new Date(user.subscriptionEndDate).getTime() > Date.now();
};

const PUB = process.env.PUBLIC_URL || '';
const SWAN = `${PUB}/assets/img/Graphics/Graphics%20Elements-20.svg`;

const ToolsPage: React.FC = () => {
  const { t } = useTranslation();
  const user = useAppSelector((s) => s.auth.user);
  const allowed = hasToolAccess(user);
  // My Business opens later: until then the card leads to its preview and pre-registration.
  const [bizSoon, setBizSoon] = useState(false);
  useEffect(() => {
    let live = true;
    getLaunch().then((s) => { if (live) setBizSoon(!s.launched); }).catch(() => {});
    return () => { live = false; };
  }, []);

  return (
    <LuxuryDashboardLayout>
      <div className="ck ck-hub">
        <header className="ck-hero">
          <img src={SWAN} alt="" className="ck-hero__swan" aria-hidden="true" />
          <div className="ck-hero__text">
            <span className="ck-hero__crumb"><i className="isax isax-element-3" /> {t('tools.kicker', 'For members')}</span>
            <h1>{t('tools.title', 'Tools')}</h1>
            <p>{t('tools.lead', 'Pastry calculators made by SARALÖWE: quick answers for your orders, without maths.')}</p>
          </div>
        </header>

        <Link to={all_routes.business} className="bz-feature">
          <span className="bz-feature__icons" aria-hidden="true">
            <i className="isax isax-box" /><i className="isax isax-book-1" /><i className="isax isax-calculator" /><i className="isax isax-receipt-2" />
          </span>
          <span className="bz-feature__text">
            <small>{bizSoon ? t('biz.feature.soon', 'Coming soon · Pre-register') : t('biz.feature.kicker', 'New · Private workspace')}</small>
            <b>{t('biz.title', 'My Business')}</b>
            <span>{t('biz.feature.text', 'Pantry, recipes, real costs and prices, quotations, production and shopping lists: all connected, for your own pastry business.')}</span>
          </span>
          <span className="bz-feature__go">{bizSoon ? t('biz.feature.preview', 'See the preview') : t('biz.feature.open', 'Open')} <i className="isax isax-arrow-right-3 ck-flip" /></span>
        </Link>

        <div className="ck-hub__grid">
          <Link to={all_routes.toolCakeServings} className="ck-tool">
            <span className="ck-tool__art">
              <ShapeIcon shape="round" />
              <ShapeIcon shape="heart" />
              <ShapeIcon shape="hexagon" />
            </span>
            <span className="ck-tool__body">
              <b>{t('tools.cake.title', 'Cake Serving Calculator')}</b>
              <span>{t('tools.cake.card', 'How many guests does my cake serve? Five shapes, three portion sizes, instant answer.')}</span>
            </span>
            <span className="ck-tool__go">
              {!allowed && <i className="isax isax-lock-1" aria-label={t('tools.membersOnly', 'Members only')} />}
              <i className="isax isax-arrow-right-3 ck-flip" />
            </span>
          </Link>

          <Link to={all_routes.toolRecipeScaling} className="ck-tool">
            <span className="ck-tool__art ck-tool__art--soon ck-tool__art--recipe">
              <i className="isax isax-maximize-3" />
            </span>
            <span className="ck-tool__body">
              <b>{t('tools.recipe.title', 'Recipe Scaling Calculator')}</b>
              <span>{t('tools.recipe.card', 'Double a recipe, adapt it to your mould or to the eggs you have: every quantity, ready to weigh.')}</span>
            </span>
            <span className="ck-tool__go">
              {!allowed && <i className="isax isax-lock-1" aria-label={t('tools.membersOnly', 'Members only')} />}
              <i className="isax isax-arrow-right-3 ck-flip" />
            </span>
          </Link>

          <Link to={all_routes.toolGelatin} className="ck-tool">
            <span className="ck-tool__art ck-tool__art--gelatin">
              <GelArt kind="POWDER" />
              <GelArt kind="SHEETS" />
            </span>
            <span className="ck-tool__body">
              <b>{t('tools.gelatin.title', 'Gelatin Converter')}</b>
              <span>{t('tools.gelatin.card', 'Powder, sheets or gelatin mass, any Bloom: the exact weight, water and number of sheets.')}</span>
            </span>
            <span className="ck-tool__go">
              {!allowed && <i className="isax isax-lock-1" aria-label={t('tools.membersOnly', 'Members only')} />}
              <i className="isax isax-arrow-right-3 ck-flip" />
            </span>
          </Link>

          <div className="ck-tool ck-tool--soon" aria-disabled="true">
            <span className="ck-tool__art ck-tool__art--soon"><i className="isax isax-magic-star" /></span>
            <span className="ck-tool__body">
              <b>{t('tools.soonTitle', 'More tools are coming')}</b>
              <span>{t('tools.soonText', 'Recipe scaling, mould conversion, pricing… tell us which one you need first.')}</span>
            </span>
          </div>
        </div>
      </div>
    </LuxuryDashboardLayout>
  );
};

export default ToolsPage;
