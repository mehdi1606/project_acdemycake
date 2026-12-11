/**
 * The boutique basket (/boutique/basket): every product the visitor added, one delivery form,
 * one click. The server makes one order per brand and sale mode (a reservation is accepted by
 * the brand on its own), so a basket of one brand's products is a single order and reference.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { all_routes } from '../router/all_routes';
import { useAppSelector } from '../../core/redux/hooks';
import { extractApiError } from '../../services/api/error.utils';
import boutiqueService, { CheckoutResult } from '../../services/api/boutique.service';
import { AccountInvite, brandHref } from './boutiquePage';
import { ModeBadge, formatPrice } from './boutiqueProducts';
import { MAX_LINE_QTY, useBasket } from './basket';
import '../Ebooks/ebooks-library.css';
import './boutique.css';

const BoutiqueBasket: React.FC = () => {
  const { t } = useTranslation();
  const { user, isAuthenticated } = useAppSelector((s) => s.auth);
  const { lines, setQty, remove, clear, total } = useBasket();
  const [form, setForm] = useState({ name: '', phone: '', city: '', address: '', note: '' });
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<CheckoutResult[] | null>(null);

  useEffect(() => {
    if (user) setForm((f) => ({ ...f, name: f.name || user.fullName || '', phone: f.phone || user.phone || '' }));
  }, [user]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const anyReservation = lines.some((l) => l.mode === 'RESERVATION');
  const brands = new Set(lines.map((l) => l.brandName)).size;
  const split = brands > 1 || (anyReservation && lines.some((l) => l.mode === 'COD'));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (form.phone.replace(/[^0-9]/g, '').length < 9) { setErr(t('boutique.errPhone', 'Check your phone number.')); return; }
    setSending(true);
    try {
      const r = await boutiqueService.checkout({
        items: lines.map((l) => ({ productId: l.productId, quantity: l.qty, option: l.option })),
        ...form,
      });
      setDone(r);
      clear();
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
            <span>{t('boutique.basket.title', 'My basket')}</span>
          </p>
        </div>
      </section>

      <section className="lib-wrap bq-basket">
        {done ? (
          <div className="bq-done" role="status">
            <span className="bq-done__icon"><i className="isax isax-tick-circle" /></span>
            <h2>{t('boutique.basket.doneTitle', 'Order received')}</h2>
            {done.map((o) => (
              <p key={o.ref} className="bq-done__ref">
                {o.brandName} · {o.mode === 'RESERVATION' ? t('boutique.modeReservation', 'On reservation') : t('boutique.modeCod', 'Cash on delivery')}
                {' · '}{formatPrice(o.total)} DH — {t('boutique.yourRef', 'Your reference')}: <b>{o.ref}</b>
              </p>
            ))}
            <p>
              {done.some((o) => o.mode === 'RESERVATION')
                ? t('boutique.basket.doneResvText', 'The brand will call you to confirm. A reservation is accepted by the brand first. Everything is delivered within 1 to 5 working days and paid on delivery.')
                : t('boutique.basket.doneText', 'The brand will call you to confirm. Your order is then delivered within 1 to 5 working days, and you pay on delivery.')}
            </p>
            <div className="bq-done__actions">
              <Link to={all_routes.boutique} className="lib-btn lib-btn--line">{t('boutique.keepShopping', 'Keep shopping')}</Link>
              {!isAuthenticated && (
                <Link to={all_routes.register} className="lib-btn lib-btn--gold">{t('boutique.inviteCta', 'Create my free account')}</Link>
              )}
            </div>
          </div>
        ) : lines.length === 0 ? (
          <div className="bq-done bq-basket__empty">
            <span className="bq-done__icon"><i className="isax isax-bag-2" /></span>
            <h2>{t('boutique.basket.empty', 'Your basket is empty')}</h2>
            <p>{t('boutique.basket.emptyText', 'Add products from the boutique, then order them all at once here.')}</p>
            <div className="bq-done__actions">
              <Link to={all_routes.boutique} className="lib-btn lib-btn--gold">{t('boutique.basket.toBoutique', 'Go to the boutique')}</Link>
            </div>
          </div>
        ) : (
          <div className="bq-basket__grid">
            <div className="bq-basket__lines">
              <h1>{t('boutique.basket.title', 'My basket')}</h1>
              {lines.map((l) => (
                <article key={l.key} className="bq-line">
                  <Link to={all_routes.boutiqueProduct.replace(':id', l.productId)} className="bq-line__img">
                    {l.image ? <img src={l.image} alt="" loading="lazy" /> : <i className="isax isax-gallery" />}
                  </Link>
                  <div className="bq-line__info">
                    <Link to={brandHref(l.brandSlug || 'all')} className="bq-line__brand">{l.brandName}</Link>
                    <Link to={all_routes.boutiqueProduct.replace(':id', l.productId)} className="bq-line__name">{l.name}</Link>
                    {l.option && <span className="bq-line__option" dir="auto">{l.option}</span>}
                    <ModeBadge mode={l.mode} />
                  </div>
                  <div className="bq-line__side">
                    <div className="bq-qty__ctrl">
                      <button type="button" onClick={() => setQty(l.key, l.qty - 1)} aria-label={t('boutique.less', 'Less')} disabled={l.qty <= 1}>−</button>
                      <b aria-live="polite">{l.qty}</b>
                      <button type="button" onClick={() => setQty(l.key, l.qty + 1)} aria-label={t('boutique.more', 'More')} disabled={l.qty >= MAX_LINE_QTY}>+</button>
                    </div>
                    <span className="lib-price">{formatPrice(l.unitPrice * l.qty)}<small>DH</small></span>
                    <button type="button" className="bq-line__remove" onClick={() => remove(l.key)}>
                      <i className="isax isax-trash" /> {t('boutique.basket.remove', 'Remove')}
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <form className="bq-form" onSubmit={submit}>
              <h2>{t('boutique.basket.formTitle', 'Delivery, pay on delivery')}</h2>
              <p className="bq-form__lead">
                {t('boutique.formLead', 'The brand calls you to confirm, then delivers within 1 to 5 working days. You pay on delivery.')}
              </p>
              {split && (
                <p className="bq-form__hint">
                  {t('boutique.basket.split', 'Products from different brands, or on reservation, get their own order reference. You fill in this form only once.')}
                </p>
              )}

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
                {sending ? t('boutique.sending', 'Sending…') : t('boutique.submit', 'Confirm my order')}
              </button>
              {!isAuthenticated && (
                <p className="bq-form__hint">
                  {t('boutique.noAccountNeeded', 'No account needed.')}{' '}
                  <Link to={all_routes.register} className="lib-link">{t('boutique.hintAccount', 'With a free account, your details are filled in and you are told when your order is confirmed.')}</Link>
                </p>
              )}
            </form>
          </div>
        )}
      </section>

      <AccountInvite />
    </div>
  );
};

export default BoutiqueBasket;
