/**
 * The entrance (home page only): on a device's first visit, the visitor says who they are.
 *  - Student: the academy, as today.
 *  - Client: the cake orders at /commandes/ (the boutique stays in the academy).
 * The choice is remembered on this device, so it is asked only once. A client device that comes
 * back to the home page goes straight to the store; the store links back here with ?espace=eleve.
 * Never shown to signed-in members, to search engines and link previews, or on other pages.
 */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../../core/redux/hooks';
import './entrance.css';

const KEY = 'sl-space';
export const STORE_URL = '/commandes/';
const IMG = '/assets/img/entrance/';
// Set here, not in the CSS file: the build tool would try to bundle them from src.
const GATE_ART = { '--riad': `url(${IMG}riad.webp)`, '--riad-m': `url(${IMG}riad-m.webp)`, '--mono': `url(${IMG}monogram.png)` } as React.CSSProperties;
type Space = 'student' | 'client';

const robot = () => typeof navigator !== 'undefined'
  && (navigator.webdriver || /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|lighthouse|headless/i.test(navigator.userAgent));

const read = (): Space | null => { try { const v = localStorage.getItem(KEY); return v === 'student' || v === 'client' ? v : null; } catch { return null; } };
const save = (s: Space) => { try { localStorage.setItem(KEY, s); } catch { /* private mode: asked again next time */ } };

/** What the home page should do on this device, decided once on load. */
const decide = (signedIn: boolean): 'ask' | 'store' | 'stay' => {
  const q = new URLSearchParams(window.location.search), asked = q.get('espace');
  if (asked === 'eleve' || asked === 'student') { save('student'); return 'stay'; }
  if (asked === 'client') { save('client'); return 'store'; }
  if (signedIn || robot() || q.has('greeting') || q.has('intro') || q.has('xmas')) return 'stay';
  const s = read();
  return s === 'client' ? 'store' : s === 'student' ? 'stay' : 'ask';
};

const EntranceGate: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { isAuthenticated } = useAppSelector((s) => s.auth);
  const [mode] = useState(() => decide(isAuthenticated));
  const [open, setOpen] = useState(mode === 'ask');

  useEffect(() => { if (mode === 'store') window.location.replace(STORE_URL); }, [mode]);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const [going, setGoing] = useState<Space | null>(null);
  if (mode === 'store') return <div className="sl-gate sl-gate--go" aria-hidden />;
  if (!open) return null;
  const rtl = i18n.language?.startsWith('ar');
  // The chosen door opens and the visitor walks through it.
  const pick = (s: Space) => {
    if (going) return; save(s); setGoing(s);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => { if (s === 'client') window.location.href = STORE_URL; else setOpen(false); }, reduce ? 0 : 950);
  };
  const Door = ({ s, art, kicker, name, text, first }: { s: Space; art: string; kicker: string; name: string; text: string; first?: boolean }) => (
    <button type="button" className={`sl-door sl-door--${s}${going === s ? ' is-open' : going ? ' is-left' : ''}`} onClick={() => pick(s)} autoFocus={first}>
      <span className="sl-door__arch">
        <span className="sl-door__panel" aria-hidden>
          <span className="sl-door__glow" />
        <span className="sl-door__art" style={{ ['--art' as string]: `url(${art})` }} aria-hidden />
        <span className="sl-door__leaf sl-door__leaf--l" aria-hidden />
        <span className="sl-door__leaf sl-door__leaf--r" aria-hidden />
        </span>
      </span>
      <span className="sl-door__kicker">{kicker}</span>
      <b className="sl-door__name">{name}</b>
      <span className="sl-door__text">{text}</span>
      <span className="sl-door__enter">{t('entrance.enter', 'Enter')} <i aria-hidden>{rtl ? '←' : '→'}</i></span>
    </button>
  );

  // Rendered on <body> so no part of the home page (countdown, bottom bar) can sit above it.
  return createPortal(
    <div className={`sl-gate${going ? ' is-going' : ''}`} style={GATE_ART} role="dialog" aria-modal="true" aria-labelledby="sl-gate-title" dir={rtl ? 'rtl' : 'ltr'}>
      <div className="sl-gate__scene" aria-hidden />
      <div className="sl-gate__dust" aria-hidden>{Array.from({ length: 14 }, (_, i) => <i key={i} />)}</div>
      <div className="sl-gate__inner">
        <span className="sl-gate__mono" aria-hidden />
        <p className="sl-gate__welcome">{t('entrance.welcome', 'Welcome to the House of')}</p>
        <p className="sl-gate__brand">SARALÖWE</p>
        <h1 id="sl-gate-title">{t('entrance.title', 'Which door will you enter?')}</h1>
        <div className="sl-gate__doors">
          <Door s="student" first art="/assets/img/entrance/lion.webp" kicker={t('entrance.student', 'I am a student')} name={t('entrance.studentDoor', 'The Academy')} text={t('entrance.studentText', 'Courses, masterclasses, ebooks and certificates')} />
          <Door s="client" art="/assets/img/entrance/gateau.webp" kicker={t('entrance.client', 'I am a client')} name={t('entrance.clientDoor', 'The Atelier')} text={t('entrance.clientText', 'Your made-to-order cake')} />
        </div>
        <p className="sl-gate__note">{t('entrance.note', 'We remember your choice on this device.')}</p>
      </div>
    </div>,
    document.body,
  );
};

export default EntranceGate;
