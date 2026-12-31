/** Pieces shared by the challenge page and each cake's own page. */
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { all_routes } from '../router/all_routes';
import { challengeService, EntryCard, MyStatus, VoteResult } from '../../services/api/challenge.service';
import { extractApiError } from '../../services/api/error.utils';

export const SLUG = 'new-year-cake-2027';

/* ── the visitor's votes ──────────────────────────────────────────────────────
   Always the server's numbers (from /me for accounts, /guest-status for guests, or the answer to a
   vote), shared by every vote button on the page. Nothing is counted or stored in the browser. */
export interface Standing { votedEntryIds: string[]; votesUsed: number; votesLimit: number }
export interface VoteNotice { kind: 'ok' | 'info'; text: string }
let standing: Standing | null = null;
let notice: VoteNotice | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const setStanding = (s: Standing | null) => { standing = s; emit(); };
export const setVoteNotice = (n: VoteNotice | null) => { notice = n; emit(); };
export const useStanding = () => useSyncExternalStore(subscribe, () => standing);
const useNotice = () => useSyncExternalStore(subscribe, () => notice);

/** Loads the visitor's standing: from their /me for accounts, from the server cookie for guests. */
export const useVoteStanding = (isAuthenticated: boolean, me: MyStatus | null) => {
  useEffect(() => {
    if (isAuthenticated) {
      setStanding(me ? { votedEntryIds: me.votedEntryIds, votesUsed: me.votesUsed, votesLimit: me.votesLimit } : null);
      return;
    }
    let alive = true;
    challengeService.guestStatus(SLUG).then((r) => { if (alive) setStanding(r); }).catch(() => { if (alive) setStanding(null); });
    return () => { alive = false; };
  }, [isAuthenticated, me]);
  useEffect(() => () => setVoteNotice(null), []);
};

/** After a vote: the new numbers and a message saying what happened and how many votes are left. */
export const applyVoteResult = (r: VoteResult, t: TFunction, title: string) => {
  setStanding(r);
  const left = Math.max(0, r.votesLimit - r.votesUsed);
  if (r.status === 'PENDING') {
    setVoteNotice({ kind: 'info', text: t('challenge.guest.pendingNotice', { title, defaultValue: 'Check your email: your vote for “{{title}}” counts once you click the link we sent you.' }) });
  } else if (r.status === 'ALREADY_VOTED') {
    setVoteNotice({ kind: 'info', text: t('challenge.allowance.already', { title, defaultValue: 'Your vote for “{{title}}” was already counted.' }) });
  } else if (left === 0) {
    setVoteNotice({ kind: 'ok', text: t('challenge.allowance.lastUsed', { title, limit: r.votesLimit, defaultValue: 'Your vote for “{{title}}” counts! You have now used all {{limit}} of your votes. Thank you for taking part.' }) });
  } else {
    setVoteNotice({ kind: 'ok', text: t('challenge.allowance.counted', { title, count: left, defaultValue: 'Your vote for “{{title}}” counts! {{count}} vote(s) left.' }) });
  }
};

/** "2/3 votes left", the same for accounts and guests, with the last message. */
export const VoteAllowance: React.FC<{ phase: string | null }> = ({ phase }) => {
  const { t } = useTranslation();
  const s = useStanding();
  const n = useNotice();
  if (phase !== 'VOTING' || !s) return null;
  const left = Math.max(0, s.votesLimit - s.votesUsed);
  return (
    <div className={`ch-allow${left === 0 ? ' is-done' : ''}`}>
      <div className="ch-allow__count">
        <span className="ch-allow__dots" aria-hidden="true">
          {Array.from({ length: s.votesLimit }, (_, i) => <i key={i} className={i < left ? 'is-left' : ''} />)}
        </span>
        <b>{t('challenge.allowance.left', { left, limit: s.votesLimit, defaultValue: '{{left}}/{{limit}} votes left' })}</b>
        <span className="ch-allow__rule">
          {t('challenge.allowance.rule', { limit: s.votesLimit, defaultValue: 'Everyone has {{limit}} votes, one per cake. Votes are final.' })}
        </span>
      </div>
      <div role="status" aria-live="polite">
        {left === 0 && (!n || n.kind !== 'ok')
          ? <p className="ch-allow__msg">{t('challenge.allowance.allUsed', { limit: s.votesLimit, defaultValue: 'You have used all {{limit}} of your votes. Thank you for taking part!' })}</p>
          : n && <p className={`ch-allow__msg ch-allow__msg--${n.kind}`}>{n.text}</p>}
      </div>
    </div>
  );
};

/** Server messages start with a code ("ALREADY_VOTED: ..."): show them in the visitor's language. */
export const voteErrorText = (e: unknown, t: TFunction): string => {
  const raw = extractApiError(e, t('challenge.voteError', 'Your vote could not be saved.'));
  const code = /^([A-Z_]+):\s*/.exec(raw)?.[1];
  switch (code) {
    case 'ALREADY_VOTED': return t('challenge.guest.already3', 'You have already voted for this cake: one vote per cake.');
    case 'LIMIT_REACHED': return t('challenge.allowance.limitReached', 'You have used all your votes for this challenge.');
    case 'HAS_ACCOUNT': return t('challenge.guest.hasAccount', 'This email has an account at the academy: sign in to vote with it.');
    case 'TOO_MANY': return t('challenge.guest.tooMany', 'Too many votes from this connection for now. Sign in with an account, or try again later from another network.');
    case 'EXPIRED': return t('challenge.guest.expired', 'This link has expired. Vote again to receive a new one.');
    default: return raw.replace(/^[A-Z_]+:\s*/, '');
  }
};

/* ── vote button ───────────────────────────────────────────────────────────── */
export const VoteButton: React.FC<{
  card: EntryCard; phase: string | null; own: boolean; busy: boolean;
  isAuthenticated: boolean; onVote: () => void;
  /** Called after a visitor's vote was saved, to refresh the scores. */
  onGuestVoted?: () => void;
}> = ({ card, phase, own, busy, isAuthenticated, onVote, onGuestVoted }) => {
  const { t } = useTranslation();
  const s = useStanding();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (phase !== 'VOTING') return null;
  if (own) return <span className="ch-vote ch-vote--own">{t('challenge.yourCake', 'Your cake')}</span>;
  const voted = !!s?.votedEntryIds.includes(card.id);
  const used = !!s && s.votesUsed >= s.votesLimit;
  // Keep the guest window mounted while it is open, even once the button turns into "Voted".
  return (
    <>
      {voted ? (
        <span className="ch-vote is-voted"><span aria-hidden="true">★</span> {t('challenge.voted', 'Voted')}</span>
      ) : used ? (
        <button type="button" className="ch-vote ch-vote--off" disabled title={t('challenge.allowance.limitReached', 'You have used all your votes for this challenge.')}>
          {t('challenge.allowance.none', 'No votes left')}
        </button>
      ) : (
        <button type="button" className="ch-vote" disabled={busy} onClick={isAuthenticated ? onVote : () => setOpen(true)}>
          <span aria-hidden="true">☆</span> {t('challenge.vote', 'Vote')}
        </button>
      )}
      {open && !isAuthenticated && <GuestVoteModal card={card} onClose={close} onVoted={onGuestVoted} />}
    </>
  );
};

/* ── vote without an account: first name, last name, email ─────────────────── */
const GuestVoteModal: React.FC<{ card: EntryCard; onClose: () => void; onVoted?: () => void }> = ({ card, onClose, onVoted }) => {
  const { t } = useTranslation();
  const location = useLocation();
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState(''); // hidden: only bots fill it
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState<VoteResult | null>(null);
  const [checking, setChecking] = useState(false);
  const firstRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Runs once when the window opens. (It used to depend on onClose, and the page redraws every
  // second for its countdown: each redraw moved the cursor back to the first-name field.)
  useEffect(() => {
    firstRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    if (first.trim().length < 2 || last.trim().length < 2) { setErr(t('challenge.guest.needName', 'Enter your first name and last name.')); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) { setErr(t('challenge.guest.needEmail', 'Enter a valid email address.')); return; }
    setBusy(true);
    try {
      const r = await challengeService.guestVote(SLUG, card.id,
        { firstName: first.trim(), lastName: last.trim(), email: email.trim(), website }, () => setChecking(true));
      applyVoteResult(r, t, card.title);
      setDone(r);
      onVoted?.();
    } catch (ex) {
      setErr(voteErrorText(ex, t));
      challengeService.guestStatus(SLUG).then(setStanding).catch(() => {});
    } finally {
      setBusy(false);
      setChecking(false);
    }
  };

  const body = (
    <div className="ch-gv-back" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <div className="ch-gv" role="dialog" aria-modal="true" aria-labelledby="ch-gv-title" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="ch-gv__x" onClick={onClose} aria-label={t('common.close', 'Close')}>✕</button>
        {done && done.status === 'PENDING' ? (
          <div className="ch-gv__done">
            <div className="ch-gv__icon" aria-hidden="true">✉</div>
            <h3 id="ch-gv-title">{t('challenge.guest.pendingTitle', 'Check your email')}</h3>
            <p>{t('challenge.guest.pendingText', { email: done.email || email.trim(), title: card.title, defaultValue: 'We sent a link to {{email}}. Your vote for “{{title}}” counts as soon as you click it.' })}</p>
            <p className="ch-gv__left">{t('challenge.guest.pendingSpam', 'Nothing after a few minutes? Look in your spam folder, or vote again to get a new link.')}</p>
            <button type="button" className="ch-btn ch-btn--gold" onClick={onClose}>{t('challenge.guest.ok', 'OK')}</button>
          </div>
        ) : done ? (
          <div className="ch-gv__done">
            <div className="ch-gv__icon" aria-hidden="true">★</div>
            <h3 id="ch-gv-title">{t('challenge.guest.thanksTitle', 'Thank you, your vote counts!')}</h3>
            <p>{t('challenge.guest.thanksText', { title: card.title, defaultValue: 'Your vote for “{{title}}” is already in the live ranking.' })}</p>
            <p className="ch-gv__left">
              {done.votesUsed >= done.votesLimit
                ? t('challenge.allowance.allUsed', { limit: done.votesLimit, defaultValue: 'You have used all {{limit}} of your votes. Thank you for taking part!' })
                : t('challenge.allowance.left', { left: done.votesLimit - done.votesUsed, limit: done.votesLimit, defaultValue: '{{left}}/{{limit}} votes left' })}
            </p>
            <button type="button" className="ch-btn ch-btn--gold" onClick={onClose}>{t('challenge.guest.ok', 'OK')}</button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <p className="ch-gv__kicker">{t('challenge.guest.kicker', 'Vote without an account')}</p>
            <h3 id="ch-gv-title">{t('challenge.guest.title', { title: card.title, defaultValue: 'Vote for “{{title}}”' })}</h3>
            <p className="ch-gv__lead">{t('challenge.guest.lead4', 'No account needed. Everyone has 3 votes, one per cake. We email you a link: your vote counts once you click it.')}</p>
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
              {checking ? t('challenge.guest.checking', 'Checking your vote…') : busy ? t('challenge.guest.sending', 'Sending…') : t('challenge.guest.submit', 'Send my vote')}
            </button>
            <p className="ch-gv__small">
              {t('challenge.guest.privacy3', 'Your name and email are only used to check the votes and are never shown in public. We only send you the confirmation link.')}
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
