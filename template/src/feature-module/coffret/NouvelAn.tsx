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
import CoffretGallery from './CoffretGallery';
import './nouvelan.css';

const IMG = `${process.env.PUBLIC_URL}/assets/img/coffret`;
const LOGO = `${process.env.PUBLIC_URL}/assets/img/Logos/Logo Saralowe Academy-05.svg`;
/** Our toile fir tree (Graphics Elements-12), drawn in gold through a CSS mask. */
const TREE = `${process.env.PUBLIC_URL}/assets/img/Graphics/Graphics Elements-12.svg`;

/** Light snowfall: a few CSS-animated flakes, no image, no script. */
const FLAKES = Array.from({ length: 22 }, (_, i) => ({
  x: (i * 37 + 11) % 100, d: 9 + ((i * 7) % 9), delay: -((i * 13) % 17), s: 3 + (i % 4), o: 0.35 + ((i * 3) % 5) / 10,
}));
const Snow: React.FC = () => (
  <div className="ny-snow" aria-hidden="true">
    {FLAKES.map((f, i) => (
      <span key={i} style={{ ['--x' as string]: `${f.x}%`, ['--d' as string]: `${f.d}s`, ['--delay' as string]: `${f.delay}s`,
        ['--s' as string]: `${f.s}px`, ['--o' as string]: f.o } as React.CSSProperties} />
    ))}
  </div>
);

/** A Christmas bauble on its ribbon, gold or ruby, gently swinging. */
const Bauble: React.FC<{ tone: 'gold' | 'ruby'; className: string }> = ({ tone, className }) => (
  <svg className={`ny-bauble ${className}`} viewBox="0 0 60 200" aria-hidden="true">
    <defs>
      <radialGradient id={`ny-b-${tone}`} cx="35%" cy="35%" r="70%">
        <stop offset="0%" stopColor={tone === 'gold' ? '#fff3cf' : '#ff8a94'} />
        <stop offset="45%" stopColor={tone === 'gold' ? '#d9b36a' : '#b3192b'} />
        <stop offset="100%" stopColor={tone === 'gold' ? '#7d5a22' : '#4d0712'} />
      </radialGradient>
    </defs>
    <line x1="30" y1="0" x2="30" y2="128" stroke="#c9a35f" strokeWidth="1.2" />
    <rect x="23" y="126" width="14" height="9" rx="2" fill="#c9a35f" />
    <circle cx="30" cy="160" r="26" fill={`url(#ny-b-${tone})`} />
    <path d="M10 154 Q30 166 50 154" stroke="rgba(255,255,255,.45)" strokeWidth="1.4" fill="none" />
  </svg>
);

/** Holly sprig in the green and red of the cake's bows. */
const Holly: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg className={`ny-holly ${className}`} viewBox="0 0 120 70" aria-hidden="true">
    <path d="M58 38 C44 20 26 22 8 30 C18 34 16 42 24 46 C30 40 38 44 40 52 C46 44 52 46 58 38Z" fill="#2f6b3a" />
    <path d="M62 38 C76 20 94 22 112 30 C102 34 104 42 96 46 C90 40 82 44 80 52 C74 44 68 46 62 38Z" fill="#285d33" />
    <path d="M58 38 C44 30 30 30 14 31 M62 38 C76 30 90 30 106 31" stroke="rgba(255,255,255,.25)" strokeWidth="1" fill="none" />
    <circle cx="52" cy="40" r="7" fill="#b3192b" /><circle cx="66" cy="40" r="7" fill="#9b1b2a" /><circle cx="59" cy="29" r="7" fill="#c8243a" />
    <circle cx="57" cy="27" r="2" fill="rgba(255,255,255,.55)" />
  </svg>
);
const PRICE = 450;
const MAX_QTY = 10;

/** The only days the box is made (the server checks them too). */
const DAYS = ['2026-12-24', '2026-12-25', '2026-12-30', '2026-12-31'];
const todayIso = () => {
  const d = new Date();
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
  const barOn = heroOut && !formIn;
  // Tell the floating help button where it may sit on this page (see help.css).
  useEffect(() => {
    document.body.classList.add('ny-page');
    return () => document.body.classList.remove('ny-page', 'ny-bar-on');
  }, []);
  useEffect(() => { document.body.classList.toggle('ny-bar-on', barOn); }, [barOn]);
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
    if (!DAYS.includes(form.wantedDate)) return setErr(t('coffret.errDay', 'Please choose the day you want your box.'));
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
    { n: '1', title: t('coffret.cake', 'The Cake'), sub: t('coffret.cakeSub', 'For 10 people'),
      text: t('coffret.cakeText', 'Piped by hand in cream and ruby red, with green bows and pearls, and “2027” written on top.') },
    { n: '2', title: t('coffret.ginger', 'The Gingerbread XL'), sub: t('coffret.gingerSub', 'Decorated by hand'),
      text: t('coffret.gingerText', 'A large flower-shaped gingerbread, lace border, red bow and the new year in relief.') },
    { n: '3', title: t('coffret.madeleines', 'The 6 Madeleines'), sub: t('coffret.madeleinesSub', 'The festive bag'),
      text: t('coffret.madeleinesText', 'Six red madeleines in a clear bag, tied with the SARALÖWE ribbon.') },
    { n: '4', title: t('coffret.packaging', 'The Box'), sub: t('coffret.packagingSub', 'Ready to give'),
      text: t('coffret.packagingText', 'A white and gold box closed with the red SARALÖWE ribbon, ready to offer.') },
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
        <Snow />
        <Bauble tone="gold" className="ny-bauble--1" />
        <Bauble tone="ruby" className="ny-bauble--2" />
        <Bauble tone="gold" className="ny-bauble--3" />
        <span className="ny-tree ny-tree--l" style={{ ['--tree' as string]: `url("${TREE}")` } as React.CSSProperties} aria-hidden="true" />
        <span className="ny-tree ny-tree--r" style={{ ['--tree' as string]: `url("${TREE}")` } as React.CSSProperties} aria-hidden="true" />
        <div className="ny-hero__text">
          <p className="ny-kicker">{t('coffret.kicker', 'Maison SARALÖWE · New Year 2027')}</p>
          <p className="ny-merry">{t('coffret.merry', 'Merry Christmas & Happy New Year')}</p>
          <h1 className="ny-title">
            <small>{t('coffret.titleTop', 'The')}</small>
            {t('coffret.title', 'New Year Box')}
          </h1>
          <p className="ny-contents">
            {t('coffret.contents', 'Cake for 10 · Gingerbread XL · 6 Madeleines')}
          </p>
          <p className="ny-when"><i className="isax isax-calendar-1" /> {t('coffret.daysHero', 'Only on 24, 25, 30 and 31 December')}</p>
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
              poster={`${IMG}/box-1-sm.webp`}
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

      {/* ── What is inside: one picture of the whole box ── */}
      <section className="ny-inside">
        <img className="ny-crest" src={LOGO} alt="" loading="lazy" />
        <p className="ny-kicker ny-kicker--dark">{t('coffret.insideKicker', 'Inside the box')}</p>
        <h2 className="ny-h2">{t('coffret.insideTitle', 'Everything in the box, made by hand')}</h2>
        <div className="ny-show">
          <div className="ny-show__pic">
            <Holly className="ny-holly--corner" />
            <CoffretGallery badge={<p className="ny-gal__price"><strong>450</strong> {t('coffret.dh', 'DH')}</p>} />
          </div>
          <ul className="ny-show__list">
            {items.map((it) => (
              <li key={it.n}>
                <span className="ny-show__n">{it.n}</span>
                <div>
                  <h3>{it.title} <small>{it.sub}</small></h3>
                  <p>{it.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="ny-steps">
        <Snow />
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
            <Holly className="ny-holly--top" />
            <div className="ny-form__head">
              <p className="ny-kicker ny-kicker--dark">{t('coffret.formKicker', 'Order request')}</p>
              <h2 className="ny-h2">{t('coffret.formTitle', 'Reserve your box')}</h2>
              <p className="ny-form__lead">{t('coffret.formLead', 'Leave your details, we contact you to confirm. Nothing to pay now.')}</p>
              <p className="ny-form__free"><i className="isax isax-user-tick" /> {t('coffret.noAccount', 'No account needed: anyone can order.')}</p>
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
              <div className="ny-field ny-field--wide">
                <span id="ny-day">{t('coffret.fDay', 'Day you want it')} *</span>
                <div className="ny-days" role="radiogroup" aria-labelledby="ny-day">
                  {DAYS.map((d) => {
                    const past = d < todayIso();
                    const dt = new Date(`${d}T12:00:00`);
                    const loc = rtl ? 'ar-MA' : (i18n.language || 'fr');
                    return (
                      <button key={d} type="button" role="radio" aria-checked={form.wantedDate === d} disabled={past}
                        className={`ny-day${form.wantedDate === d ? ' is-on' : ''}`} onClick={() => set('wantedDate', d)}>
                        <small>{dt.toLocaleDateString(loc, { weekday: 'short' })}</small>
                        <strong>{dt.toLocaleDateString(rtl ? 'ar-MA-u-nu-latn' : loc, { day: 'numeric' })}</strong>
                        <small>{dt.toLocaleDateString(loc, { month: 'short' })}</small>
                      </button>
                    );
                  })}
                </div>
                <em className="ny-days__note">{t('coffret.daysNote', 'The box is only made on these four days.')}</em>
              </div>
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
        <p className="ny-foot__merry">{t('coffret.merry', 'Merry Christmas & Happy New Year')}</p>
        <a href={waLink} target="_blank" rel="noopener noreferrer" dir="ltr">WhatsApp · {COFFRET_WHATSAPP_DISPLAY}</a>
      </footer>
    </div>
  );
};

export default NouvelAn;
