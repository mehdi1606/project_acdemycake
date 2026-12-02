/**
 * MembersPage — /members (signed-in members only)
 *
 * The academy's members: search by name, highest badges first, and a leaderboard
 * (top badges, most active this month). Every card opens the member's profile,
 * where they can be messaged.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../services/api/axios.config';
import { BADGES } from '../../config/badges';
import BadgeAvatar from '../../components/BadgeAvatar';
import { getFileUrl, getImageUrl } from '../../environment';
import { memberProfilePath } from '../../components/MemberLink';
import './members-page.css';

interface Member {
  id: string;
  fullName: string;
  avatarUrl?: string | null;
  role: 'STUDENT' | 'INSTRUCTOR' | 'ADMIN';
  badgeId: number;
  badgeEarned: boolean;
  memberSince?: string;
  completedCourses: number;
  certificates: number;
  contributions: number;
  monthActivity: number;
}

const PAGE = 24;
type RoleFilter = '' | 'STUDENT' | 'INSTRUCTOR';

const badgeOf = (m: Member) => BADGES[Math.min(BADGES.length, Math.max(1, m.badgeId)) - 1];

const MembersPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<Member[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<RoleFilter>('');
  const [loading, setLoading] = useState(true);
  const [board, setBoard] = useState<{ topBadges: Member[]; mostActive: Member[] } | null>(null);
  const debounce = useRef<number | undefined>(undefined);

  const load = useCallback(async (q: string, r: RoleFilter, p: number) => {
    setLoading(true);
    try {
      const res = await api.get<{ content: Member[]; totalElements: number }>('/members', {
        params: { search: q || undefined, role: r || undefined, page: p, size: PAGE },
      });
      setRows((prev) => (p === 0 ? res.data.content : [...prev, ...res.data.content]));
      setTotal(res.data.totalElements);
    } catch {
      if (p === 0) setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(query, role, page); }, [load, query, role, page]);

  useEffect(() => {
    api.get<{ topBadges: Member[]; mostActive: Member[] }>('/members/leaderboard')
      .then((r) => setBoard(r.data))
      .catch(() => setBoard(null));
  }, []);

  const onSearch = (v: string) => {
    setSearch(v);
    window.clearTimeout(debounce.current);
    debounce.current = window.setTimeout(() => { setPage(0); setQuery(v.trim()); }, 300);
  };
  const pickRole = (r: RoleFilter) => { setRole(r); setPage(0); };

  const since = (iso?: string) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString(i18n.language === 'ar' ? 'ar-MA' : i18n.language, { month: 'long', year: 'numeric' });
    } catch { return ''; }
  };
  const monthName = (() => {
    try { return new Date().toLocaleDateString(i18n.language === 'ar' ? 'ar-MA' : i18n.language, { month: 'long' }); } catch { return ''; }
  })();

  const Board: React.FC<{ title: string; sub: string; list: Member[]; metric: (m: Member) => string }> = ({ title, sub, list, metric }) => (
    <section className="mbr-board">
      <div className="mbr-board__head">
        <h2>{title}</h2>
        <p>{sub}</p>
      </div>
      {list.length === 0 ? (
        <p className="mbr-board__empty">{t('members.boardEmpty', 'Nobody yet. It could be you.')}</p>
      ) : (
        <ol className="mbr-board__list">
          {list.map((m, i) => {
            const b = badgeOf(m);
            return (
              <li key={m.id}>
                <Link to={memberProfilePath(m.id)} className="mbr-board__row">
                  <span className={`mbr-rank${i < 3 ? ` mbr-rank--${i + 1}` : ''}`}>{i + 1}</span>
                  <BadgeAvatar avatarUrl={getImageUrl(m.avatarUrl, 256) ?? undefined} name={m.fullName} badge={b} size="sm" />
                  <span className="mbr-board__name" dir="auto">{m.fullName}</span>
                  <span className="mbr-board__metric">{metric(m)}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );

  return (
    <div className="mbr">
      <section className="mbr-hero">
        <div className="mbr-wrap">
          <p className="mbr-kicker">{t('members.kicker', 'The SARALÖWE community')}</p>
          <h1>{t('members.title', 'Members')}</h1>
          <p className="mbr-lead">{t('members.lead', 'Find a fellow pastry chef, see how far they have come, and send them a message.')}</p>
          <label className="mbr-search">
            <i className="isax isax-search-normal-1" aria-hidden="true" />
            <input value={search} onChange={(e) => onSearch(e.target.value)} placeholder={t('members.search', 'Search by name')} aria-label={t('members.search', 'Search by name')} />
          </label>
        </div>
      </section>

      <div className="mbr-wrap mbr-body">
        {board && !query && (
          <div className="mbr-boards">
            <Board
              title={t('members.topTitle', 'Top badges')}
              sub={t('members.topSub', 'The students highest on the badge ladder')}
              list={board.topBadges}
              metric={(m) => t(badgeOf(m).nameKey)}
            />
            <Board
              title={t('members.activeTitle', 'Most active in {{month}}', { month: monthName })}
              sub={t('members.activeSub', 'Lessons finished and community posts this month')}
              list={board.mostActive}
              metric={(m) => t('members.activityCount', { count: m.monthActivity, defaultValue: '{{count}} activities' })}
            />
          </div>
        )}

        <div className="mbr-tools">
          <h2>{query ? t('members.results', 'Results') : t('members.everyone', 'Everyone')} <span>{total}</span></h2>
          <div className="mbr-filter" role="tablist">
            {([['', t('members.all', 'All')], ['STUDENT', t('members.students', 'Students')], ['INSTRUCTOR', t('members.instructors', 'Instructors')]] as [RoleFilter, string][]).map(([k, l]) => (
              <button key={k || 'all'} type="button" role="tab" aria-selected={role === k} className={role === k ? 'is-on' : ''} onClick={() => pickRole(k)}>{l}</button>
            ))}
          </div>
        </div>

        {rows.length === 0 && !loading ? (
          <p className="mbr-empty">{t('members.none', 'No member matches this search.')}</p>
        ) : (
          <div className="mbr-grid">
            {rows.map((m) => {
              const b = badgeOf(m);
              return (
                <Link key={m.id} to={memberProfilePath(m.id)} className="mbr-card">
                  <BadgeAvatar avatarUrl={getImageUrl(m.avatarUrl, 256) ?? undefined} name={m.fullName} badge={b} size="lg" />
                  <span className="mbr-card__name" dir="auto">{m.fullName}</span>
                  <span className="mbr-card__badge" style={{ color: b.color }}>{t(b.nameKey)}{!m.badgeEarned ? ` · ${t('member.inProgress', 'in progress')}` : ''}</span>
                  <span className="mbr-card__meta">
                    {m.role === 'STUDENT'
                      ? t('members.coursesDone', { count: m.completedCourses, defaultValue: '{{count}} courses completed' })
                      : m.role === 'INSTRUCTOR' ? t('member.roleInstructor', 'Instructor') : t('member.roleAdmin', 'SARALÖWE team')}
                  </span>
                  {m.memberSince && <span className="mbr-card__since">{t('member.since', 'Member since {{date}}', { date: since(m.memberSince) })}</span>}
                </Link>
              );
            })}
          </div>
        )}

        {rows.length < total && (
          <div className="mbr-more">
            <button type="button" onClick={() => setPage((p) => p + 1)} disabled={loading}>
              {loading ? t('common.loading', 'Loading…') : t('members.more', 'Show more members')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default MembersPage;
