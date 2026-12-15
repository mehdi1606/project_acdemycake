/**
 * "Back": returns to the page you came from inside the site, or, when you arrived from a link
 * (WhatsApp, a notification, a bookmark), to a sensible page instead of leaving the site.
 */
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../core/redux/hooks';
import { all_routes } from '../feature-module/router/all_routes';
import './backButton.css';

/** Each role's home in the dashboard. */
export const homeFor = (role?: string) =>
  role === 'ADMIN' ? all_routes.adminDashboard
    : role === 'INSTRUCTOR' ? all_routes.instructorDashboard
      : role === 'BRAND' ? all_routes.brandSpace
        : all_routes.studentDashboard;

interface Props {
  /** Where to go when there is no earlier page of the site to return to. Default: the user's home. */
  fallback?: string;
  /** 'light' on light pages, 'dark' on the burgundy heroes and players. */
  tone?: 'light' | 'dark';
  /** Icon only (small top bars). */
  compact?: boolean;
  className?: string;
}

const BackButton: React.FC<Props> = ({ fallback, tone = 'light', compact = false, className = '' }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const role = useAppSelector((s) => s.auth.user?.role);
  const goBack = () => {
    // React Router counts the pages opened inside the site: 0 means this is the first one.
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(fallback || homeFor(role), { replace: true });
  };
  const label = t('common.back', 'Back');
  return (
    <button type="button" onClick={goBack} aria-label={label} title={label}
            className={`sl-back sl-back--${tone}${compact ? ' sl-back--compact' : ''} ${className}`.trim()}>
      <i className="isax isax-arrow-left-2 sl-back__arrow" aria-hidden="true" />
      {!compact && <span>{label}</span>}
    </button>
  );
};

export default BackButton;
