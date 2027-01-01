/**
 * The entrance (home page only): on a device's first visit, the visitor says who they are.
 *  - Student: the academy, as today.
 *  - Client: the cake orders at /commandes/ (the boutique stays in the academy).
 * The choice is remembered on this device, so it is asked only once. A client device that comes
 * back to the home page goes straight to the store; the store links back here with ?espace=eleve.
 * Never shown to signed-in members, to search engines and link previews, or on other pages.
 */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../../core/redux/hooks';
import './entrance.css';

const KEY = 'sl-space';
export const STORE_URL = '/commandes/';
const IMG = '/assets/img/entrance/';
const SB = '/assets/img/fraise/';
const bg = (f: string) => `url("${SB}${f}.webp")`;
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

  const gate = useRef<HTMLDivElement>(null);
  useEffect(() => { if (mode === 'store') window.location.replace(STORE_URL); }, [mode]);
  useEffect(() => {
    if (!open) return;
    gate.current?.focus({ preventScroll: true }); // keyboard and screen readers start inside the dialog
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
    window.setTimeout(() => { if (s === 'client') window.location.href = STORE_URL; else setOpen(false); }, reduce ? 0 : 1000);
  };
  const Door = ({ s, art, side, name, lines, cta }: { s: Space; art: string; side: string; name: string; lines: string[]; cta: string }) => (
    <button type="button" className={`sl-door sl-door--${s}${going === s ? " is-open" : going ? " is-left" : ""}`} onClick={() => pick(s)}>
      <span className="sl-door__oval" aria-hidden>
        <img className="sl-door__art" src={`${SB}${art}.webp`} alt="" draggable={false} />
        <img className="sl-door__side" src={`${SB}${side}.webp`} alt="" draggable={false} />
      </span>
      <b className="sl-door__name">{name}</b>
      <span className="sl-door__text">{lines.map((l) => <span key={l}>{l}</span>)}</span>
      <span className="sl-door__cta">{cta}</span>
    </button>
  );

  // Rendered on <body> so no part of the home page (countdown, bottom bar) can sit above it.
  return createPortal(
    <div ref={gate} tabIndex={-1} className={`sl-gate${going ? " is-going" : ""}`} role="dialog" aria-modal="true" aria-labelledby="sl-gate-title" dir={rtl ? "rtl" : "ltr"}
      style={{ '--toile': bg('toile'), '--speck': bg('speck'), '--drip': bg('drip') } as React.CSSProperties}>
      <div className="sl-gate__card">
        <span className="sl-gate__drip" aria-hidden />
        <img className="sl-gate__jar" src={`${SB}jar.webp`} alt="" aria-hidden draggable={false} />
        <img className="sl-gate__logo" src={IMG + "logo-crimson.webp"} alt="SARALÖWE · Couture pastry" draggable={false} />
        <p className="sl-gate__welcome">{t("entrance.welcomeMaison", "Welcome to the Maison")}</p>
        <h1 id="sl-gate-title" className="sl-gate__sr">{t("entrance.title", "Which door will you enter?")}</h1>
        <div className="sl-gate__doors">
          <Door s="client" art="cake" side="berry" name={t("entrance.boutiqueDoor", "The Boutique")} lines={[t("entrance.boutiqueText1", "Made-to-order cakes, macarons and signature creations."), t("entrance.boutiqueText2", "Custom orders, events and buffet bookings.")]} cta={t("entrance.boutiqueCta", "Discover & order")} />
          <Door s="student" art="book" side="spoon" name={t("entrance.academyDoor", "The Academy")} lines={[t("entrance.academyText1", "Online and in-person courses, masterclasses, lives, e-books and certificates."), t("entrance.academyText2", "Community, forum, contests and challenges.")]} cta={t("entrance.academyCta", "Enter the Academy")} />
        </div>
      </div>
    </div>,
    document.body,
  );
};

export default EntranceGate;
