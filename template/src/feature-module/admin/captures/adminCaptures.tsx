/**
 * Admin: screenshot attempts on protected pages and yellow cards.
 * The site only sees computer keyboard shortcuts; the admin decides whether an attempt earns a card
 * (or gives one by hand for a leaked capture found elsewhere). At 3 cards a member is marked
 * "to ban" and the admin bans them here.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../../components/LuxuryDashboardLayout';
import LxEmptyState from '../../../components/LxEmptyState';
import MemberLink from '../../../components/MemberLink';
import { extractApiError } from '../../../services/api/error.utils';
import adminService from '../../../services/api/admin.service';
import {
  CAPTURE_BAN_AT, CaptureEvent, CaptureKind, CaptureMember, captureService,
} from '../../../services/api/capture.service';
import '../challenge/adminChallenge.css';

type Tab = 'NEW' | 'ALL' | 'MEMBERS' | 'LEAK';

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');

const Cards: React.FC<{ n: number }> = ({ n }) => (
  <span aria-label={`${n} / ${CAPTURE_BAN_AT}`} style={{ display: 'inline-flex', gap: 3, verticalAlign: 'middle' }}>
    {Array.from({ length: CAPTURE_BAN_AT }).map((_, i) => (
      <span key={i} style={{
        width: 12, height: 16, borderRadius: 2,
        background: i < n ? '#E8B730' : 'rgba(101, 28, 50, 0.1)',
        boxShadow: i < n ? 'inset 0 0 0 1px rgba(133, 90, 14, 0.45)' : 'none',
      }} />
    ))}
  </span>
);

const AdminCaptures: React.FC = () => {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('NEW');
  const [events, setEvents] = useState<CaptureEvent[]>([]);
  const [toReview, setToReview] = useState(0);
  const [members, setMembers] = useState<CaptureMember[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [confirmBan, setConfirmBan] = useState<string | null>(null);

  const kindLabel = (k: CaptureKind) => ({
    PRINT_SCREEN: t('adminCaptures.kindPrint', 'Print Screen key'),
    WIN_SHIFT_S: t('adminCaptures.kindWin', 'Windows + Shift (+ S)'),
    MAC_SHIFT_3: t('adminCaptures.kindMac3', 'Mac: Cmd + Shift + 3'),
    MAC_SHIFT_4: t('adminCaptures.kindMac4', 'Mac: Cmd + Shift + 4'),
    MAC_SHIFT_5: t('adminCaptures.kindMac5', 'Mac: Cmd + Shift + 5 (recording)'),
  }[k] ?? k);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ev, mem] = await Promise.all([
        captureService.events(tab === 'ALL' ? 'ALL' : 'NEW', search, 0, 100),
        captureService.members(),
      ]);
      setEvents(ev?.content || []);
      setToReview(ev?.toReview || 0);
      setMembers(mem);
      setErr('');
    } catch (e) {
      setErr(extractApiError(e));
    } finally {
      setLoading(false);
    }
  }, [tab, search]);

  useEffect(() => { load(); }, [load]);

  const defaultReason = (e: CaptureEvent) => {
    const what = e.lesson ? `${e.lesson}${e.course ? ` (${e.course})` : ''}` : e.ebook || e.page || '';
    return t('adminCaptures.defaultReason', {
      kind: kindLabel(e.kind), what, when: fmt(e.createdAt),
      defaultValue: 'Screenshot attempt ({{kind}}) on {{what}}, {{when}}',
    });
  };

  const giveCard = async (e: CaptureEvent) => {
    setBusy(e.id); setMsg('');
    try {
      const r = await captureService.giveCard({ eventId: e.id, reason: (reasons[e.id] ?? '').trim() || defaultReason(e) });
      setMsg(r.toBan
        ? t('adminCaptures.cardGivenBan', { name: e.name, count: r.cards, defaultValue: '{{name}} now has {{count}} cards and can be banned (Members with cards tab).' })
        : t('adminCaptures.cardGiven', { name: e.name, count: r.cards, defaultValue: 'Yellow card sent to {{name}} ({{count}} of 3). They got a notification and an email.' }));
      await load();
    } catch (x) {
      setErr(extractApiError(x));
    } finally {
      setBusy(null);
    }
  };

  const dismiss = async (e: CaptureEvent) => {
    setBusy(e.id); setMsg('');
    try {
      await captureService.dismiss(e.id);
      await load();
    } catch (x) {
      setErr(extractApiError(x));
    } finally {
      setBusy(null);
    }
  };

  const ban = async (m: CaptureMember) => {
    setBusy(m.userId); setMsg('');
    try {
      await adminService.banUser(m.userId, t('adminCaptures.banReason', { count: m.cards, defaultValue: 'Captured protected content ({{count}} yellow cards)' }));
      setConfirmBan(null);
      setMsg(t('adminCaptures.banned', { name: m.name, defaultValue: '{{name}} is banned. Their sessions were ended.' }));
      await load();
    } catch (x) {
      setErr(extractApiError(x));
    } finally {
      setBusy(null);
    }
  };

  const toBan = members.filter((m) => m.toBan).length;

  return (
    <LuxuryDashboardLayout>
      <div className="cha">
        <div className="cha__head">
          <div>
            <h1>{t('adminCaptures.title', 'Screenshot attempts')}</h1>
            <p style={{ maxWidth: 760 }}>
              {t('adminCaptures.sub', 'Members who pressed a screenshot shortcut on a lesson or an ebook. Only computer shortcuts can be seen: phones never tell a website about screenshots or recordings, so for those the watermark (name and email on every page) shows who leaked, and you can give a card by hand.')}
            </p>
          </div>
          <button type="button" className="cha-btn cha-btn--line" onClick={load}>{t('challengeAdmin.refresh', 'Refresh')}</button>
        </div>

        <div className="cha__tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'NEW'} className={tab === 'NEW' ? 'is-on' : ''} onClick={() => setTab('NEW')}>
            {t('adminCaptures.tabNew', 'To review')}<span>{toReview}</span>
          </button>
          <button role="tab" aria-selected={tab === 'ALL'} className={tab === 'ALL' ? 'is-on' : ''} onClick={() => setTab('ALL')}>
            {t('adminCaptures.tabAll', 'All attempts')}
          </button>
          <button role="tab" aria-selected={tab === 'MEMBERS'} className={tab === 'MEMBERS' ? 'is-on' : ''} onClick={() => setTab('MEMBERS')}>
            {t('adminCaptures.tabMembers', 'Members with cards')}<span>{toBan > 0 ? `${toBan} ⚑` : members.length}</span>
          </button>
          <button role="tab" aria-selected={tab === 'LEAK'} className={tab === 'LEAK' ? 'is-on' : ''} onClick={() => setTab('LEAK')}>
            {t('adminCaptures.tabLeak', 'Card for a leak')}
          </button>
        </div>

        {err && <p className="cha__err" role="alert">{err}</p>}
        {msg && <p className="cha-row__note" role="status" style={{ margin: 0 }}>{msg}</p>}

        {(tab === 'NEW' || tab === 'ALL') && (
          <>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('adminCaptures.search', 'Search a member by name or email')}
              className="form-control"
              style={{ maxWidth: 360, borderRadius: 999 }}
            />
            {loading ? <p className="cha__empty">{t('common.loading', 'Loading…')}</p> : events.length === 0 ? (
              <div className="lx-card">
                <LxEmptyState
                  icon="isax-camera"
                  title={tab === 'NEW' ? t('adminCaptures.emptyNew', 'Nothing to review.') : t('adminCaptures.emptyAll', 'No screenshot attempts yet.')}
                  text={t('adminCaptures.emptyText', 'When a member presses a screenshot shortcut on a lesson or an ebook, it appears here.')}
                />
              </div>
            ) : (
              <div className="cha__list">
                {events.map((e) => (
                  <article key={e.id} className="cha-row" style={{ gridTemplateColumns: '1fr' }}>
                    <div>
                      <div className="cha-row__top">
                        <h3 style={{ fontSize: '1.05rem' }}>
                          <MemberLink id={e.userId} name={e.name} style={{ color: 'inherit' }}>{e.name}</MemberLink>
                        </h3>
                        <Cards n={e.cards} />
                        {e.banned && <span className="cha-pill cha-pill--rejected">{t('adminCaptures.isBanned', 'Banned')}</span>}
                        {tab === 'ALL' && (
                          <span className={`cha-pill ${e.status === 'CARDED' ? 'cha-pill--approved' : e.status === 'DISMISSED' ? 'cha-pill--none' : 'cha-pill--pending'}`}>
                            {e.status === 'CARDED' ? t('adminCaptures.stCarded', 'Card given') : e.status === 'DISMISSED' ? t('adminCaptures.stDismissed', 'Not a capture') : t('adminCaptures.stNew', 'To review')}
                          </span>
                        )}
                      </div>
                      <p className="cha-row__who">{e.email}</p>
                      <p className="cha-row__desc" style={{ marginTop: 6 }}>
                        <b>{kindLabel(e.kind)}</b>
                        {' · '}
                        {e.lesson ? <>{e.lesson}{e.course && <span style={{ color: 'rgba(43,15,30,0.6)' }}> — {e.course}</span>}</> : e.ebook ? <>{t('adminCaptures.ebook', 'Ebook')}: {e.ebook}</> : e.page}
                      </p>
                      <p className="cha-row__meta">{fmt(e.createdAt)}{e.device ? ` · ${e.device}` : ''}</p>
                      {e.status === 'NEW' && (
                        <>
                          <textarea
                            rows={2}
                            value={reasons[e.id] ?? ''}
                            placeholder={defaultReason(e)}
                            onChange={(x) => setReasons((r) => ({ ...r, [e.id]: x.target.value }))}
                            aria-label={t('adminCaptures.reasonLabel', 'Reason shown in the email (optional)')}
                          />
                          <div className="cha-row__actions">
                            <button type="button" className="cha-btn cha-btn--ok" disabled={busy === e.id} onClick={() => giveCard(e)}>
                              {t('adminCaptures.giveCard', 'Give a yellow card')}
                            </button>
                            <button type="button" className="cha-btn cha-btn--line" disabled={busy === e.id} onClick={() => dismiss(e)}>
                              {t('adminCaptures.dismiss', 'Not a capture')}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'MEMBERS' && (
          loading ? <p className="cha__empty">{t('common.loading', 'Loading…')}</p> : members.length === 0 ? (
            <div className="lx-card">
              <LxEmptyState icon="isax-shield-tick" title={t('adminCaptures.emptyMembers', 'No member has a card.')} text="" />
            </div>
          ) : (
            <div className="cha__list">
              {members.map((m) => (
                <article key={m.userId} className="cha-row" style={{ gridTemplateColumns: '1fr', boxShadow: m.toBan ? 'inset 0 0 0 2px rgba(101, 28, 50, 0.35), 0 20px 44px -24px rgba(40, 15, 25, 0.22)' : undefined }}>
                  <div>
                    <div className="cha-row__top">
                      <h3 style={{ fontSize: '1.05rem' }}>
                        <MemberLink id={m.userId} name={m.name} style={{ color: 'inherit' }}>{m.name}</MemberLink>
                      </h3>
                      <Cards n={m.cards} />
                      <b style={{ color: '#651C32' }}>{m.cards} / {CAPTURE_BAN_AT}</b>
                      {m.banned
                        ? <span className="cha-pill cha-pill--rejected">{t('adminCaptures.isBanned', 'Banned')}</span>
                        : m.toBan && <span className="cha-pill cha-pill--pending">⚑ {t('adminCaptures.toBan', 'To ban')}</span>}
                    </div>
                    <p className="cha-row__who">{m.email}</p>
                    <ul style={{ margin: '8px 0 0', paddingInlineStart: 18, fontSize: 13, color: 'rgba(43,15,30,0.8)' }}>
                      {m.history.map((c, i) => (
                        <li key={i}>
                          <b>{fmt(c.createdAt)}</b> · {c.source === 'LEAK' ? t('adminCaptures.srcLeak', 'Leak found') : t('adminCaptures.srcDetected', 'Shortcut detected')}
                          {' — '}{c.reason}{c.issuedBy ? <span style={{ color: 'rgba(43,15,30,0.55)' }}> ({c.issuedBy})</span> : null}
                        </li>
                      ))}
                    </ul>
                    {!m.banned && m.cards >= CAPTURE_BAN_AT && (
                      <div className="cha-row__actions">
                        {confirmBan === m.userId ? (
                          <>
                            <span style={{ fontSize: 13, color: '#651C32', alignSelf: 'center' }}>
                              {t('adminCaptures.banConfirm', 'Ban this account? They lose access at once.')}
                            </span>
                            <button type="button" className="cha-btn cha-btn--bad" disabled={busy === m.userId} onClick={() => ban(m)}>
                              {t('adminCaptures.banYes', 'Yes, ban')}
                            </button>
                            <button type="button" className="cha-btn cha-btn--line" onClick={() => setConfirmBan(null)}>
                              {t('common.cancel', 'Cancel')}
                            </button>
                          </>
                        ) : (
                          <button type="button" className="cha-btn cha-btn--bad" onClick={() => setConfirmBan(m.userId)}>
                            {t('adminCaptures.ban', 'Ban this account')}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )
        )}

        {tab === 'LEAK' && <LeakCard onDone={(text) => { setMsg(text); load(); }} />}
      </div>
    </LuxuryDashboardLayout>
  );
};

/** A card for a capture found elsewhere (Instagram, WhatsApp…): the watermark names the member. */
const LeakCard: React.FC<{ onDone: (msg: string) => void }> = ({ onDone }) => {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ id: string; fullName: string; email: string }[]>([]);
  const [who, setWho] = useState<{ id: string; fullName: string; email: string } | null>(null);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2 || who) { setFound([]); return; }
    const id = window.setTimeout(async () => {
      try {
        const r = await adminService.getUsers(0, 8, q.trim());
        setFound(((r as any)?.content || []).map((u: any) => ({ id: String(u.id), fullName: u.fullName, email: u.email })));
      } catch { setFound([]); }
    }, 300);
    return () => window.clearTimeout(id);
  }, [q, who]);

  const send = async () => {
    if (!who || !reason.trim()) return;
    setBusy(true); setErr('');
    try {
      const r = await captureService.giveCard({ userId: who.id, source: 'LEAK', reason: reason.trim() });
      onDone(t('adminCaptures.cardGiven', { name: who.fullName, count: r.cards, defaultValue: 'Yellow card sent to {{name}} ({{count}} of 3). They got a notification and an email.' }));
      setWho(null); setQ(''); setReason('');
    } catch (x) {
      setErr(extractApiError(x));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cmp">
      <div className="cmp__head">
        <h2>{t('adminCaptures.leakTitle', 'Card for a capture found elsewhere')}</h2>
        <p>{t('adminCaptures.leakSub', 'Found a screenshot or video of a course on Instagram, WhatsApp or elsewhere? The watermark on it shows the member’s name and email. Find them here and give the card.')}</p>
      </div>
      {who ? (
        <p style={{ margin: '0 0 10px' }}>
          <b>{who.fullName}</b> · {who.email}{' '}
          <button type="button" className="cha-btn cha-btn--line" onClick={() => setWho(null)}>{t('adminCaptures.change', 'Change')}</button>
        </p>
      ) : (
        <div style={{ position: 'relative', maxWidth: 420, marginBottom: 10 }}>
          <input type="search" className="form-control" style={{ borderRadius: 999 }} value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={t('adminCaptures.leakSearch', 'Name or email from the watermark')} />
          {found.length > 0 && (
            <ul className="lx-card" style={{ position: 'absolute', insetInline: 0, top: '110%', zIndex: 5, listStyle: 'none', margin: 0, padding: 6 }}>
              {found.map((u) => (
                <li key={u.id}>
                  <button type="button" className="cha-btn cha-btn--line" style={{ width: '100%', textAlign: 'start', borderRadius: 10, marginBottom: 4 }}
                    onClick={() => { setWho(u); setFound([]); }}>
                    {u.fullName} · <span style={{ fontWeight: 400 }}>{u.email}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <textarea
        rows={3}
        className="form-control"
        style={{ borderRadius: 14, maxWidth: 640 }}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={t('adminCaptures.leakReason', 'What was found and where (shown to the member in the email)')}
      />
      {err && <p className="cmp__msg" role="alert">{err}</p>}
      <div className="cha-row__actions" style={{ marginTop: 12 }}>
        <button type="button" className="cha-btn cha-btn--ok" disabled={!who || !reason.trim() || busy} onClick={send}>
          {t('adminCaptures.giveCard', 'Give a yellow card')}
        </button>
      </div>
    </div>
  );
};

export default AdminCaptures;
