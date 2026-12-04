import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../core/redux/hooks';
import { all_routes } from '../feature-module/router/all_routes';
import '../core/common/header/mobile-header.css';

/**
 * The bottom tab bar of the member space on phones, like a phone app:
 * the four places each role uses most, and "Menu" for everything else
 * (it opens the same side menu as the top button).
 */

const PHONE = '(max-width: 991.98px)';

const usePhone = () => {
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia(PHONE).matches);
  useEffect(() => {
    const mq = window.matchMedia(PHONE);
    const on = () => setPhone(mq.matches);
    on();
    mq.addEventListener ? mq.addEventListener('change', on) : mq.addListener(on);
    return () => { mq.removeEventListener ? mq.removeEventListener('change', on) : mq.removeListener(on); };
  }, []);
  return phone;
};

const DashboardTabBar: React.FC<{ onMenu: () => void; menuOpen: boolean }> = ({ onMenu, menuOpen }) => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const role = useAppSelector((s) => s.auth.user?.role);
  const phone = usePhone();

  useEffect(() => {
    if (!phone) return;
    document.body.classList.add('sl-has-tabbar');
    return () => document.body.classList.remove('sl-has-tabbar');
  }, [phone]);

  if (!phone) return null;

  const tabs =
    role === 'ADMIN' ? [
      { to: all_routes.adminDashboard, label: t('nav.home', 'Home'), icon: 'isax-home-2' },
      { to: all_routes.adminUsers, label: t('mobileNav.users', 'Users'), icon: 'isax-people' },
      { to: all_routes.adminCourses, label: t('nav.courses', 'Courses'), icon: 'isax-book' },
      { to: all_routes.adminMessages, label: t('sidebar.messages', 'Messages'), icon: 'isax-messages-3' },
    ] : role === 'BRAND' ? [
      { to: all_routes.brandSpace, label: t('sidebar.brandSpace', 'Orders & products'), icon: 'isax-shopping-cart' },
      { to: all_routes.boutique, label: t('nav.boutique', 'Boutique'), icon: 'isax-bag-2' },
    ] : role === 'INSTRUCTOR' ? [
      { to: all_routes.instructorDashboard, label: t('nav.home', 'Home'), icon: 'isax-home-2' },
      { to: all_routes.instructorCourse, label: t('sidebar.myCourses', 'My Courses'), icon: 'isax-book' },
      { to: all_routes.instructorQuizResult, label: t('mobileNav.quizzes', 'Quizzes'), icon: 'isax-medal-star' },
      { to: all_routes.instructorMessage, label: t('sidebar.messages', 'Messages'), icon: 'isax-messages-3' },
    ] : [
      { to: all_routes.studentDashboard, label: t('nav.home', 'Home'), icon: 'isax-home-2' },
      { to: all_routes.studentCourses, label: t('sidebar.myCourses', 'My Courses'), icon: 'isax-book' },
      { to: all_routes.members, label: t('nav.members', 'Members'), icon: 'isax-profile-2user' },
      { to: all_routes.studentMessage, label: t('sidebar.messages', 'Messages'), icon: 'isax-messages-3' },
    ];

  const isHere = (to: string) => pathname === to || pathname.startsWith(`${to}/`);

  return (
    <nav className="smt sl-dash-tabs" aria-label={t('mobileNav.tabs', 'Main sections')}>
      {tabs.map((tab) => (
        <Link key={tab.to} to={tab.to} className={`smt__tab${!menuOpen && isHere(tab.to) ? ' is-here' : ''}`} aria-current={isHere(tab.to) ? 'page' : undefined}>
          <i className={`isax ${tab.icon}`} aria-hidden="true" />
          <span>{tab.label}</span>
        </Link>
      ))}
      <button type="button" className={`smt__tab${menuOpen ? ' is-here' : ''}`} onClick={onMenu} aria-expanded={menuOpen}>
        <i className="isax isax-menu-1" aria-hidden="true" />
        <span>{t('mobileNav.menu', 'Menu')}</span>
      </button>
    </nav>
  );
};

export default DashboardTabBar;
