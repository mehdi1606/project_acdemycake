/**
 * FeedSidebar — the desktop side column of the community: you, top members, the challenge.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../../../services/api/axios.config';
import { BADGES } from '../../../../config/badges';
import BadgeAvatar from '../../../../components/BadgeAvatar';
import MemberBadgeAvatar from '../../../../components/MemberBadgeAvatar';
import { memberProfilePath } from '../../../../components/MemberLink';
import { getFileUrl, getImageUrl } from '../../../../environment';
import { all_routes } from '../../../router/all_routes';
import { useAppSelector } from '../../../../core/redux/hooks';

interface Member { id: string; fullName: string; avatarUrl?: string | null; badgeId: number }

const FeedSidebar: React.FC = () => {
  const { t } = useTranslation();
  const { user, isAuthenticated } = useAppSelector((s) => s.auth);
  const [top, setTop] = useState<Member[]>([]);

  useEffect(() => {
    if (!isAuthenticated) return;
    api.get<{ topBadges: Member[] }>('/members/leaderboard')
      .then((r) => setTop((r.data.topBadges || []).slice(0, 5)))
      .catch(() => setTop([]));
  }, [isAuthenticated]);

  return (
    <aside className="cf-side">
      {user && (
        <div className="cf-side__me">
          <MemberBadgeAvatar avatarUrl={getImageUrl(user.avatarUrl, 256) ?? undefined} name={user.fullName} userId={String(user.id)} role={user.role} size="md" />
          <div>
            <strong>{user.fullName}</strong>
            <Link to={memberProfilePath(String(user.id))}>{t('member.viewMine', 'See my profile as others see it')}</Link>
          </div>
        </div>
      )}

      {top.length > 0 && (
        <section className="cf-side__box">
          <div className="cf-side__title">
            <span>{t('members.topTitle', 'Top badges')}</span>
            <Link to={all_routes.members}>{t('communityFeed.seeAll', 'See all')}</Link>
          </div>
          <ul>
            {top.map((m) => {
              const b = BADGES[Math.min(BADGES.length, Math.max(1, m.badgeId)) - 1];
              return (
                <li key={m.id}>
                  <Link to={memberProfilePath(m.id)} className="cf-side__member">
                    <BadgeAvatar avatarUrl={getImageUrl(m.avatarUrl, 256) ?? undefined} name={m.fullName} badge={b} size="sm" />
                    <span>
                      <strong dir="auto">{m.fullName}</strong>
                      <small style={{ color: b.color }}>{t(b.nameKey)}</small>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Link to={all_routes.challenge} className="cf-side__challenge">
        <span className="cf-side__year">2027</span>
        <span>
          <strong>{t('communityFeed.challengeTitle', 'The New Year Cake Challenge')}</strong>
          <small>{t('communityFeed.challengeText', 'Enter your cake and vote for your favourites')}</small>
        </span>
      </Link>
    </aside>
  );
};

export default FeedSidebar;
