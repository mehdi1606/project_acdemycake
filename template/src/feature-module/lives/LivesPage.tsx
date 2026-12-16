/**
 * Members' lives: upcoming premium lives with a countdown, register / cancel a seat,
 * and the way into the room once it opens. Hosts see the lives they present.
 * Every rule (premium, capacity, timing) is checked again by the server.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../components/LuxuryDashboardLayout';
import LxEmptyState from '../../components/LxEmptyState';
import { extractApiError } from '../../services/api/error.utils';
import { LiveCard, LivesPage as Page, liveService, liveText } from '../../services/api/live.service';
import { all_routes } from '../router/all_routes';
import LiveQuestions from './LiveQuestions';
import { Avatar, Countdown, fmtWhen, serverNowMs, setServerNow, StatusPill, useIsArabic, useTick } from './LiveParts';
import './lives.css';

const roomLink = (id: string) => all_routes.liveRoom.replace(':id', id);

const LivesPage: React.FC = () => {
  const { t } = useTranslation();
  const ar = useIsArabic();
  const navigate = useNavigate();
  const [page, setPage] = useState<Page | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  /** The live whose questions panel is open. */
  const [openQ, setOpenQ] = useState<string | null>(null);
  useTick(15000);

  const load = useCallback(async () => {
    try {
      const p = await liveService.page();
      setServerNow(p.serverNow);
      setPage(p);
      setErr('');
    } catch (e) { setErr(extractApiError(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  // Seats and status move while the page is open.
  useEffect(() => {
    const id = window.setInterval(load, 60000);
    return () => window.clearInterval(id);
  }, [load]);

  const replace = (c: LiveCard) => setPage((p) => p && ({ ...p, upcoming: p.upcoming.map((x) => (x.id === c.id ? c : x)) }));

  const act = async (id: string, fn: (id: string) => Promise<LiveCard>) => {
    setBusy(id); setErr('');
    try { replace(await fn(id)); }
    catch (e) { setErr(extractApiError(e)); load(); }
    finally { setBusy(null); }
  };

  const hosting = page?.upcoming.filter((l) => l.isHost) ?? [];
  const others = page?.upcoming.filter((l) => !l.isHost) ?? [];

  const card = (l: LiveCard) => {
    const txt = liveText(l, ar);
    const open = serverNowMs() >= new Date(l.joinOpensAt).getTime();
    const started = serverNowMs() >= new Date(l.startAt).getTime() || l.status === 'LIVE';
    const full = l.seatsLeft <= 0;
    const canEnter = l.isHost || page?.staff || l.isRegistered;
    const test = l.audience === 'STAFF';
    // Test lives: staff book to try the flow. Other lives: members with an active membership.
    const canBook = !l.isHost && !l.isRegistered && (test ? !!page?.staff : !page?.staff && !!page?.premium);
    // Questions open with the announcement: the host prepares the answers before the live.
    const prepares = l.isHost || !!page?.staff;
    const canQuestion = l.status !== 'ENDED' && l.status !== 'CANCELLED' && (prepares || !!page?.premium);
    return (
      <article key={l.id} className="lv-card">
        <div className="lv-card__cover">
          {l.coverUrl ? <img src={l.coverUrl} alt="" loading="lazy" /> : <span className="lv-card__cover-mark">SARALÖWE · LIVE</span>}
          <span className="lv-card__badge">
            <StatusPill status={l.status} />
            {test && <> <span className="lv-pill lv-pill--test">{t('lives.testBadge', 'Test · staff only')}</span></>}
          </span>
        </div>
        <div className="lv-card__body">
          <h3>{txt.title}</h3>
          <div className="lv-card__host">
            <Avatar name={l.hostName} src={l.hostAvatar} />
            <span>{t('lives.withHost', { name: l.hostName, defaultValue: 'With {{name}}' })}</span>
          </div>
          <div className="lv-card__when"><i className="isax isax-calendar-1" aria-hidden="true" />{fmtWhen(l.startAt, ar)}</div>
          {txt.description && <p className="lv-card__desc">{txt.description}</p>}
          {!started && <Countdown to={l.startAt} />}
          <div>
            <div className="lv-seats" aria-hidden="true"><span style={{ width: `${Math.min(100, (l.registered / Math.max(1, l.capacity)) * 100)}%` }} /></div>
            <div className="lv-card__meta" style={{ marginTop: 6 }}>
              <span>{full ? t('lives.full', 'Full') : t('lives.seatsLeft', { count: l.seatsLeft, defaultValue: '{{count}} seats left' })}</span>
              {l.isRegistered && <span className="lv-pill lv-pill--mine">{t('lives.yourSeat', 'Your seat is booked')}</span>}
              {l.isHost && <span className="lv-pill lv-pill--mine">{t('lives.youHost', 'You host this live')}</span>}
            </div>
          </div>
          <div className="lv-card__actions">
            {canEnter && (
              <button type="button" className={`lv-btn ${l.status === 'LIVE' ? 'lv-btn--live' : 'lv-btn--gold'}`}
                      disabled={!open} onClick={() => navigate(roomLink(l.id))}>
                {l.isHost ? t('lives.openStudio', 'Open my studio')
                  : l.status === 'LIVE' ? t('lives.joinNow', 'Join the live')
                  : open ? t('lives.enterRoom', 'Enter the room') : t('lives.roomOpensSoon', 'Room opens 15 min before')}
              </button>
            )}
            {canBook && (
              <button type="button" className="lv-btn lv-btn--gold" disabled={full || busy === l.id}
                      onClick={() => act(l.id, liveService.register)}>
                {full ? t('lives.full', 'Full') : t('lives.register', 'Book my seat')}
              </button>
            )}
            {l.isRegistered && !started && (
              <button type="button" className="lv-btn lv-btn--line" disabled={busy === l.id}
                      onClick={() => { if (window.confirm(t('lives.cancelConfirm', 'Give up your seat? Someone else can take it.'))) act(l.id, liveService.unregister); }}>
                {t('lives.cancelSeat', 'Cancel my seat')}
              </button>
            )}
            {!l.isHost && !page?.staff && !page?.premium && (
              <Link to={all_routes.pricingPlan} className="lv-btn lv-btn--dark">{t('lives.becomePremium', 'Become a member to join')}</Link>
            )}
            {canQuestion && (
              <button type="button" className={`lv-btn ${prepares && l.questions > 0 ? 'lv-btn--dark' : 'lv-btn--line'}`}
                      aria-expanded={openQ === l.id} onClick={() => setOpenQ((o) => (o === l.id ? null : l.id))}>
                {prepares
                  ? t('lives.q.hostButton', { count: l.questions, defaultValue: 'Questions ({{count}})' })
                  : t('lives.q.askButton', 'Ask the chef a question')}
              </button>
            )}
          </div>
          {canQuestion && openQ === l.id && (
            <LiveQuestions liveId={l.id} startAt={l.startAt}
                           onCount={(n) => setPage((p) => p && ({ ...p, upcoming: p.upcoming.map((x) => (x.id === l.id ? { ...x, questions: n } : x)) }))} />
          )}
        </div>
      </article>
    );
  };

  return (
    <LuxuryDashboardLayout>
      <div className="lv">
        <div className="lv__head">
          <div>
            <h1>{t('lives.title', 'Lives')}</h1>
            <p>{t('lives.sub', 'Bake live with our chefs: watch, ask your questions and get answers in real time. Seats are limited so every live stays smooth.')}</p>
          </div>
          <button type="button" className="lv-btn lv-btn--line" onClick={load}>{t('lives.refresh', 'Refresh')}</button>
        </div>

        {err && <p className="lv__err" role="alert">{err}</p>}

        {page && !page.premium && !page.staff && (
          <div className="lv-premium">
            <div>
              <h2>{t('lives.premiumTitle', 'Lives are for members')}</h2>
              <p>{t('lives.premiumText', 'With an active membership you book your seat in every live, ask the chef your questions and watch as many lives as you like.')}</p>
            </div>
            <Link to={all_routes.pricingPlan} className="lv-btn lv-btn--gold">{t('lives.seePlans', 'See the membership')}</Link>
          </div>
        )}

        {hosting.length > 0 && (
          <>
            <h2 className="lv__section-title">{t('lives.hosting', 'Lives you host')}</h2>
            <p className="lv__note">{t('lives.hostNote', 'Your studio opens one hour before the start: test your camera and sound, then press Go live. Members are told the moment you go live.')}</p>
            <div className="lv-grid">{hosting.map(card)}</div>
          </>
        )}

        {page && (
          <>
            {hosting.length > 0 && <h2 className="lv__section-title">{t('lives.upcoming', 'Upcoming lives')}</h2>}
            {others.length === 0 ? (
              <div className="lx-card">
                <LxEmptyState icon="isax-video" title={t('lives.none', 'No live is planned right now.')}
                              text={t('lives.noneText', 'You will get a notification as soon as the next one is announced.')} />
              </div>
            ) : <div className="lv-grid">{others.map(card)}</div>}
          </>
        )}

        {page && page.past.length > 0 && (
          <>
            <h2 className="lv__section-title">{t('lives.past', 'Past lives')}</h2>
            <div className="lv-past">
              {page.past.map((l) => (
                <div key={l.id} className="lv-past__row">
                  <span><b>{liveText(l, ar).title}</b> · {l.hostName}</span>
                  <span>{fmtWhen(l.startAt, ar)}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </LuxuryDashboardLayout>
  );
};

export default LivesPage;
