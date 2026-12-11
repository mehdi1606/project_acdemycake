/**
 * One product (/boutique/p/:id): its pictures, price and description, and "Add to basket".
 * The visitor can add several products and order them all at once from /boutique/basket
 * (one form, one reference per brand). No account and no online payment.
 */
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { all_routes } from '../router/all_routes';
import boutiqueService, { ShopProduct } from '../../services/api/boutique.service';
import { AccountInvite, BrandMark, brandHref } from './boutiquePage';
import { ModeBadge, formatPrice } from './boutiqueProducts';
import { BasketPill, useBasket } from './basket';
import '../Ebooks/ebooks-library.css';
import './boutique.css';

const BoutiqueProduct: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id = '' } = useParams();
  const basket = useBasket();
  const [p, setP] = useState<ShopProduct | null>(null);
  const [shown, setShown] = useState(0);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);
  const [option, setOption] = useState('');
  const [added, setAdded] = useState(false);
  const [full, setFull] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    boutiqueService.product(id)
      .then((d) => { if (!cancelled) { setP(d); setShown(0); setOption(d.options?.[0]?.label || ''); } })
      .catch(() => { if (!cancelled) navigate(all_routes.boutique, { replace: true }); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id, navigate]);

  if (loading || !p) {
    return <div className="lib bq"><section className="lib-hero bq-hero bq-hero--compact" /><div className="lib-wrap bq-product"><span className="bq-gallery__main bq-card--skel" /></div></div>;
  }

  const reservation = p.mode === 'RESERVATION';
  const options = p.options || [];
  const chosen = options.find((o) => o.label === option);
  const unitPrice = Number(chosen ? chosen.price : p.price);
  const total = unitPrice * qty;
  const addToBasket = (thenOrder: boolean) => {
    const ok = basket.add({
      productId: p.id, name: p.name, option: chosen?.label, unitPrice, qty,
      image: p.images[0], brandName: p.brandName || '', brandSlug: p.brandSlug, mode: p.mode,
    });
    if (!ok) { setFull(true); return; }
    setFull(false);
    if (thenOrder) { navigate(all_routes.boutiqueBasket); return; }
    setAdded(true);
    setQty(1);
  };

  return (
    <div className="lib bq">
      <section className="lib-hero bq-hero bq-hero--thin">
        <div className="lib-wrap">
          <p className="lib-kicker bq-crumbs">
            <Link to={all_routes.boutique} className="bq-back">{t('boutique.kicker', 'The SARALÖWE boutique')}</Link>
            <i className="isax isax-arrow-right-3 lib-flip" />
            <Link to={brandHref(p.brandSlug || 'all')} className="bq-back">{p.brandName}</Link>
          </p>
        </div>
      </section>

      <section className="lib-wrap bq-product">
        <div className="bq-gallery">
          <div className="bq-gallery__main">
            {p.images[shown] ? <img src={p.images[shown]} alt={p.name} /> : <i className="isax isax-gallery-add" />}
          </div>
          {p.images.length > 1 && (
            <div className="bq-gallery__thumbs">
              {p.images.map((src, i) => (
                <button key={src + i} type="button" className={i === shown ? 'is-on' : ''} onClick={() => setShown(i)}
                        aria-label={t('boutique.picture', 'Picture {{n}}', { n: i + 1 })}>
                  <img src={src} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bq-info">
          <Link to={brandHref(p.brandSlug || 'all')} className="bq-info__brand">
            <BrandMark brand={{ name: p.brandName || '', logoUrl: p.brandLogo }} className="bq-mark--xs" /> {p.brandName}
          </Link>
          <h1>{p.name}</h1>
          {p.reference && <p className="bq-info__ref">{t('boutique.reference', 'Reference')}: {p.reference}</p>}
          <div className="bq-info__price">
            <span className="lib-price lib-price--lg">{formatPrice(unitPrice)}<small>DH</small></span>
            <ModeBadge mode={p.mode} />
          </div>
          {options.length > 0 && (
            <div className="bq-options" role="radiogroup" aria-label={t('boutique.chooseOption', 'Choose an option')}>
              <span className="bq-options__title">{t('boutique.chooseOption', 'Choose an option')}</span>
              <div className="bq-options__list">
                {options.map((o) => (
                  <button key={o.label} type="button" role="radio" aria-checked={o.label === option}
                          className={`bq-option${o.label === option ? ' is-on' : ''}`} onClick={() => setOption(o.label)}>
                    <b dir="auto">{o.label}</b>
                    <span>{formatPrice(o.price)} DH</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="bq-info__desc">{p.description}</p>

          <div className="bq-form bq-buy">
            <p className="bq-form__lead">
              {reservation
                ? t('boutique.formResvLead', 'The brand calls you to accept your reservation, then delivers it within 1 to 5 working days. You pay on delivery.')
                : t('boutique.formLead', 'The brand calls you to confirm, then delivers within 1 to 5 working days. You pay on delivery.')}
            </p>

            <div className="bq-qty">
              <span>{t('boutique.quantity', 'Quantity')}</span>
              <div className="bq-qty__ctrl">
                <button type="button" onClick={() => setQty(Math.max(1, qty - 1))} aria-label={t('boutique.less', 'Less')} disabled={qty <= 1}>−</button>
                <b aria-live="polite">{qty}</b>
                <button type="button" onClick={() => setQty(Math.min(20, qty + 1))} aria-label={t('boutique.more', 'More')} disabled={qty >= 20}>+</button>
              </div>
            </div>

            <div className="bq-total">
              <span>{t('boutique.subtotal', 'Price')}</span>
              <span className="lib-price">{formatPrice(total)}<small>DH</small></span>
            </div>

            <div className="bq-buy__actions">
              <button type="button" className="lib-btn lib-btn--gold lib-btn--lg" onClick={() => addToBasket(false)}>
                <i className="isax isax-bag-2" /> {t('boutique.basket.add', 'Add to basket')}
              </button>
              <button type="button" className="lib-btn lib-btn--line lib-btn--lg" onClick={() => addToBasket(true)}>
                {reservation ? t('boutique.basket.reserveNow', 'Reserve now') : t('boutique.basket.orderNow', 'Order now')}
              </button>
            </div>

            {full && <p className="bq-err" role="alert">{t('boutique.basket.full', 'Your basket is full (20 products). Order these first.')}</p>}
            {added && (
              <div className="bq-added" role="status">
                <span><i className="isax isax-tick-circle" /> {t('boutique.basket.added', 'Added to your basket.')}</span>
                <span className="bq-added__links">
                  <Link to={brandHref(p.brandSlug || 'all')} className="lib-link">{t('boutique.keepShopping', 'Keep shopping')}</Link>
                  <Link to={all_routes.boutiqueBasket} className="lib-btn lib-btn--gold">
                    {t('boutique.basket.see', 'See my basket ({{n}})', { n: basket.count })}
                  </Link>
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      <BasketPill />
      <AccountInvite />
    </div>
  );
};

export default BoutiqueProduct;
