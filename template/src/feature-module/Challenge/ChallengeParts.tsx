/** Pieces shared by the challenge page and each cake's own page. */
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { all_routes } from '../router/all_routes';
import { challengeService, EntryCard } from '../../services/api/challenge.service';
import { extractApiError } from '../../services/api/error.utils';

export const SLUG = 'new-year-cake-2027';

/* ── guest votes remembered on this device (the server is the real judge) ─── */
const GUEST_KEY = 'sl_challenge_guest_votes';
type GuestState = 'pending' | 'confirmed';
export const guestVotes = (): Record<string, GuestState> => {
  try { return JSON.parse(localStorage.getItem(GUEST_KEY) || '{}') || {}; } catch { return {}; }
};
export const rememberGuestVote = (entryId: string, state: GuestState) => {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify({ ...guestVotes(), [entryId]: state }));
    window.dispatchEvent(new Event('sl-guest-votes'));
  } catch { /* private mode */ }
};
const useGuestVote = (entryId: string): GuestState | undefined => {
  const [state, setState] = useState(() => guestVotes()[entryId]);
  useEffect(() => {
    const sync = () => setState(guestVotes()[entryId]);
    sync();
    window.addEventListener('sl-guest-votes', sync);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener('sl-guest-votes', sync); window.removeEventListener('storage', sync); };
  }, [entryId]);
  return state;
};

/** Server messages start with a code ("ALREADY_VOTED: ..."): show them in the visitor's language. */
export const voteErrorText = (e: unknown, t: TFunction): string => {
  const raw = extractApiError(e, t('challenge.voteError', 'Your vote could not be saved.'));
  const code = /^([A-Z_]+):\s*/.exec(raw)?.[1];
  switch (code) {
    case 'ALREADY_VOTED': return t('challenge.guest.already', 'This email has already voted for this cake. One vote per person and per cake.');
    case 'HAS_ACCOUNT': return t('challenge.guest.hasAccount', 'This email has an account at the academy: sign in to vote with it.');
    case 'TOO_MANY': return t('challenge.guest.tooMany', 'Too many votes from this connection for now. Sign in with an account, or try again later from another network.');
    case 'EXPIRED': return t('challenge.guest.expired', 'This link has expired. Vote again to receive a new one.');
    default: return raw.replace(/^[A-Z_]+:\s*/, '');
  }
};

/* ── vote button ───────────────────────────────────────────────────────────── */
export const VoteButton: React.FC<{
  card: EntryCard; phase: string | null; voted: boolean; own: boolean; busy: boolean;
  isAuthenticated: boolean; emailVerified: boolean; onVote: () => void;
}> = ({ card, phase, voted, own, busy, isAuthenticated, emailVerified, onVote }) => {
  const { t } = useTranslation();
  const guest = useGuestVote(card.id);
  const [open, setOpen] = useState(false);
  if (phase !== 'VOTING') return null;
  if (own) return <span className="ch-vote ch-vote--own">{t('challenge.yourCake', 'Your cake')}</span>;
  if (!isAuthenticated) {
    if (guest === 'confirmed') {
      return <span className="ch-vote is-voted"><span aria-hidden="true">★</span> {t('challenge.voted', 'Voted')}</span>;
    }
    return (
      <>
        <button type="button" className={`ch-vote${guest === 'pending' ? ' ch-vote--wait' : ''}`} onClick={() => setOpen(true)}>
          <span aria-hidden="true">{guest === 'pending' ? '✉' : '☆'}</span>{' '}
          {guest === 'pending' ? t('challenge.guest.checkMail', 'Confirm in your email') : t('challenge.vote', 'Vote')}
        </button>
        {open && <GuestVoteModal card={card} onClose={() => setOpen(false)} />}
      </>
    );
  }
  if (!emailVerified) return <span className="ch-vote ch-vote--off" title={t('challenge.verifyToVote', 'Confirm your email to vote')}>{t('challenge.verifyShort', 'Confirm email')}</span>;
  return (
    <button type="button" className={`ch-vote${voted ? ' is-voted' : ''}`} onClick={onVote} disabled={busy} aria-pressed={voted}>
      <span aria-hidden="true">{voted ? '★' : '☆'}</span> {voted ? t('challenge.voted', 'Voted') : t('challenge.vote', 'Vote')}
    </button>
  );
};

/* ── vote without an account: first name, last name, email ─────────────────── */
const GuestVoteModal: React.FC<{ card: EntryCard; onClose: () => void }> = ({ card, onClose }) => {
  const { t } = useTranslation();
  const location = useLocation();
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState(''); // hidden: only bots fill it
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const firstRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (first.trim().length < 2 || last.trim().length < 2) { setErr(t('challenge.guest.needName', 'Enter your first name and last name.')); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) { setErr(t('challenge.guest.needEmail', 'Enter a valid email address.')); return; }
    setBusy(true);
    try {
      const r = await challengeService.guestVote(SLUG, card.id, { firstName: first.trim(), lastName: last.trim(), email: email.trim(), website });
      rememberGuestVote(card.id, 'pending');
      setSentTo(r.email || email.trim());
    } catch (ex) {
      const msg = voteErrorText(ex, t);
      if (/^ALREADY_VOTED/.test(extractApiError(ex, ''))) rememberGuestVote(card.id, 'confirmed');
      setErr(msg);
    } finally {
      setBusy(false);
    }
  };

  const body = (
    <div className="ch-gv-back" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="ch-gv" role="dialog" aria-modal="true" aria-labelledby="ch-gv-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="ch-gv__x" onClick={onClose} aria-label={t('common.close', 'Close')}>✕</button>
        {sentTo ? (
          <div className="ch-gv__done">
            <div className="ch-gv__icon" aria-hidden="true">✉</div>
            <h3 id="ch-gv-title">{t('challenge.guest.sentTitle', 'One last step')}</h3>
            <p>{t('challenge.guest.sentText', { email: sentTo, defaultValue: 'We sent a link to {{email}}. Open it to confirm your vote: it counts as soon as you click.' })}</p>
            <p className="ch-gv__small">{t('challenge.guest.spam', 'Nothing after a few minutes? Look in your Spam or Promotions folder.')}</p>
            <button type="button" className="ch-btn ch-btn--gold" onClick={onClose}>{t('challenge.guest.ok', 'OK')}</button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <p className="ch-gv__kicker">{t('challenge.guest.kicker', 'Vote without an account')}</p>
            <h3 id="ch-gv-title">{t('challenge.guest.title', { title: card.title, defaultValue: 'Vote for “{{title}}”' })}</h3>
            <p className="ch-gv__lead">{t('challenge.guest.lead', 'One vote per person and per cake. We send you an email to confirm it is really you.')}</p>
            <div className="ch-gv__row">
              <label>
                <span>{t('challenge.guest.firstName', 'First name')}</span>
                <input ref={firstRef} value={first} onChange={(e) => setFirst(e.target.value)} autoComplete="given-name" maxLength={60} required />
              </label>
              <label>
                <span>{t('challenge.guest.lastName', 'Last name')}</span>
                <input value={last} onChange={(e) => setLast(e.target.value)} autoComplete="family-name" maxLength={60} required />
              </label>
            </div>
            <label>
              <span>{t('challenge.guest.email', 'Email')}</span>
              <input type="email" inputMode="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={254} required />
            </label>
            <input className="ch-gv__hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />
            {err && <p className="ch-alert" role="alert">{err}</p>}
            <button type="submit" className="ch-btn ch-btn--gold ch-gv__go" disabled={busy}>
              {busy ? t('challenge.guest.sending', 'Sending…') : t('challenge.guest.submit', 'Send my vote')}
            </button>
            <p className="ch-gv__small">
              {t('challenge.guest.privacy', 'Your name and email are only used to check the votes. They are never shown in public.')}
            </p>
            <p className="ch-gv__small">
              {t('challenge.guest.haveAccount', 'Already a member?')}{' '}
              <Link to={all_routes.login} state={{ from: `${location.pathname}#ch-gallery` }} onClick={onClose}>{t('challenge.signIn', 'Sign in')}</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
  return createPortal(body, document.querySelector('.ch-page') || document.body);
};
