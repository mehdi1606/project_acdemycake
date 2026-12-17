/**
 * The running offer, told to every signed-in student WITHOUT a membership, inside the platform:
 *  - a banner at the top of every dashboard page (can be hidden for the day);
 *  - a pop-up once a day, a moment after the page settles, never on top of another dialog
 *    and never on the player, a quiz or the payment pages.
 * Members, instructors, admins and brands never see it. The price shown and charged comes
 * from the server (see config/promo.ts).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../../core/redux/hooks';
import { claimPopupSlot } from '../../core/common/popupGate';
import { all_routes } from '../../feature-module/router/all_routes';
import { promoDate, promoDiscountPercent, promoLastDay, Promo } from '../../config/promo';
import { usePromo } from './usePromo';
import PromoClock from './PromoClock';
import './member-offer.css';

const today = () => new Date().toISOString().slice(0, 10);
const quietPage = (p: string) => /course-watch|quiz|checkout|payment|\/cart|ebooks\/[^/]+\/read|live-room|\/lives\/[^/]+$/i.test(p);
const offerLink = (p: Promo) => `${all_routes.pricingPlan}?offer=${encodeURIComponent(p.id)}`;

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return '1'; } };
const write = (k: string) => { try { localStorage.setItem(k, '1'); } catch { /* storage blocked */ } };

const MemberOfferPrompt: React.FC = () => {
  const { t, i18n } = useTranslation();
  const ar = (i18n.language || '').startsWith('ar');
  const { pathname } = useLocation();
  const { user, isAuthenticated } = useAppSelector((s) => s.auth);
  const { promo, phase, left } = usePromo();
  const free = isAuthenticated && !!user && user.role === 'STUDENT' && user.subscriptionStatus !== 'ACTIVE';
  const live = !!promo && phase === 'live' && !promo.preview && promo.theme === 'newyear';
  const key = (what: string) => (user && promo ? `sl_offer_${what}_${promo.id}_${user.id}_${today()}` : '');

  const [barHidden, setBarHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const ctaRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => { if (promo && user) setBarHidden(!!read(key('bar'))); }, [promo?.id, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pop-up: once a day.
  useEffect(() => {
    if (!free || !live || !promo || quietPage(pathname) || read(key('popup'))) return undefined;
    let timer: number;
    const dialogOpen = () => !!document.querySelector('.modal.show, [role="dialog"], [aria-modal="true"]');
    const tryOpen = () => {
      if (dialogOpen()) timer = window.setTimeout(tryOpen, 2000);
      else if (claimPopupSlot(`offer_${promo.id}`)) setOpen(true);
    };
    timer = window.setTimeout(tryOpen, 1800);
    return () => window.clearTimeout(timer);
  }, [free, live, promo?.id, pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = useCallback(() => { write(key('popup')); setOpen(false); }, [promo?.id, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return undefined;
    ctaRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, close]);

  if (!free || !live || !promo) return null;

  const off = promoDiscountPercent(promo);
  const until = promoLastDay(promo, ar);
  const next = promo.nextPrice && promo.nextPriceAt ? promo.nextPrice : null;
  const save = (next ?? promo.was) - promo.price;
  const clock = <PromoClock left={left} />;
  const dh = t('promo.member.dh', 'DH');

  const bar = !barHidden && (
    <div className="sl-mo-bar" role="region" aria-label={t('promo.ny.tag', 'New Year offer')}>
      <span className="sl-mo-bar__tag">{t('promo.ny.tag', 'New Year offer')} · −{off}%</span>
      <span className="sl-mo-bar__text">
        {t('promo.member.bar', 'Premium for 1 year: {{price}} DH instead of {{was}} DH, until {{date}}', { price: promo.price, was: promo.was, date: until })}
      </span>
      <span className="sl-mo-bar__clock" role="timer">⏱ {clock}</span>
      <Link to={offerLink(promo)} className="sl-mo-bar__cta">{t('promo.member.cta', 'Get Premium')}</Link>
      <button type="button" className="sl-mo-bar__close" aria-label={t('promo.member.hideToday', 'Hide for today')}
              onClick={() => { write(key('bar')); setBarHidden(true); }}>✕</button>
    </div>
  );

  const popup = open && createPortal(
    <div className="sl-mo-overlay" onClick={close}>
      <div className="sl-mo" role="dialog" aria-modal="true" aria-labelledby="sl-mo-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="sl-mo__close" onClick={close} aria-label={t('common.close', 'Close')}>✕</button>
        <span className="sl-mo__spark sl-mo__spark--1" aria-hidden="true">✦</span>
        <span className="sl-mo__spark sl-mo__spark--2" aria-hidden="true">✦</span>
        <div className="sl-mo__brand">SARALÖWE<small>ACADEMY</small></div>
        <span className="sl-mo__pill">{t('promo.ny.tag', 'New Year offer')}</span>
        <h2 id="sl-mo-title" className="sl-mo__title">{t('promo.ny.big1', 'The launch')} {t('promo.ny.big2', 'is ending')}</h2>
        <p className="sl-mo__lead">{t('promo.member.lead', 'Join the Academy at the best price, before the 2027 increase.')}</p>

        <div className="sl-mo__arch">
          <span className="sl-mo__arch-kicker">{t('promo.member.kicker', 'Exceptional discount')}</span>
          <span className="sl-mo__off">−{off}%</span>
          <s className="sl-mo__was">{promo.was} {dh}</s>
          <span className="sl-mo__now">{promo.price} <small>{t('promo.member.perYear', 'DH / year')}</small></span>
          <span className="sl-mo__full">{t('promo.member.full', 'Full access to the platform')}</span>
        </div>

        <p className="sl-mo__until">{t('promo.member.until', 'Until {{date}} only', { date: until })} · <span role="timer">{clock}</span></p>

        {next && promo.nextPriceAt && (
          <div className="sl-mo__compare">
            <div className="sl-mo__box sl-mo__box--now">
              <small>{t('promo.member.now', 'Now')}</small>
              <b>{promo.price} {dh}</b>
            </div>
            <div className="sl-mo__box">
              <small>{t('promo.member.from', 'From {{date}}', { date: promoDate(promo.nextPriceAt, ar, true) })}</small>
              <b>{next} {dh}</b>
            </div>
          </div>
        )}
        <p className="sl-mo__save">{t('promo.member.save', 'You save {{amount}} DH', { amount: save })}</p>

        <Link ref={ctaRef} to={offerLink(promo)} className="sl-mo__cta" onClick={close}>
          {t('promo.member.popupCta', 'Get Premium for {{price}} DH', { price: promo.price })}
        </Link>
        <p className="sl-mo__note">{t('promo.member.noCode', 'No code needed: the offer price is applied automatically.')}</p>
        <button type="button" className="sl-mo__later" onClick={close}>{t('promo.member.later', 'Maybe later')}</button>
      </div>
    </div>,
    document.body,
  );

  return <>{bar}{popup}</>;
};

export default MemberOfferPrompt;
