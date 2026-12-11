/**
 * Products of one brand (/boutique/:brand), or of every brand (/boutique/all).
 * The filter bar switches between brands; a search narrows the list.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { all_routes } from '../router/all_routes';
import boutiqueService, { ShopBrand, ShopProduct } from '../../services/api/boutique.service';
import { AccountInvite, BoutiquePromises, BrandMark, brandHref } from './boutiquePage';
import '../Ebooks/ebooks-library.css';
import './boutique.css';
import { BasketPill } from './basket';

export const productHref = (id: string) => all_routes.boutiqueProduct.replace(':id', id);

export const formatPrice = (n: number) =>
  Number(n).toLocaleString('fr-MA', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });

export const ModeBadge: React.FC<{ mode: ShopProduct['mode'] }> = ({ mode }) => {
  const { t } = useTranslation();
  return mode === 'RESERVATION'
    ? <span className="bq-mode bq-mode--resv"><i className="isax isax-calendar-tick" /> {t('boutique.modeReservation', 'On reservation')}</span>
    : <span className="bq-mode"><i className="isax isax-money" /> {t('boutique.modeCod', 'Cash on delivery')}</span>;
};

export const ProductCard: React.FC<{ p: ShopProduct; showBrand?: boolean }> = ({ p, showBrand }) => {
  const { t } = useTranslation();
  return (
    <Link to={productHref(p.id)} className="bq-card">
      <span className="bq-card__img">
        {p.images[0] ? <img src={p.images[0]} alt={p.name} loading="lazy" /> : <i className="isax isax-gallery-add" />}
        <ModeBadge mode={p.mode} />
      </span>
      <span className="bq-card__body">
        {showBrand && p.brandName && <span className="bq-card__brand">{p.brandName}</span>}
        <h3>{p.name}</h3>
        <span className="bq-card__foot">
          <span className="lib-price">
            {p.options && p.options.length > 0 && <small className="bq-from">{t('boutique.from', 'From')}</small>}
            {formatPrice(p.price)}<small>DH</small>
          </span>
          <span className="bq-card__cta">
            {p.mode === 'RESERVATION' ? t('boutique.reserve', 'Reserve') : t('boutique.order', 'Order')}
            <i className="isax isax-arrow-right-3 lib-flip" />
          </span>
        </span>
      </span>
    </Link>
  );
};

const BoutiqueProducts: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { brand: slug = 'all' } = useParams();
  const [brands, setBrands] = useState<ShopBrand[]>([]);
  const [brand, setBrand] = useState<ShopBrand | null>(null);
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [onHold, setOnHold] = useState(false);
  const [preview, setPreview] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    boutiqueService.brands().then((d) => { setBrands(d.brands || []); setPreview(d.preview); }).catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    boutiqueService.products(slug)
      .then((d) => { if (!cancelled) { setProducts(d.products || []); setBrand(d.brand); setOnHold(d.onHold); } })
      .catch((e) => {
        if (cancelled) return;
        if (e?.response?.status === 404) navigate(all_routes.boutique, { replace: true });
        else setError(t('boutique.loadError', 'The boutique could not be loaded. Please try again.'));
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [slug, navigate, t]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) => `${p.name} ${p.reference || ''} ${p.description} ${p.brandName || ''}`.toLowerCase().includes(q));
  }, [products, query]);

  const closed = onHold && !preview;
  const isAll = !brand;

  return (
    <div className="lib bq">
      <section className="lib-hero bq-hero bq-hero--compact">
        <div className="lib-wrap bq-hero__brand">
          {brand ? <BrandMark brand={brand} className="bq-mark--hero" /> : <span className="bq-mark bq-mark--hero"><i className="isax isax-shopping-cart" /></span>}
          <div>
            <p className="lib-kicker">
              <Link to={all_routes.boutique} className="bq-back"><i className="isax isax-arrow-left-2 lib-flip" /> {t('boutique.kicker', 'The SARALÖWE boutique')}</Link>
            </p>
            <h1>{brand ? brand.name : t('boutique.allProducts', 'All products')}</h1>
            <p className="lib-hero__text">
              {brand?.tagline || (isAll ? t('boutique.allText', 'Every brand of the boutique, together.') : '')}
            </p>
          </div>
        </div>
      </section>

      <section className="bq-shop">
        <div className="lib-wrap">
          <div className="bq-filters">
            <nav className="bq-chips" aria-label={t('boutique.filterBrands', 'Filter by brand')}>
              <Link to={brandHref('all')} className={`bq-chip${isAll ? ' is-on' : ''}`}>
                <i className="isax isax-element-3" /> {t('boutique.filterAll', 'All products')}
              </Link>
              {brands.map((b) => (
                <Link key={b.id} to={brandHref(b.slug)} className={`bq-chip${brand?.id === b.id ? ' is-on' : ''}`}>
                  <BrandMark brand={b} className="bq-mark--xs" /> {b.name}
                </Link>
              ))}
            </nav>
            {products.length > 3 && (
              <label className="lib-search bq-search">
                <i className="isax isax-search-normal-1" aria-hidden="true" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('boutique.search', 'Search a product…')} />
              </label>
            )}
          </div>

          {preview && onHold && <p className="bq-preview">{t('boutique.previewNote', 'The boutique is on hold: only admins and brands see the products.')}</p>}

          {loading ? (
            <div className="bq-grid">{[0, 1, 2, 3].map((i) => <span key={i} className="bq-card bq-card--skel" />)}</div>
          ) : error ? (
            <p className="lib-note">{error}</p>
          ) : closed ? (
            <div className="bq-soon-box">
              <span className="bq-soon bq-soon--lg"><i className="isax isax-clock" /> {t('boutique.comingSoon', 'Coming soon')}</span>
              <p>{t('boutique.soonText', 'Our brands are setting up their products. Come back very soon.')}</p>
            </div>
          ) : visible.length === 0 ? (
            <div className="lib-note">
              <p>{products.length === 0 ? t('boutique.noProducts', 'No products here yet.') : t('boutique.noMatch', 'No product matches your search.')}</p>
              {products.length > 0 && <button type="button" className="lib-btn lib-btn--line" onClick={() => setQuery('')}>{t('boutique.clearSearch', 'Show all')}</button>}
            </div>
          ) : (
            <div className="bq-grid">
              {visible.map((p) => <ProductCard key={p.id} p={p} showBrand={isAll} />)}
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

export default BoutiqueProducts;
