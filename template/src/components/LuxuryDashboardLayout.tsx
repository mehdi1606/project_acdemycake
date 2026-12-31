import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import LuxuryTopbar from './LuxuryTopbar';
import LuxurySidebar from './LuxurySidebar';
import WhatsNewModal from './WhatsNewModal';
import AvatarRequiredModal from './avatar/AvatarRequiredModal';
import { useAppDispatch } from '../core/redux/hooks';
import { fetchCurrentUser } from '../core/redux/authSlice';
import { ChallengeDashboardCard } from './challenge/ChallengeBanners';
import MessagingAnnouncement from './MessagingAnnouncement';
import PushOptIn from './PushOptIn';
import MemberOfferPrompt from './promo/MemberOfferPrompt';
import DashboardTabBar from './DashboardTabBar';
import BackButton from './BackButton';
import HelpAssistant from './help/LazyHelpAssistant';
import { useLocation } from 'react-router-dom';
import { all_routes } from '../feature-module/router/all_routes';

/** The home of each role: no back button there. */
const HOMES = [all_routes.studentDashboard, all_routes.instructorDashboard, all_routes.adminDashboard, all_routes.brandSpace];

const USER_REFRESH_INTERVAL = 2 * 60 * 1000; // 2 minutes

interface LuxuryDashboardLayoutProps {
  children: React.ReactNode;
}

const LuxuryDashboardLayout: React.FC<LuxuryDashboardLayoutProps> = ({ children }) => {
  const { t } = useTranslation()
  const dispatch = useAppDispatch();
  const [sidebarCollapsed,  setSidebarCollapsed]  = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const lastRefresh = useRef(0);
  const { pathname } = useLocation();
  const isHome = HOMES.includes(pathname.replace(/\/+$/, ''));

  useEffect(() => {
    const now = Date.now();
    if (now - lastRefresh.current > USER_REFRESH_INTERVAL) {
      lastRefresh.current = now;
      dispatch(fetchCurrentUser());
    }
  }, [dispatch, children]);

  const handleSidebarToggle = () => {
    if (window.innerWidth < 992) {
      setMobileSidebarOpen((prev) => !prev);
    } else {
      setSidebarCollapsed((prev) => !prev);
    }
  };

  /* Close mobile sidebar on resize to desktop */
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 992) setMobileSidebarOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div
      className={[
        'luxury-dashboard',
        sidebarCollapsed  ? 'sidebar-collapsed'    : '',
        mobileSidebarOpen ? 'mobile-sidebar-open'  : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ ['--lx-crest' as string]: `url(${process.env.PUBLIC_URL}/assets/img/Logos/saralowe-lions-crimson.svg)` }}
    >
      {/* Fixed top bar */}
      <LuxuryTopbar onSidebarToggle={handleSidebarToggle} />
      {/* One-time "What's new" patch notes after an update */}
      <WhatsNewModal />
      {/* A profile photo is mandatory: members without one are asked to add it */}
      <AvatarRequiredModal />

      {/* Below the topbar: sidebar + content */}
      <div className="luxury-body">
        {/* Mobile overlay — tapping it closes the sidebar */}
        {mobileSidebarOpen && (
          <div
            className="sidebar-mobile-overlay"
            onClick={() => setMobileSidebarOpen(false)}
          />
        )}

        {/* Collapsible sidebar */}
        <LuxurySidebar
          collapsed={sidebarCollapsed}
          onToggle={handleSidebarToggle}
        />

        {/* Page content */}
        <main className="luxury-main">{!isHome && <div className="sl-dashback"><BackButton /></div>}<MemberOfferPrompt /><MessagingAnnouncement /><PushOptIn variant="banner" /><ChallengeDashboardCard />{children}</main>
      </div>

      {/* Phones: the app-style bottom tab bar */}
      <DashboardTabBar onMenu={handleSidebarToggle} menuOpen={mobileSidebarOpen} />

      {/* Help assistant bubble (sits above the WhatsApp button) */}
      <HelpAssistant variant="dashboard" />

      {/* Floating WhatsApp community button */}
      <a
        href="https://chat.whatsapp.com/GYeg9kfflBBLhInu1ghzJM"
        target="_blank"
        rel="noopener noreferrer"
        className="lx-whatsapp-fab"
        aria-label="WhatsApp Group"
        title={t('common.whatsappGroup', 'Join our WhatsApp group')}
        style={{
          position: 'fixed',
          bottom: 24,
          insetInlineEnd: 24,
          zIndex: 1040,
          width: 56,
          height: 56,
          borderRadius: '50%',
          background: '#25D366',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 8px 24px rgba(37,211,102,0.4)',
          textDecoration: 'none',
          transition: 'transform 0.25s ease, box-shadow 0.25s ease',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'scale(1.1)';
          e.currentTarget.style.boxShadow = '0 12px 32px rgba(37,211,102,0.55)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'scale(1)';
          e.currentTarget.style.boxShadow = '0 8px 24px rgba(37,211,102,0.4)';
        }}
      >
        <i className="fa-brands fa-whatsapp" style={{ fontSize: 30, color: '#fff' }} />
      </a>
    </div>
  );
};

export default LuxuryDashboardLayout;
