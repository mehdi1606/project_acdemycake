/**
 * A member's photo with their REAL badge in the corner (not just the role badge).
 * Same props as BadgeAvatar, plus the member's id and role.
 */
import React from 'react';
import BadgeAvatar from './BadgeAvatar';
import { useTranslation } from 'react-i18next';
import { useMemberAwards, useMemberBadge } from '../services/api/memberBadges';
import { knownAwards, awardSrcSet } from '../config/awards';

interface Props {
  userId?: string | null;
  role?: string | null;
  avatarUrl?: string | null;
  name?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  style?: React.CSSProperties;
}

const AWARD_SIZE = { sm: 20, md: 24, lg: 28 } as const;

const MemberBadgeAvatar: React.FC<Props> = ({ userId, role, ...rest }) => {
  const { t } = useTranslation();
  const badge = useMemberBadge(userId, role);
  const award = knownAwards(useMemberAwards(userId))[0];
  if (!award) return <BadgeAvatar {...rest} badge={badge} />;
  const px = AWARD_SIZE[rest.size || 'md'];
  // The latest award sits on the photo's other top corner, like a medal pinned on.
  return (
    <span style={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}>
      <BadgeAvatar {...rest} badge={badge} />
      <img src={award.image} srcSet={awardSrcSet(award.image)} sizes={`${px}px`} width={px} height={px}
        alt={t(award.titleKey, award.titleDefault)} title={t(award.titleKey, award.titleDefault)}
        style={{ position: 'absolute', top: -6, insetInlineStart: -6, width: px, height: px, filter: 'drop-shadow(0 1px 2px rgba(0,0,0,.35))', pointerEvents: 'auto' }} />
    </span>
  );
};

export default MemberBadgeAvatar;
