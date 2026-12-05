/**
 * Wraps a setup or technical admin page: super admins see it, normal admins see a short note.
 * The server refuses these pages' data to normal admins as well.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from './LuxuryDashboardLayout';
import { useAppSelector } from '../core/redux/hooks';
import { all_routes } from '../feature-module/router/all_routes';

const SuperAdminOnly: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t } = useTranslation();
  const { user } = useAppSelector((s) => s.auth);
  if (!user || user.superAdmin) return <>{children}</>;
  return (
    <LuxuryDashboardLayout>
      <div style={{ display: 'grid', justifyItems: 'center', gap: 10, padding: '64px 20px', textAlign: 'center' }}>
        <i className="isax isax-lock" style={{ fontSize: 40, color: '#C5912C' }} />
        <h1 style={{ margin: 0, fontFamily: "'Playfair Display', Georgia, serif", fontSize: '1.7rem', color: '#651C32' }}>
          {t('superOnly.title', 'Super admins only')}
        </h1>
        <p style={{ margin: 0, maxWidth: 460, color: 'rgba(43, 15, 30, 0.62)' }}>
          {t('superOnly.text', 'This page is part of the platform setup. Ask a super admin if something here needs to change.')}
        </p>
        <Link to={all_routes.adminDashboard} className="mon-btn" style={{
          marginTop: 8, display: 'inline-flex', alignItems: 'center', height: 40, padding: '0 18px', borderRadius: 999,
          background: '#651C32', color: '#fff', fontWeight: 700, fontSize: 14, textDecoration: 'none',
        }}>
          {t('superOnly.back', 'Back to the dashboard')}
        </Link>
      </div>
    </LuxuryDashboardLayout>
  );
};

export default SuperAdminOnly;
