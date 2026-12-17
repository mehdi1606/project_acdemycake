/**
 * "For you": the first thing on every dashboard. It looks at what this person has going on
 * (a live now or coming, a booked seat, a live they host, the cake challenge, an assignment to
 * send, unread messages) and shows only what concerns them, most urgent first, each with one
 * button. Every source is read on its own: if one fails, the others still show.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../core/redux/hooks';
import { all_routes } from '../feature-module/router/all_routes';
import { liveService, LiveCard } from '../services/api/live.service';
import { challengeService } from '../services/api/challenge.service';
import { assignmentService } from '../services/api/assignment.service';
import { messageService } from '../services/api/message.service';
import { setServerNow, serverNowMs } from '../feature-module/lives/LiveParts';
import './for-you.css';
import { uiLocale } from '../utils/uiLocale';

type Tone = 'live' | 'gold' | 'rose' | 'plain';
interface Item { key: string; tone: Tone; icon: string; kicker: string; title: string; sub?: string; cta: string; to: string; rank: number }

const LIVE_SOON_DAYS = 21;
/** Dates in the page's language (not the phone's), in Morocco time. */
const loc = (ar: boolean) => ((ar ? 'ar-MA' : uiLocale()));
const fmtDay = (iso: string, ar: boolean) =>
  new Date(iso).toLocaleDateString(loc(ar), { day: 'numeric', month: 'long', timeZone: 'Africa/Casablanca' });
const fmtWhen = (iso: string, ar: boolean) =>
  new Date(iso).toLocaleString(loc(ar), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Casablanca' });

const ForYou: React.FC = () => {
  const { t, i18n } = useTranslation();
  const ar = (i18n.language || '').startsWith('ar');
  const user = useAppSelector((s) => s.auth.user);
  const role = user?.role || 'STUDENT';
  const isStudent = role === 'STUDENT';
  const isAdmin = role === 'ADMIN';
  const [items, setItems] = useState<Item[] | null>(null);

  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    const found: Item[] = [];
    const msgRoute = isAdmin ? all_routes.adminMessages : isStudent ? all_routes.studentMessage : all_routes.instructorMessage;
    const title = (l: LiveCard) => (ar && l.titleAr) || l.title;

    const lives = liveService.page().then((p) => {
      setServerNow(p.serverNow);
      const now = serverNowMs();
      const soon = p.upcoming
        .filter((l) => l.status === 'LIVE' || (l.status === 'SCHEDULED' && new Date(l.startAt).getTime() - now < LIVE_SOON_DAYS * 86400000))
        .sort((a, b) => a.startAt.localeCompare(b.startAt));
      soon.slice(0, 2).forEach((l, i) => {
        const when = fmtWhen(l.startAt, ar);
        if (l.status === 'LIVE' && (l.isRegistered || l.isHost || p.staff)) {
          found.push({ key: `live-${l.id}`, tone: 'live', icon: 'isax-video', rank: 0, kicker: t('forYou.liveNow', 'Live now'),
            title: title(l), cta: l.isHost ? t('forYou.goHost', 'Go to my live') : t('forYou.join', 'Join the live'), to: all_routes.liveRoom.replace(':id', l.id) });
        } else if (l.status === 'LIVE' && l.seatsLeft > 0 && p.premium) {
          found.push({ key: `live-${l.id}`, tone: 'live', icon: 'isax-video', rank: 0, kicker: t('forYou.liveNow', 'Live now'),
            title: title(l), cta: t('forYou.bookSeat', 'Book my seat'), to: all_routes.lives });
        } else if (l.isHost) {
          found.push({ key: `host-${l.id}`, tone: 'gold', icon: 'isax-video', rank: 1 + i, kicker: t('forYou.youHost', 'You host a live'),
            title: title(l), sub: `${when} · ${t('forYou.questionsToPrepare', { count: l.questions || 0, defaultValue: '{{count}} questions to prepare' })}`,
            cta: t('forYou.readQuestions', 'Read the questions'), to: all_routes.lives });
        } else if (l.isRegistered) {
          found.push({ key: `seat-${l.id}`, tone: 'gold', icon: 'isax-ticket', rank: 2 + i, kicker: t('forYou.seatBooked', 'Your seat is booked'),
            title: title(l), sub: when, cta: t('forYou.askChef', 'Ask the chef a question'), to: all_routes.lives });
        } else if (l.status === 'SCHEDULED' && l.seatsLeft > 0 && (p.premium || p.staff)) {
          found.push({ key: `new-${l.id}`, tone: 'rose', icon: 'isax-video-add', rank: 3 + i, kicker: t('forYou.newLive', 'New live with the chef'),
            title: title(l), sub: `${when} · ${t('forYou.seatsLeft', { count: l.seatsLeft, defaultValue: '{{count}} seats left' })}`,
            cta: t('forYou.bookSeat', 'Book my seat'), to: all_routes.lives });
        }
      });
    }).catch(() => undefined);

    const challenge = challengeService.current().then(async (c) => {
      if (!c) return;
      const until = (iso: string) => fmtDay(iso, ar);
      if (c.phase === 'UPCOMING' || c.phase === 'SUBMISSIONS') {
        const me = await challengeService.me(c.slug).catch(() => null);
        if (!me) return;
        if (!me.registered && me.canEnter) {
          found.push({ key: 'ch-join', tone: 'rose', icon: 'isax-cake', rank: 5, kicker: t('forYou.challenge', 'Cake challenge'),
            title: t('forYou.chJoin', 'Take part in the cake challenge'), sub: t('forYou.until', { date: until(c.submissionsCloseAt), defaultValue: 'Until {{date}}' }),
            cta: t('forYou.chJoinCta', 'Take part'), to: all_routes.challenge });
        } else if (me.registered && me.entry?.status === 'CHANGES_REQUESTED') {
          found.push({ key: 'ch-fix', tone: 'gold', icon: 'isax-cake', rank: 1, kicker: t('forYou.challenge', 'Cake challenge'),
            title: t('forYou.chFix', 'Your entry needs a change'), sub: me.entry.adminNote || undefined,
            cta: t('forYou.chFixCta', 'Fix my entry'), to: all_routes.challenge });
        } else if (me.registered && !me.entry && c.phase === 'SUBMISSIONS') {
          found.push({ key: 'ch-send', tone: 'gold', icon: 'isax-cake', rank: 2, kicker: t('forYou.challenge', 'Cake challenge'),
            title: t('forYou.chSend', 'Send the photos of your cake'), sub: t('forYou.before', { date: until(c.submissionsCloseAt), defaultValue: 'Before {{date}}' }),
            cta: t('forYou.chSendCta', 'Send my photos'), to: all_routes.challenge });
        }
      } else if (c.phase === 'VOTING') {
        found.push({ key: 'ch-vote', tone: 'rose', icon: 'isax-heart', rank: 4, kicker: t('forYou.challenge', 'Cake challenge'),
          title: t('forYou.chVote', 'Vote for your favourite cake'),
          sub: isStudent ? t('forYou.until', { date: until(c.votingCloseAt), defaultValue: 'Until {{date}}' }) : t('forYou.staffVote', 'Your vote counts 10 points'),
          cta: t('forYou.chVoteCta', 'Vote'), to: all_routes.challenge });
      }
    }).catch(() => undefined);

    const homework = isStudent ? assignmentService.getStudentAssignments(0, 30).then((r) => {
      const todo = (r.content || []).filter((a) => a.mySubmissionStatus === 'NONE' || a.myCanResubmit);
      if (!todo.length) return;
      const next = [...todo].sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9'))[0];
      found.push({ key: 'hw', tone: 'plain', icon: 'isax-document-text', rank: 6, kicker: t('forYou.homework', { count: todo.length, defaultValue: '{{count}} assignment(s) to send' }),
        title: (ar && next.titleAr) || next.title,
        sub: next.dueDate ? t('forYou.due', { date: fmtDay(next.dueDate, ar), defaultValue: 'Due {{date}}' }) : next.courseTitle,
        cta: t('forYou.openHomework', 'Open'), to: all_routes.studentAssignments });
    }).catch(() => undefined) : Promise.resolve();

    const messages = messageService.getUnreadCount().then((n) => {
      if (n > 0) found.push({ key: 'msg', tone: 'plain', icon: 'isax-message-text', rank: 7, kicker: t('forYou.messages', 'Messages'),
        title: t('forYou.unread', { count: n, defaultValue: '{{count}} unread message(s)' }), cta: t('forYou.read', 'Read'), to: msgRoute });
    }).catch(() => undefined);

    Promise.all([lives, challenge, homework, messages]).then(() => {
      if (alive) setItems([...found].sort((a, b) => a.rank - b.rank).slice(0, 4)); // the 4 most urgent: the course card stays close
    });
    return () => { alive = false; };
  }, [user, ar, isStudent, isAdmin, t]);

  if (!items || items.length === 0) return null;
  return (
    <section className="lx-foryou" aria-labelledby="lx-foryou-h">
      <h5 id="lx-foryou-h" className="lx-foryou__h">{t('forYou.title', 'For you today')}</h5>
      <ul className="lx-foryou__list">
        {items.map((it) => (
          <li key={it.key} className={`lx-foryou__item is-${it.tone}`}>
            <span className="lx-foryou__icon" aria-hidden="true">
              {it.tone === 'live' ? <span className="lx-foryou__dot" /> : <i className={`isax ${it.icon}`} />}
            </span>
            <span className="lx-foryou__body">
              <span className="lx-foryou__kicker">{it.kicker}</span>
              <strong className="lx-foryou__title">{it.title}</strong>
              {it.sub && <span className="lx-foryou__sub">{it.sub}</span>}
            </span>
            <Link to={it.to} className={`lx-btn ${it.tone === 'plain' ? 'lx-btn-outline' : 'lx-btn-gold'} lx-btn-sm lx-foryou__cta`}>{it.cta}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
};

export default ForYou;
