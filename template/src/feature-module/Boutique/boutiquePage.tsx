/**
 * The boutique (/boutique): one box per brand, with its logo. A box opens that brand's products;
 * "All products" shows every brand together. No online payment: cash on delivery, or a
 * reservation the brand accepts first. While the admin keeps the boutique on hold, the boxes
 * show "coming soon" and nothing can be ordered.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { all_routes } from '../router/all_routes';
import { useAppSelector } from '../../core/redux/hooks';
import boutiqueService, { ShopBrand } from '../../services/api/boutique.service';
import '../Ebooks/ebooks-library.css';
import './boutique.css';
import { BasketPill } from './basket';

export const brandHref = (slug: string) => all_routes.boutiqueBrand.replace(':brand', slug);

export const BrandMark: React.FC<{ brand: Pick<ShopBrand, 'name' | 'logoUrl'>; className?: string }> = ({ brand, className }) => (
  <span className={`bq-mark${className ? ` ${className}` : ''}`}>
    {brand.logoUrl ? <img src={brand.logoUrl} alt={brand.name} loading="lazy" /> : <b>{brand.name.slice(0, 1)}</b>}
  </span>
);

/** Why the boutique is easy: shown on the boutique pages. */
export const BoutiquePromises: React.FC = () => {
  const { t } = useTranslation();
  return (
    <section className="lib-promises">
      <div className="lib-wrap lib-promises__grid">
        {[
          { icon: 'isax-money', title: t('boutique.p1Title', 'Cash on delivery'), text: t('boutique.p1Text', 'No card needed. You pay when your order arrives.') },
          { icon: 'isax-calendar-tick', title: t('boutique.p2Title', '1 to 5 working days'), text: t('boutique.p2Text', 'Delivered once the brand has confirmed your order.') },
          { icon: 'isax-call', title: t('boutique.p3Title', 'A call to confirm'), text: t('boutique.p3Text', 'The brand calls you to confirm the details.') },
          { icon: 'isax-calendar-tick', title: t('boutique.p4Title', 'Pieces on reservation'), text: t('boutique.p4Text', 'Made-to-order pieces are reserved first, then accepted by the brand.') },
        ].map((p) => (
          <div key={p.title} className="lib-promise">
            <span className="lib-promise__icon"><i className={`isax ${p.icon}`} /></span>
            <div><h4>{p.title}</h4><p>{p.text}</p></div>
          </div>
        ))}
      </div>
    </section>
  );
};

/** Ordering needs no account, but members order faster and follow their orders. */
export const AccountInvite: React.FC = () => {
  const { t } = useTranslation();
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  if (isAuthenticated) return null;
  return (
    <section className="lib-wrap">
      <div className="lib-live">
        <div>
          <p className="lib-kicker">{t('boutique.inviteKicker', 'Free SARALÖWE account')}</p>
          <h2>{t('boutique.inviteTitle', 'Create your account: your details are filled in for you, and you are told when your order is confirmed')}</h2>
        </div>
        <Link to={all_routes.register} className="lib-btn lib-btn--gold lib-btn--lg">
          {t('boutique.inviteCta', 'Create my free account')} <i className="isax isax-arrow-right-3 lib-flip" />
        </Link>
      </div>
    </section>
  );
};

const BoutiquePage: React.FC = () => {
  const { t } = useTranslation();
  const [brands, setBrands] = useState<ShopBrand[]>([]);
  const [onHold, setOnHold] = useState(false);
  const [preview, setPreview] = useState(false);
  const [loading, setLoading] = useState(true);
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    boutiqueService.brands()
      .then((d) => { if (!cancelled) { setBrands(d.brands || []); setOnHold(d.onHold); setPreview(d.preview); } })
      .catch(() => { if (!cancelled) setError(t('boutique.loadError', 'The boutique could not be loaded. Please try again.')); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [t]);

  const closed = onHold && !preview;
  const totalProducts = brands.reduce((n, b) => n + (b.productCount || 0), 0);

  return (
    <div className="lib bq">
      <section className="lib-hero bq-hero">
        <div className="lib-wrap lib-hero__grid">
          <div className="lib-hero__copy">
            <p className="lib-kicker">{t('boutique.kicker', 'The SARALÖWE boutique')}</p>
            <h1>{t('boutique.heroTitle', 'The houses we love, in one boutique.')}</h1>
            <p className="lib-hero__text">
              {t('boutique.heroText', 'Cakes, sweets and baking essentials from the brands we trust. Order in a few taps and pay cash on delivery.')}
            </p>
            <div className="lib-hero__actions">
              {closed ? (
                <span className="bq-soon bq-soon--lg"><i className="isax isax-clock" /> {t('boutique.comingSoon', 'Coming soon')}</span>
              ) : (
                <Link to={brandHref('all')} className="lib-btn lib-btn--gold lib-btn--lg">
                  {t('boutique.allProducts', 'All products')} <i className="isax isax-arrow-right-3 lib-flip" />
                </Link>
              )}
            </div>
            <ul className="lib-hero__stats">
              <li><b>{brands.length || '—'}</b>{t('boutique.statBrands', 'brands')}</li>
              <li><b><i className="isax isax-money" /></b>{t('boutique.statCod', 'cash on delivery')}</li>
              <li><b dir="ltr">1–5</b>{t('boutique.statDays', 'working days')}</li>
            </ul>
          </div>

          <div className="bq-hero__stage" aria-hidden="true">
            <span className="lib-hero__light" />
            <div className="bq-hero__logos">
              {brands.slice(0, 3).map((b, i) => (
                <span key={b.id} className={`bq-hero__logo bq-hero__logo--${i}`}><BrandMark brand={b} /></span>
              ))}
              {brands.length === 0 && !loading && <span className="bq-hero__logo bq-hero__logo--0"><i className="isax isax-shopping-cart" /></span>}
            </div>
            <span className="lib-hero__plinth" />
          </div>
        </div>
      </section>

      <section className="bq-brands-sec">
        <div className="lib-wrap">
          <div className="lib-head">
            <p className="lib-kicker lib-kicker--dark">{t('boutique.brandsKicker2', 'Selected by SARALÖWE')}</p>
            <h2>{t('boutique.brandsTitle2', 'Our partner houses')}</h2>
            <span className="lib-ornament" aria-hidden="true"><i /></span>
          </div>

          {onHold && !loading && !error && (
            <div className="bq-opening">
              <span className="bq-opening__frame" aria-hidden="true" />
              <span className="bq-opening__seal" aria-hidden="true"><i className="isax isax-crown" /></span>
              <p className="bq-opening__kicker">{t('boutique.openingKicker', 'Grand opening')}</p>
              <h3 className="bq-opening__title">{t('boutique.openingTitle', 'The boutique opens its doors very soon')}</h3>
              <p className="bq-opening__text">
                {t('boutique.openingText', 'Our partner houses are preparing their finest pieces for you. Ordering opens here, with cash on delivery, as soon as everything is ready.')}
              </p>
              <span className="bq-opening__line" aria-hidden="true"><span /></span>
              {!isAuthenticated && (
                <Link to={all_routes.register} className="lib-btn lib-btn--gold lib-btn--lg">
                  {t('boutique.openingCta', 'Create my free account to be the first')} <i className="isax isax-arrow-right-3 lib-flip" />
                </Link>
              )}
              {preview && <p className="bq-opening__preview">{t('boutique.previewNote2', 'Preview: you can open the brands because you are an admin or a brand.')}</p>}
            </div>
          )}

          {loading ? (
            <div className="bq-brands">{[0, 1, 2].map((i) => <span key={i} className="bq-brand bq-brand--skel" />)}</div>
          ) : error ? (
            <p className="lib-note">{error}</p>
          ) : brands.length === 0 ? (
            <div className="lib-note"><p>{t('boutique.noBrands', 'Our first brands are arriving soon.')}</p></div>
          ) : (
            <div className="bq-brands">
              {brands.map((b) => {
                const inner = (
                  <>
                    <BrandMark brand={b} className="bq-mark--lg" />
                    <h3>{b.name}</h3>
                    {b.tagline && <p>{b.tagline}</p>}
                    {closed ? (
                      <span className="bq-soon bq-soon--line">{t('boutique.comingSoon', 'Coming soon')}</span>
                    ) : (
                      <span className="bq-brand__count">
                        {t('boutique.productCount', '{{count}} products', { count: b.productCount || 0 })}
                        <i className="isax isax-arrow-right-3 lib-flip" />
                      </span>
                    )}
                  </>
                );
                return closed ? (
                  <div key={b.id} className="bq-brand is-closed">{inner}</div>
                ) : (
                  <Link key={b.id} to={brandHref(b.slug)} className="bq-brand">{inner}</Link>
                );
              })}
            </div>
          )}

          {!closed && totalProducts > 0 && (
            <div className="bq-center">
              <Link to={brandHref('all')} className="lib-btn lib-btn--line lib-btn--lg">
                <i className="isax isax-element-3" /> {t('boutique.seeAll', 'See all products together')}
              </Link>
            </div>
          )}
        </div>
      </section>

      <BoutiquePromises />
      <BasketPill />
      <AccountInvite />
    </div>
  );
};

export default BoutiquePage;
