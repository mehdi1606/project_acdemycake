/**
 * A member's photo with their REAL badge in the corner (not just the role badge).
 * Same props as BadgeAvatar, plus the member's id and role.
 */
import React from 'react';
import BadgeAvatar from './BadgeAvatar';
import { useMemberBadge } from '../services/api/memberBadges';

interface Props {
  userId?: string | null;
  role?: string | null;
  avatarUrl?: string | null;
  name?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  style?: React.CSSProperties;
}

const MemberBadgeAvatar: React.FC<Props> = ({ userId, role, ...rest }) => {
  const badge = useMemberBadge(userId, role);
  return <BadgeAvatar {...rest} badge={badge} />;
};

export default MemberBadgeAvatar;
