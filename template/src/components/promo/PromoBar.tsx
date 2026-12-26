import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { all_routes } from '../../feature-module/router/all_routes';
import { usePromo } from './usePromo';
import { useAppSelector } from '../../core/redux/hooks';
import PromoClock from './PromoClock';
import { promoLook, promoTag } from '../../config/promo';
import './promo.css';

/** Pages where the bar must not get in the way (sign-in, checkout, payment result). */
const hidden = (p: string) =>
  /^\/(login|register|forgot-password|reset-password|verify-email)/.test(p) ||
  /checkout|payment|cart/.test(p) ||
  p.startsWith(all_routes.pricingPlan);

/** Sticky bottom bar on public pages: price, countdown and a pulsing button to checkout. */
const PromoBar: React.FC = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { promo, phase, left } = usePromo();
  const { user, isAuthenticated } = useAppSelector((s) => s.auth);
  // Visitors and free students only: premium students, admins and instructors never see the offer bar.
  const premium = user?.subscriptionStatus === 'ACTIVE'
    && (!user?.subscriptionEndDate || new Date(user.subscriptionEndDate).getTime() > Date.now());
  const offerFor = !isAuthenticated || (!!user && user.role === 'STUDENT' && !premium);
  const [small, setSmall] = useState(false);
  // On the home page the big offer hero is already on screen: show the bar once people scroll past it.
  const onHome = pathname === '/' || pathname === all_routes.homeone;
  const [pastHero, setPastHero] = useState(false);
  useEffect(() => {
    if (!onHome) return;
    const onScroll = () => setPastHero(window.scrollY > window.innerHeight * 0.75);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [onHome]);
  if (!offerFor || !promo || hidden(pathname) || (onHome && !pastHero)) return null;
  const look = promoLook(promo.theme);
  const xmas = look === 'christmas';
  const clock = <PromoClock left={left} />;
  const to = `${all_routes.pricingPlan}?offer=${encodeURIComponent(promo.id)}`;

  if (small) {
    return (
      <Link to={to} className={`sl-promobar-pill sl-promobar-pill--${look}`}>
        <span aria-hidden="true">{promo.theme === 'newyear' ? '✨' : xmas ? '🎄' : '⚡'}</span> {promo.price} DH · {clock}
      </Link>
    );
  }

  return (
    <div className={`sl-promobar sl-promobar--${look}`} role="region" aria-label={t('promo.barAria', 'Limited-time offer')}>
      <span className="sl-promobar__tag">{promoTag(t, promo.theme)}</span>
      <span className="sl-promobar__text">
        {phase === 'upcoming'
          ? <>{t('promo.barSoon', 'Starts at midnight:')} <b>{promo.price} DH</b> <s>{promo.was} DH</s></>
          : <>{t('promo.barText', 'Premium for 1 year:')} <b>{promo.price} DH</b> <s>{promo.was} DH</s></>}
      </span>
      <span className="sl-promobar__clock" role="timer">
        <span aria-hidden="true">⏱</span> {clock}
      </span>
      <Link to={to} className="sl-promobar__cta">{phase === 'upcoming' ? t('promo.barSoonCta', 'See it') : t('promo.barCta', 'I want it')}</Link>
      <button type="button" className="sl-promobar__close" onClick={() => setSmall(true)} aria-label={t('promo.minimise', 'Make smaller')}>
        ✕
      </button>
    </div>
  );
};

export default PromoBar;
