import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../../i18n/LanguageSwitcher';
import { useAppSelector } from '../../core/redux/hooks';
import { all_routes } from '../router/all_routes';
import { extractApiError } from '../../services/api/error.utils';
import {
  coffretService, CoffretForm, COFFRET_WHATSAPP, COFFRET_WHATSAPP_DISPLAY,
} from '../../services/api/coffret.service';
import './nouvelan.css';

const IMG = `${process.env.PUBLIC_URL}/assets/img/coffret`;
const LOGO = `${process.env.PUBLIC_URL}/assets/img/Logos/Logo Saralowe Academy-12.svg`;
const PRICE = 450;
const MAX_QTY = 10;

const todayIso = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};
const inDaysIso = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

/** The New Year box: the film, what is inside, and the order request form (/nouvelan). */
const NouvelAn: React.FC = () => {
  const { t, i18n } = useTranslation();
  const rtl = (i18n.language || '').startsWith('ar');
  const user = useAppSelector((s) => s.auth.user);
  const [open, setOpen] = useState<boolean | null>(null);
  const [form, setForm] = useState<CoffretForm>({
    name: '', phone: '', city: '', deliveryMode: 'DELIVERY', address: '', wantedDate: '', quantity: 1, note: '',
  });
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ ref: string; total: number } | null>(null);
  const [muted, setMuted] = useState(true);
  const video = useRef<HTMLVideoElement>(null);
  const formRef = useRef<HTMLElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  // Phone: a "Order · 450 DH" bar sticks to the bottom once the hero buttons are scrolled past,
  // and hides again when the form itself is on screen.
  const [heroOut, setHeroOut] = useState(false);
  const [formIn, setFormIn] = useState(false);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const a = actionsRef.current;
    const f = formRef.current;
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.target === a) setHeroOut(!e.isIntersecting && e.boundingClientRect.top < 0);
      if (e.target === f) setFormIn(e.isIntersecting);
    }), { threshold: 0 });
    if (a) io.observe(a);
    if (f) io.observe(f);
    return () => io.disconnect();
  }, [open, done]);

  useEffect(() => {
    document.title = 'Le Coffret du Nouvel An · Maison SARALÖWE';
    coffretService.info().then((i) => setOpen(i.open)).catch(() => setOpen(true));
  }, []);

  // A signed-in member gets their name and phone filled in (strings as deps: no loop on a new user object).
  const userName = user?.fullName || '';
  const userPhone = user?.phone || '';
  useEffect(() => {
    if (!userName && !userPhone) return;
    setForm((f) => (f.name || f.phone ? f : { ...f, name: userName, phone: userPhone }));
  }, [userName, userPhone]);

  const total = useMemo(() => PRICE * (form.quantity || 1), [form.quantity]);
  const set = <K extends keyof CoffretForm>(k: K, v: CoffretForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  const toForm = () => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const toggleSound = () => {
    const v = video.current;
    if (!v) return;
    v.muted = !v.muted;
    if (!v.muted) { v.currentTime = 0; v.play().catch(() => undefined); }
    setMuted(v.muted);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (form.name.trim().length < 2) return setErr(t('coffret.errName', 'Please enter your name.'));
    if (form.phone.replace(/[^0-9]/g, '').length < 9) return setErr(t('coffret.errPhone', 'Please check your phone number.'));
    if (form.city.trim().length < 2) return setErr(t('coffret.errCity', 'Please enter your city.'));
    if (form.deliveryMode === 'DELIVERY' && form.address.trim().length < 5) {
      return setErr(t('coffret.errAddress', 'Please enter the delivery address.'));
    }
    setSending(true);
    try {
      setDone(await coffretService.order(form));
      setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } catch (ex) {
      setErr(extractApiError(ex));
    } finally {
      setSending(false);
    }
  };

  const waText = done
    ? t('coffret.waMsg', 'Hello Maison SARALÖWE, I just requested the New Year box. My reference: {{ref}}', { ref: done.ref })
    : t('coffret.waAsk', 'Hello Maison SARALÖWE, I have a question about the New Year box.');
  const waLink = `https://wa.me/${COFFRET_WHATSAPP}?text=${encodeURIComponent(waText)}`;

  const items = [
    { img: 'cake.webp', title: t('coffret.cake', 'The Cake'), sub: t('coffret.cakeSub', 'For 10 people'),
      text: t('coffret.cakeText', 'Piped by hand in cream and ruby red, with green bows and pearls, and “2027” written on top.') },
    { img: 'gingerbread.webp', title: t('coffret.ginger', 'The Gingerbread XL'), sub: t('coffret.gingerSub', 'Decorated by hand'),
      text: t('coffret.gingerText', 'A large flower-shaped gingerbread, lace border, red bow and the new year in relief.') },
    { img: 'madeleines.webp', title: t('coffret.madeleines', 'The 6 Madeleines'), sub: t('coffret.madeleinesSub', 'The festive bag'),
      text: t('coffret.madeleinesText', 'Six red madeleines in a clear bag, tied with the SARALÖWE ribbon.') },
  ];

  return (
    <div className="ny" dir={rtl ? 'rtl' : 'ltr'}>
      {/* ── Top bar ── */}
      <header className="ny-top">
        <Link to={all_routes.homeone} className="ny-top__brand" aria-label="SARALÖWE">
          <img src={LOGO} alt="" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
          <span>SARALÖWE</span>
        </Link>
        <div className="ny-top__end">
          <LanguageSwitcher variant="dark" reload={false} />
          <button type="button" className="ny-top__cta" onClick={toForm}>{t('coffret.order', 'Order')}</button>
        </div>
      </header>

      {/* ── Hero: the film ── */}
      <section className="ny-hero">
        <div className="ny-hero__text">
          <p className="ny-kicker">{t('coffret.kicker', 'Maison SARALÖWE · New Year 2027')}</p>
          <h1 className="ny-title">
            <small>{t('coffret.titleTop', 'The')}</small>
            {t('coffret.title', 'New Year Box')}
          </h1>
          <p className="ny-contents">
            {t('coffret.contents', 'Cake for 10 · Gingerbread XL · 6 Madeleines')}
          </p>
          <div className="ny-price">
            <strong>450</strong><span>{t('coffret.dh', 'DH')}</span>
          </div>
          <p className="ny-pay">{t('coffret.payNote', 'No online payment: we call you to confirm, you pay on delivery or at pickup.')}</p>
          <div className="ny-actions" ref={actionsRef}>
            {open === false ? (
              <span className="ny-closed-pill">{t('coffret.closedPill', 'Orders are closed')}</span>
            ) : (
              <button type="button" className="ny-btn ny-btn--gold" onClick={toForm}>
                {t('coffret.orderNow', 'Order the box')}
              </button>
            )}
            <a className="ny-btn ny-btn--ghost" href={waLink} target="_blank" rel="noopener noreferrer">
              <i className="isax isax-message" /> {t('coffret.askWa', 'Ask on WhatsApp')}
            </a>
          </div>
        </div>
        <div className="ny-hero__film">
          <div className="ny-film">
            <video
              ref={video}
              src={`${IMG}/coffret-making-of.mp4`}
              poster={`${IMG}/hero.webp`}
              autoPlay muted loop playsInline preload="metadata"
              controlsList="nodownload noplaybackrate"
              disablePictureInPicture
              onContextMenu={(e) => e.preventDefault()}
            />
            <button type="button" className="ny-film__sound" onClick={toggleSound}
              aria-label={muted ? t('coffret.soundOn', 'Turn the sound on') : t('coffret.soundOff', 'Mute')}>
              <i className={`isax ${muted ? 'isax-volume-slash' : 'isax-volume-high'}`} />
            </button>
          </div>
          <p className="ny-film__cap">{t('coffret.filmCap', 'The making-of, filmed in our kitchen')}</p>
        </div>
      </section>

      {/* ── What is inside ── */}
      <section className="ny-inside">
        <p className="ny-kicker ny-kicker--dark">{t('coffret.insideKicker', 'Inside the box')}</p>
        <h2 className="ny-h2">{t('coffret.insideTitle', 'Three pieces, all made by hand')}</h2>
        <div className="ny-cards">
          {items.map((it, i) => (
            <article className="ny-card" key={it.img} style={{ ['--i' as string]: i } as React.CSSProperties}>
              <div className="ny-card__img"><img src={`${IMG}/${it.img}`} alt={it.title} loading="lazy" /></div>
              <div className="ny-card__body">
                <h3>{it.title}</h3>
                <p className="ny-card__sub">{it.sub}</p>
                <p>{it.text}</p>
              </div>
            </article>
          ))}
        </div>
        <div className="ny-strip">
          <img src={`${IMG}/inside.webp`} alt={t('coffret.altInside', 'A slice of the cake')} loading="lazy" />
          <img src={`${IMG}/hand.webp`} alt={t('coffret.altSide', 'The gingerbread in hand')} loading="lazy" />
          <img src={`${IMG}/box.webp`} alt={t('coffret.altBox', 'The open box')} loading="lazy" />
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="ny-steps">
        <h2 className="ny-h2 ny-h2--light">{t('coffret.howTitle', 'How to order')}</h2>
        <ol>
          <li><span>1</span><div><h3>{t('coffret.step1', 'Fill in the form')}</h3><p>{t('coffret.step1Text', 'Your name, phone, city and the day you would like it.')}</p></div></li>
          <li><span>2</span><div><h3>{t('coffret.step2', 'We call you')}</h3><p>{t('coffret.step2Text', 'Our team calls or writes to you on WhatsApp to confirm the details.')}</p></div></li>
          <li><span>3</span><div><h3>{t('coffret.step3', 'You receive your box')}</h3><p>{t('coffret.step3Text', 'Delivered or picked up, and paid on the spot.')}</p></div></li>
        </ol>
      </section>

      {/* ── The form ── */}
      <section className="ny-order" ref={formRef} id="commander">
        {done ? (
          <div className="ny-done">
            <div className="ny-done__seal"><i className="isax isax-tick-circle" /></div>
            <h2 className="ny-h2">{t('coffret.doneTitle', 'Thank you, your request is in')}</h2>
            <p>{t('coffret.doneText', 'We will call you very soon to confirm your box. Keep your reference:')}</p>
            <p className="ny-done__ref">{done.ref}</p>
            <p className="ny-done__total">{t('coffret.total', 'Total')}: <strong>{done.total} {t('coffret.dh', 'DH')}</strong></p>
            <a className="ny-btn ny-btn--gold" href={waLink} target="_blank" rel="noopener noreferrer">
              <i className="isax isax-message" /> {t('coffret.sendRef', 'Send my reference on WhatsApp')}
            </a>
          </div>
        ) : open === false ? (
          <div className="ny-done">
            <h2 className="ny-h2">{t('coffret.closedTitle', 'Orders are closed')}</h2>
            <p>{t('coffret.closedText', 'All the New Year boxes have been booked. Thank you! Write to us on WhatsApp if you have a question.')}</p>
            <a className="ny-btn ny-btn--gold" href={waLink} target="_blank" rel="noopener noreferrer">{COFFRET_WHATSAPP_DISPLAY}</a>
          </div>
        ) : (
          <form className="ny-form" onSubmit={submit} noValidate>
            <div className="ny-form__head">
              <p className="ny-kicker ny-kicker--dark">{t('coffret.formKicker', 'Order request')}</p>
              <h2 className="ny-h2">{t('coffret.formTitle', 'Reserve your box')}</h2>
              <p className="ny-form__lead">{t('coffret.formLead', 'Leave your details, we contact you to confirm. Nothing to pay now.')}</p>
            </div>

            <div className="ny-grid">
              <label className="ny-field">
                <span>{t('coffret.fName', 'Full name')} *</span>
                <input value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" maxLength={120} required />
              </label>
              <label className="ny-field">
                <span>{t('coffret.fPhone', 'Phone (WhatsApp)')} *</span>
                <input value={form.phone} onChange={(e) => set('phone', e.target.value)} type="tel" inputMode="tel"
                  autoComplete="tel" placeholder="06 ..." maxLength={20} dir="ltr" required />
              </label>
              <label className="ny-field">
                <span>{t('coffret.fCity', 'City')} *</span>
                <input value={form.city} onChange={(e) => set('city', e.target.value)} autoComplete="address-level2" maxLength={80} required />
              </label>
              <label className="ny-field">
                <span>{t('coffret.fDate', 'Preferred day')}</span>
                <input type="date" value={form.wantedDate} min={todayIso()} max={inDaysIso(45)}
                  onChange={(e) => set('wantedDate', e.target.value)} />
              </label>
            </div>

            <fieldset className="ny-modes">
              <legend>{t('coffret.fMode', 'How do you want it?')}</legend>
              {(['DELIVERY', 'PICKUP'] as const).map((m) => (
                <label key={m} className={`ny-mode${form.deliveryMode === m ? ' is-on' : ''}`}>
                  <input type="radio" name="mode" checked={form.deliveryMode === m} onChange={() => set('deliveryMode', m)} />
                  <i className={`isax ${m === 'DELIVERY' ? 'isax-truck-fast' : 'isax-shop'}`} />
                  <span>{m === 'DELIVERY' ? t('coffret.delivery', 'Delivery') : t('coffret.pickup', 'Pickup')}</span>
                </label>
              ))}
            </fieldset>

            {form.deliveryMode === 'DELIVERY' && (
              <label className="ny-field">
                <span>{t('coffret.fAddress', 'Delivery address')} *</span>
                <textarea value={form.address} onChange={(e) => set('address', e.target.value)} rows={2}
                  autoComplete="street-address" maxLength={400} />
              </label>
            )}

            <div className="ny-qty">
              <span>{t('coffret.fQty', 'Number of boxes')}</span>
              <div className="ny-qty__ctl">
                <button type="button" onClick={() => set('quantity', Math.max(1, form.quantity - 1))}
                  disabled={form.quantity <= 1} aria-label="-">−</button>
                <output aria-live="polite">{form.quantity}</output>
                <button type="button" onClick={() => set('quantity', Math.min(MAX_QTY, form.quantity + 1))}
                  disabled={form.quantity >= MAX_QTY} aria-label="+">+</button>
              </div>
            </div>

            <label className="ny-field">
              <span>{t('coffret.fNote', 'A note for us (optional)')}</span>
              <textarea value={form.note} onChange={(e) => set('note', e.target.value)} rows={2} maxLength={600}
                placeholder={t('coffret.fNoteHint', 'A name to write, a time slot, a question...')} />
            </label>

            <div className="ny-sum">
              <div>
                <span>{form.quantity} × 450 {t('coffret.dh', 'DH')}</span>
                <strong>{total} {t('coffret.dh', 'DH')}</strong>
              </div>
              <small>{t('coffret.sumNote', 'Paid on delivery or at pickup, after our call.')}</small>
            </div>

            {err && <p className="ny-err" role="alert">{err}</p>}

            <button type="submit" className="ny-btn ny-btn--gold ny-btn--wide" disabled={sending}>
              {sending ? t('coffret.sending', 'Sending...') : t('coffret.submit', 'Send my request')}
            </button>
          </form>
        )}
      </section>

      {open !== false && !done && (
        <div className={`ny-bar${heroOut && !formIn ? ' is-on' : ''}`} aria-hidden={!(heroOut && !formIn)}>
          <div className="ny-bar__price"><strong>450</strong> {t('coffret.dh', 'DH')}</div>
          <button type="button" className="ny-btn ny-btn--gold" onClick={toForm} tabIndex={heroOut && !formIn ? 0 : -1}>
            {t('coffret.orderNow', 'Order the box')}
          </button>
        </div>
      )}

      <footer className="ny-foot">
        <img src={LOGO} alt="" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
        <p>Maison SARALÖWE</p>
        <a href={waLink} target="_blank" rel="noopener noreferrer" dir="ltr">WhatsApp · {COFFRET_WHATSAPP_DISPLAY}</a>
      </footer>
    </div>
  );
};

export default NouvelAn;
