/**
 * The entrance (home page only): on a device's first visit, the visitor says who they are.
 *  - Student: the academy, as today.
 *  - Client: the cake orders at /commandes/ (the boutique stays in the academy).
 * The choice is remembered on this device, so it is asked only once. A client device that comes
 * back to the home page goes straight to the store; the store links back here with ?espace=eleve.
 * Never shown to signed-in members, to search engines and link previews, or on other pages.
 */
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../../core/redux/hooks';
import './entrance.css';

const KEY = 'sl-space';
export const STORE_URL = '/commandes/';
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

  if (mode === 'store') return <div className="sl-gate sl-gate--go" aria-hidden />;
  if (!open) return null;
  const rtl = i18n.language?.startsWith('ar');
  const student = () => { save('student'); setOpen(false); };
  const client = () => { save('client'); window.location.href = STORE_URL; };

  return (
    <div className="sl-gate" role="dialog" aria-modal="true" aria-labelledby="sl-gate-title" dir={rtl ? 'rtl' : 'ltr'}>
      <div className="sl-gate__inner">
        <p className="sl-gate__brand">SARALÖWE</p>
        <h1 id="sl-gate-title">{t('entrance.title', 'Welcome. Who are you?')}</h1>
        <div className="sl-gate__doors">
          <button type="button" className="sl-gate__door" onClick={student} autoFocus>
            <i className="isax isax-teacher" aria-hidden />
            <b>{t('entrance.student', 'I am a student')}</b>
            <span>{t('entrance.studentText', 'Courses, masterclasses, ebooks and certificates')}</span>
          </button>
          <button type="button" className="sl-gate__door" onClick={client}>
            <i className="isax isax-cake" aria-hidden />
            <b>{t('entrance.client', 'I am a client')}</b>
            <span>{t('entrance.clientText', 'Order your cake made to order')}</span>
          </button>
        </div>
        <p className="sl-gate__note">{t('entrance.note', 'We remember your choice on this device.')}</p>
      </div>
    </div>
  );
};

export default EntranceGate;
