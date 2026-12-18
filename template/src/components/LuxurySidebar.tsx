import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../core/redux/hooks';
import { logout } from '../core/redux/authSlice';
import { all_routes } from '../feature-module/router/all_routes';
import { getFileUrl, getImageUrl } from '../environment';
import BadgeAvatar from './BadgeAvatar';
import { getBadgeForUser, progressOf } from '../config/badges';
import { openBadgeGuide } from './BadgeGuide';

interface SidebarItem {
  title: string;
  icon: string;
  route: string;
  subRoute?: string;
  /** Optional action instead of navigation (e.g. open the badge guide) */
  onClick?: () => void;
}

interface SidebarGroup {
  label: string;
  items: SidebarItem[];
}

/* ─── Component ──────────────────────────────────────────── */
interface LuxurySidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

const LuxurySidebar: React.FC<LuxurySidebarProps> = ({ collapsed, onToggle }) => {
  const { t } = useTranslation()
  const location  = useLocation();
  const dispatch  = useAppDispatch();
  const navigate  = useNavigate();
  const { user }  = useAppSelector((s) => s.auth);

  const handleLogout = async () => {
    await dispatch(logout());
    navigate(all_routes.homeone);
  };

  /* ─── Student navigation ── */
  const studentNav: SidebarGroup[] = [
    {
      label: t('sidebar.learning', 'Learning'),
      items: [
        { title: t('sidebar.dashboard', 'Dashboard'),    icon: 'isax isax-category',     route: all_routes.studentDashboard },
        { title: t('sidebar.myCourses', 'My Courses'),   icon: 'isax isax-book',          route: all_routes.studentCourses },
        { title: t('sidebar.assignments', 'Assignments'), icon: 'isax isax-clipboard-text', route: all_routes.studentAssignments },
        { title: t('sidebar.quizzes', 'Quizzes'),        icon: 'isax isax-award',         route: all_routes.studentQuiz, subRoute: all_routes.studentQuizQuestion },
        { title: t('ebooks.myLibrary', 'My Ebooks'), icon: 'isax isax-book-1',        route: all_routes.studentEbooks },
        { title: t('sidebar.certificates', 'Certificates'), icon: 'isax isax-medal',     route: all_routes.studentCertificates },
        { title: t('sidebar.badges', 'Badges'),          icon: 'isax isax-medal-star',    route: '', onClick: openBadgeGuide },
        { title: t('sidebar.wishlist', 'Wishlist'),      icon: 'isax isax-heart',         route: all_routes.studentWishlist },
        { title: t('sidebar.reviews', 'Reviews'),        icon: 'isax isax-star',          route: all_routes.studentReviews },
        { title: t('sidebar.challenge', 'New Year Challenge'), icon: 'isax isax-cake',     route: all_routes.challenge },
        { title: t('sidebar.lives', 'Lives'),           icon: 'isax isax-video',         route: all_routes.lives },
      ],
    },
    {
      label: t('sidebar.tools', 'Tools'),
      items: [
        { title: t('sidebar.cakeServings', 'Cake servings'), icon: 'isax isax-cake',       route: all_routes.toolCakeServings },
        { title: t('sidebar.recipeScaling', 'Recipe scaling'), icon: 'isax isax-maximize-3', route: all_routes.toolRecipeScaling },
        { title: t('sidebar.gelatin', 'Gelatin converter'), icon: 'isax isax-convert', route: all_routes.toolGelatin },
        { title: t('sidebar.business', 'My Business'), icon: 'isax isax-briefcase', route: all_routes.business },
        { title: t('sidebar.allTools', 'All tools'),         icon: 'isax isax-element-3', route: all_routes.tools },
      ],
    },
    {
      label: t('sidebar.account', 'Account'),
      items: [
        { title: t('sidebar.mySubscription', 'My subscription'), icon: 'isax isax-crown', route: all_routes.studentSubscription },
        { title: t('sidebar.myProfile', 'My Profile'),   icon: 'isax isax-user',          route: all_routes.studentProfile },
        { title: t('sidebar.messages', 'Messages'),      icon: 'isax isax-messages-3',    route: all_routes.studentMessage },
        { title: t('nav.members', 'Members'),          icon: 'isax isax-profile-2user', route: all_routes.members },
        { title: t('sidebar.orderHistory', 'Order History'), icon: 'isax isax-receipt-2', route: all_routes.studentOrderHistory },
        { title: t('sidebar.support', 'Support'),        icon: 'isax isax-ticket',        route: all_routes.studentTickets },
        { title: t('sidebar.settings', 'Settings'),      icon: 'isax isax-setting-2',     route: all_routes.studentSettings },
      ],
    },
    {
      label: t('sidebar.explore', 'Explore'),
      items: [
        { title: t('sidebar.browseCourses', 'Browse courses'), icon: 'isax isax-search-normal-1', route: all_routes.courseList },
        { title: t('sidebar.backToSite', 'Back to site'),      icon: 'isax isax-home-2',          route: all_routes.homeone },
      ],
    },
  ];

  /* ─── Instructor navigation ── */
  const instructorNav: SidebarGroup[] = [
    {
      label: t('sidebar.teaching', 'Teaching'),
      items: [
        { title: t('sidebar.dashboard', 'Dashboard'),        icon: 'isax isax-category',      route: all_routes.instructorDashboard },
        { title: t('sidebar.myCourses', 'My Courses'),       icon: 'isax isax-book',           route: all_routes.instructorCourse },
        { title: t('sidebar.createCourse', 'Create Course'), icon: 'isax isax-add-circle',     route: all_routes.addNewCourse },
        { title: t('sidebar.challenge', 'New Year Challenge'), icon: 'isax isax-cake',        route: all_routes.challenge },
        { title: t('sidebar.lives', 'Lives'),               icon: 'isax isax-video',          route: all_routes.lives },
        { title: t('sidebar.announcements', 'Announcements'),icon: 'isax isax-volume-high',   route: all_routes.instructorAnnouncements },
        { title: t('sidebar.assignments', 'Assignments'),    icon: 'isax isax-clipboard-text', route: all_routes.instructorAssignment },
      ],
    },
    {
      label: t('sidebar.tools', 'Tools'),
      items: [
        { title: t('sidebar.cakeServings', 'Cake servings'), icon: 'isax isax-cake',       route: all_routes.toolCakeServings },
        { title: t('sidebar.recipeScaling', 'Recipe scaling'), icon: 'isax isax-maximize-3', route: all_routes.toolRecipeScaling },
        { title: t('sidebar.gelatin', 'Gelatin converter'), icon: 'isax isax-convert', route: all_routes.toolGelatin },
        { title: t('sidebar.business', 'My Business'), icon: 'isax isax-briefcase', route: all_routes.business },
        { title: t('sidebar.allTools', 'All tools'),         icon: 'isax isax-element-3', route: all_routes.tools },
      ],
    },
    {
      label: t('sidebar.students', 'Students'),
      items: [
        { title: t('sidebar.myProfile', 'My Profile'),         icon: 'isax isax-user',          route: all_routes.instructorProfile },
        { title: t('sidebar.studentProgress', 'Student Progress'), icon: 'isax isax-profile-2user', route: all_routes.studentsList },
        { title: t('sidebar.quizManagement', 'Quiz Management'), icon: 'isax isax-award',       route: all_routes.instructorQuiz, subRoute: all_routes.instructorQA },
        { title: t('sidebar.quizResults', 'Quiz Results'),     icon: 'isax isax-medal-star',    route: all_routes.instructorQuizResult },
        { title: t('sidebar.certificates', 'Certificates'),    icon: 'isax isax-medal',         route: all_routes.instructorCertificate },
      ],
    },
    {
      label: t('sidebar.finance', 'Finance'),
      items: [
        { title: t('sidebar.masterclassReservations', 'Masterclass Reservations'), icon: 'isax isax-ticket', route: all_routes.instructorMasterclassReservations },
        { title: t('sidebar.earnings', 'Earnings'),    icon: 'isax isax-wallet',        route: all_routes.instructorEarning },
        { title: t('sidebar.statements', 'Statements'),icon: 'isax isax-document-text', route: all_routes.instructorStatements },
      ],
    },
    {
      label: t('sidebar.account', 'Account'),
      items: [
        { title: t('sidebar.messages', 'Messages'), icon: 'isax isax-messages-3', route: all_routes.instructorMessage },
        { title: t('nav.members', 'Members'), icon: 'isax isax-profile-2user', route: all_routes.members },
        { title: t('sidebar.settings', 'Settings'), icon: 'isax isax-setting-2',  route: all_routes.instructorsettings },
      ],
    },
  ];

  /* ─── Admin navigation ──
     Normal admins see the daily work only. Super admins also get the setup and technical pages
     (the server refuses those pages to normal admins too). */
  const superAdminGroups: SidebarGroup[] = user?.superAdmin ? [
    {
      label: t('sidebar.superAdmin', 'Super admin'),
      items: [
        { title: t('sidebar.monitoring', 'Monitoring'),              icon: 'isax isax-monitor',          route: all_routes.adminMonitoring },
        { title: t('sidebar.platform', 'Platform control'),          icon: 'isax isax-setting-2',        route: all_routes.adminPlatform },
        { title: t('sidebar.siteSettings', 'Site Settings'),         icon: 'isax isax-setting-2',        route: all_routes.adminSettings },
        { title: t('sidebar.instagram', 'Instagram'),                icon: 'isax isax-instagram',        route: all_routes.adminInstagram },
        { title: t('sidebar.captures', 'Screenshot attempts'),       icon: 'isax isax-camera',           route: all_routes.adminCaptures },
      ],
    },
  ] : [];

  const adminNav: SidebarGroup[] = [
    {
      label: t('sidebar.overview', 'Overview'),
      items: [
        { title: t('sidebar.dashboard', 'Dashboard'), icon: 'isax isax-category', route: all_routes.adminDashboard },
      ],
    },
    {
      label: t('sidebar.tools', 'Tools'),
      items: [
        { title: t('sidebar.cakeServings', 'Cake servings'), icon: 'isax isax-cake',       route: all_routes.toolCakeServings },
        { title: t('sidebar.recipeScaling', 'Recipe scaling'), icon: 'isax isax-maximize-3', route: all_routes.toolRecipeScaling },
        { title: t('sidebar.gelatin', 'Gelatin converter'), icon: 'isax isax-convert', route: all_routes.toolGelatin },
        { title: t('sidebar.business', 'My Business'), icon: 'isax isax-briefcase', route: all_routes.business },
        { title: t('sidebar.allTools', 'All tools'),         icon: 'isax isax-element-3', route: all_routes.tools },
      ],
    },
    {
      label: t('sidebar.members', 'Members'),
      items: [
        { title: t('sidebar.manageUsers', 'Manage Users'),        icon: 'isax isax-people',      route: all_routes.adminUsers },
        { title: t('sidebar.memberMessages', 'Member messages'),  icon: 'isax isax-messages-3',  route: all_routes.adminMessages },
        { title: t('sidebar.supportTickets', 'Support Tickets'),  icon: 'isax isax-ticket',      route: all_routes.adminTickets },
      ],
    },
    {
      label: t('sidebar.coursesGroup', 'Courses'),
      items: [
        { title: t('sidebar.manageCourses', 'Manage Courses'),       icon: 'isax isax-book',        route: all_routes.adminCourses },
        { title: t('sidebar.pendingApprovals', 'Pending Approvals'), icon: 'isax isax-clock',       route: all_routes.adminPendingCourses },
        { title: t('sidebar.categories', 'Categories'),              icon: 'isax isax-folder-2',         route: all_routes.adminCategories },
        { title: t('sidebar.quizResults', 'Quiz Results'),          icon: 'isax isax-medal-star',  route: all_routes.instructorQuizResult },
        { title: t('sidebar.masterclassReservations', 'Masterclass Reservations'), icon: 'isax isax-ticket', route: all_routes.instructorMasterclassReservations },
      ],
    },
    {
      label: t('sidebar.sales', 'Sales'),
      items: [
        { title: t('sidebar.transactions', 'Transactions'),   icon: 'isax isax-card',          route: all_routes.adminTransactions },
        { title: t('sidebar.subscriptions', 'Subscriptions'), icon: 'isax isax-crown',         route: all_routes.adminSubscriptions },
        { title: t('adminInvoices.nav', 'Invoices'),           icon: 'isax isax-receipt-2',     route: all_routes.adminInvoices },
        { title: t('sidebar.boutique', 'Boutique & brands'),   icon: 'isax isax-shopping-cart', route: all_routes.adminBoutique },
        { title: t('sidebar.packOrders', 'New Year box orders'), icon: 'isax isax-gift',        route: all_routes.adminPackOrders },
        { title: t('sidebar.coupons', 'Coupons'),                    icon: 'isax isax-discount-shape',   route: all_routes.adminCoupons },
        { title: t('sidebar.analytics', 'Analytics'),                icon: 'isax isax-chart-2',          route: all_routes.adminAnalytics },
        { title: t('sidebar.reports', 'Reports'),                    icon: 'isax isax-document-text',    route: all_routes.adminReports },
      ],
    },
    {
      label: t('sidebar.communityGroup', 'Community'),
      items: [
        { title: t('sidebar.livesAdmin', 'Lives'),                   icon: 'isax isax-video',            route: all_routes.adminLives },
        { title: t('sidebar.challengeAdmin', 'Cake Challenge'),      icon: 'isax isax-cake',             route: all_routes.adminChallenge },
        { title: t('sidebar.updates', 'Updates & notifications'),    icon: 'isax isax-notification-bing', route: all_routes.adminUpdates },
      ],
    },
    ...superAdminGroups,
  ];

  /* ─── Brand navigation (boutique brand logins) ── */
  const brandNav: SidebarGroup[] = [
    {
      label: t('sidebar.myBrand', 'My brand'),
      items: [
        { title: t('sidebar.brandSpace', 'Orders & products'), icon: 'isax isax-shopping-cart', route: all_routes.brandSpace },
        { title: t('sidebar.seeBoutique', 'See the boutique'),  icon: 'isax isax-bag-2', route: all_routes.boutique },
      ],
    },
  ];

  const getNavGroups = (): SidebarGroup[] => {
    if (user?.role === 'INSTRUCTOR') return instructorNav;
    if (user?.role === 'BRAND')      return brandNav;
    if (user?.role === 'ADMIN')      return adminNav;
    return studentNav;
  };

  const isActive = (item: SidebarItem): boolean => {
    if (item.onClick || !item.route) return false;
    if (item.route === all_routes.homeone) return false;
    if (location.pathname === item.route) return true;
    if (item.subRoute && location.pathname === item.subRoute) return true;
    // Avoid marking "Dashboard" active for sub-pages
    const dashRoutes = [
      all_routes.studentDashboard,
      all_routes.instructorDashboard,
      all_routes.adminDashboard,
    ];
    if (!dashRoutes.includes(item.route) && location.pathname.startsWith(item.route)) return true;
    return false;
  };

  const getRoleColor = () => {
    if (user?.role === 'ADMIN')      return '#6B1D2A';
    if (user?.role === 'INSTRUCTOR') return '#2D5F3F';
    return '#C5973E';
  };

  const getRoleLabel = () => {
    if (user?.role === 'ADMIN')      return user.superAdmin ? t('common.superAdmin', 'Super admin') : t('common.admin', 'Administrator');
    if (user?.role === 'INSTRUCTOR') return t('common.instructor', 'Instructor');
    if (user?.role === 'BRAND')      return t('common.brand', 'Brand');
    return t('common.student', 'Student');
  };

  const roleColor = getRoleColor();
  const { stats } = useAppSelector((s) => s.student);
  const userBadge = getBadgeForUser(user?.role || 'STUDENT', progressOf(stats, user));

  return (
    <aside className={`luxury-sidebar${collapsed ? ' collapsed' : ''}`}>
      {/* Desktop collapse toggle */}
      <button
        type="button"
        className="sidebar-toggle-btn"
        onClick={onToggle}
        title={collapsed ? t('sidebar.expand', 'Expand') : t('sidebar.collapse', 'Collapse')}
        aria-label={collapsed ? t('sidebar.expand', 'Expand') : t('sidebar.collapse', 'Collapse')}
      >
        <i className={`isax isax-arrow-${collapsed ? 'right' : 'left'}-1`} />
      </button>

      {/* ── User profile area ── */}
      <div className="sidebar-profile">
        <BadgeAvatar
          avatarUrl={user?.avatarUrl ? (getImageUrl(user.avatarUrl, 256) ?? user.avatarUrl) : null}
          name={user?.fullName}
          badge={userBadge}
          size="lg"
          roleColor={roleColor}
          className="sidebar-avatar"
        />

        {!collapsed && (
          <div className="sidebar-user-info">
            <h6>{user?.fullName || 'User'}</h6>
            <span
              className="role-badge"
              style={{ background: `${roleColor}18`, color: roleColor }}
            >
              {getRoleLabel()}
            </span>
          </div>
        )}
      </div>

      {/* ── Navigation groups ── */}
      <nav className="sidebar-nav">
        {getNavGroups().map((group, gi) => (
          <div key={gi} className="sidebar-group">
            {!collapsed && <p className="sidebar-group-label">{group.label}</p>}
            <ul>
              {group.items.map((item, ii) => (
                <li key={ii}>
                  {item.onClick ? (
                    <button
                      type="button"
                      className="sidebar-link"
                      onClick={item.onClick}
                      title={collapsed ? item.title : undefined}
                      aria-label={collapsed ? item.title : undefined}
                      aria-haspopup="dialog"
                      style={{ background: 'none', border: 'none', width: '100%', cursor: 'pointer', textAlign: 'start' }}
                    >
                      <i className={item.icon} aria-hidden="true" />
                      {!collapsed && <span>{item.title}</span>}
                    </button>
                  ) : (
                    <Link
                      to={item.route}
                      className={`sidebar-link${isActive(item) ? ' active' : ''}`}
                      title={collapsed ? item.title : undefined}
                      aria-label={collapsed ? item.title : undefined}
                      aria-current={isActive(item) ? 'page' : undefined}
                    >
                      <i className={item.icon} aria-hidden="true" />
                      {!collapsed && <span>{item.title}</span>}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {/* ── Footer: logout ── */}
      <div className="sidebar-footer">
        <button
          className="sidebar-link logout-link"
          onClick={handleLogout}
          title={collapsed ? t('nav.logout', 'Logout') : undefined}
          style={{ background: 'none', cursor: 'pointer' }}
        >
          <i className="isax isax-logout" />
          {!collapsed && <span>{t('nav.logout', 'Logout')}</span>}
        </button>
      </div>
    </aside>
  );
};

export default LuxurySidebar;
