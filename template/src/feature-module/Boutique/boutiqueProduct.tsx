/**
 * One product (/boutique/p/:id): its pictures, price and description, and the order form.
 * No account and no online payment: name, phone, city and address, then the brand calls back.
 * Cash-on-delivery products are delivered 1 to 5 working days after the call; reservations are
 * accepted (or refused) by the brand first.
 */
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { all_routes } from '../router/all_routes';
import { useAppSelector } from '../../core/redux/hooks';
import { extractApiError } from '../../services/api/error.utils';
import boutiqueService, { ShopProduct } from '../../services/api/boutique.service';
import { AccountInvite, BrandMark, brandHref } from './boutiquePage';
import { ModeBadge, formatPrice } from './boutiqueProducts';
import '../Ebooks/ebooks-library.css';
import './boutique.css';

const BoutiqueProduct: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id = '' } = useParams();
  const { user, isAuthenticated } = useAppSelector((s) => s.auth);
  const [p, setP] = useState<ShopProduct | null>(null);
  const [shown, setShown] = useState(0);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);
  const [option, setOption] = useState('');
  const [form, setForm] = useState({ name: '', phone: '', city: '', address: '', note: '' });
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<{ ref: string; reservation: boolean } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    boutiqueService.product(id)
      .then((d) => { if (!cancelled) { setP(d); setShown(0); setOption(d.options?.[0]?.label || ''); } })
      .catch(() => { if (!cancelled) navigate(all_routes.boutique, { replace: true }); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id, navigate]);

  useEffect(() => {
    if (user) setForm((f) => ({ ...f, name: f.name || user.fullName || '', phone: f.phone || user.phone || '' }));
  }, [user]);

  if (loading || !p) {
    return <div className="lib bq"><section className="lib-hero bq-hero bq-hero--compact" /><div className="lib-wrap bq-product"><span className="bq-gallery__main bq-card--skel" /></div></div>;
  }

  const reservation = p.mode === 'RESERVATION';
  const options = p.options || [];
  const chosen = options.find((o) => o.label === option);
  const unitPrice = Number(chosen ? chosen.price : p.price);
  const total = unitPrice * qty;
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (form.phone.replace(/[^0-9]/g, '').length < 9) { setErr(t('boutique.errPhone', 'Check your phone number.')); return; }
    setSending(true);
    try {
      const r = await boutiqueService.order({ productId: p.id, quantity: qty, ...form, option: chosen?.label });
      setDone({ ref: r.ref, reservation: r.mode === 'RESERVATION' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (ex) {
      setErr(extractApiError(ex));
    } finally {
      setSending(false);
    }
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
          {options.length > 0 && !done && (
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

          {done ? (
            <div className="bq-done" role="status">
              <span className="bq-done__icon"><i className="isax isax-tick-circle" /></span>
              <h2>{done.reservation ? t('boutique.doneResvTitle', 'Reservation received') : t('boutique.doneTitle', 'Order received')}</h2>
              <p className="bq-done__ref">{t('boutique.yourRef', 'Your reference')}: <b>{done.ref}</b></p>
              <p>
                {done.reservation
                  ? t('boutique.doneResvText', '{{brand}} will call you to accept your reservation. Once accepted, it is delivered within 1 to 5 working days and paid on delivery.', { brand: p.brandName })
                  : t('boutique.doneText', '{{brand}} will call you to confirm. Your order is then delivered within 1 to 5 working days, and you pay on delivery.', { brand: p.brandName })}
              </p>
              <div className="bq-done__actions">
                <Link to={brandHref(p.brandSlug || 'all')} className="lib-btn lib-btn--line">{t('boutique.keepShopping', 'Keep shopping')}</Link>
                {!isAuthenticated && (
                  <Link to={all_routes.register} className="lib-btn lib-btn--gold">{t('boutique.inviteCta', 'Create my free account')}</Link>
                )}
              </div>
            </div>
          ) : (
            <form className="bq-form" onSubmit={submit}>
              <h2>{reservation ? t('boutique.formResvTitle', 'Reserve this piece') : t('boutique.formTitle', 'Order, pay on delivery')}</h2>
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

              <div className="bq-fields">
                <label><span>{t('boutique.fName', 'Full name')}</span>
                  <input required minLength={2} maxLength={120} value={form.name} onChange={set('name')} autoComplete="name" /></label>
                <label><span>{t('boutique.fPhone', 'Phone')}</span>
                  <input required type="tel" inputMode="tel" maxLength={20} value={form.phone} onChange={set('phone')} autoComplete="tel" placeholder="06 12 34 56 78" dir="ltr" /></label>
                <label><span>{t('boutique.fCity', 'City')}</span>
                  <input required minLength={2} maxLength={80} value={form.city} onChange={set('city')} autoComplete="address-level2" /></label>
                <label className="bq-fields__wide"><span>{t('boutique.fAddress', 'Delivery address')}</span>
                  <input required minLength={5} maxLength={400} value={form.address} onChange={set('address')} autoComplete="street-address" /></label>
                <label className="bq-fields__wide"><span>{t('boutique.fNote', 'Note for the brand (optional)')}</span>
                  <textarea rows={2} maxLength={600} value={form.note} onChange={set('note')} /></label>
              </div>

              <div className="bq-total">
                <span>{t('boutique.total', 'Total to pay on delivery')}</span>
                <span className="lib-price">{formatPrice(total)}<small>DH</small></span>
              </div>

              {err && <p className="bq-err" role="alert">{err}</p>}
              <button type="submit" className="lib-btn lib-btn--gold lib-btn--lg bq-submit" disabled={sending}>
                {sending ? t('boutique.sending', 'Sending…') : reservation ? t('boutique.submitResv', 'Reserve') : t('boutique.submit', 'Confirm my order')}
              </button>
              {!isAuthenticated && (
                <p className="bq-form__hint">
                  {t('boutique.noAccountNeeded', 'No account needed.')}{' '}
                  <Link to={all_routes.register} className="lib-link">{t('boutique.hintAccount', 'With a free account, your details are filled in and you are told when your order is confirmed.')}</Link>
                </p>
              )}
            </form>
          )}
        </div>
      </section>

      <AccountInvite />
    </div>
  );
};

export default BoutiqueProduct;
