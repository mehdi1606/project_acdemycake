import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { all_routes } from '../feature-module/router/all_routes';
import { coffretService } from '../services/api/coffret.service';
import './coffret-promo.css';

const IMG = `${process.env.PUBLIC_URL}/assets/img/coffret`;

/** Student dashboard: the New Year box is available, while the admin keeps the orders open. */
const CoffretPromo: React.FC = () => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    coffretService.info().then((i) => { if (alive) setOpen(i.open); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  if (!open) return null;
  return (
    <Link to={all_routes.nouvelAn} className="cfp">
      <span className="cfp__img"><img src={`${IMG}/box-1-sm.webp`} alt="" loading="lazy" /></span>
      <span className="cfp__body">
        <span className="cfp__kicker">{t('coffret.promoKicker', 'Available now · Maison SARALÖWE')}</span>
        <strong className="cfp__title">{t('coffret.promoTitle', 'The New Year Box')}</strong>
        <span className="cfp__text">{t('coffret.contents', 'Cake for 10 · Gingerbread XL · 6 Madeleines')} · 450 {t('coffret.dh', 'DH')}</span>
      </span>
      <span className="cfp__cta">{t('coffret.promoCta', 'See and order')} <i className="isax isax-arrow-right-3" /></span>
    </Link>
  );
};

export default CoffretPromo;
