import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../../components/LuxuryDashboardLayout';
import {
  Spin,
  message,
  Modal,
  Input,
  Select,
  Pagination,
  Popconfirm,
} from 'antd';
import { useAppDispatch, useAppSelector } from '../../../core/redux/hooks';
import { fetchUsers, banUser, unbanUser, deleteUser } from '../../../core/redux/adminSlice';
import adminService, { UserRoleFilter, UserStats } from '../../../services/api/admin.service';
import { extractApiError } from '../../../services/api/error.utils';
import { getFileUrl, getImageUrl } from '../../../environment';
import BadgeAvatar from '../../../components/BadgeAvatar';
import { getBadgeForUser, progressOf, memberDays, studentLevel } from '../../../config/badges';

const { Search } = Input;

// ── Shared glass modal shell (matches InstructorAssignment design) ────────────
const GlassModal: React.FC<{ children: React.ReactNode; onClose: () => void; maxWidth?: number }> = ({
  children, onClose, maxWidth = 480,
}) => (
  <div
    style={{
      position: 'fixed', inset: 0, zIndex: 1050,
      background: 'rgba(43, 15, 30, 0.40)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
    }}
    onClick={e => { if (e.target === e.currentTarget) onClose(); }}
  >
    <div style={{
      width: '100%', maxWidth,
      background: 'rgba(255,255,255,0.93)', backdropFilter: 'blur(32px)',
      borderRadius: 'var(--lx-radius-lg)', border: '1px solid rgba(101, 28, 50,0.10)',
      boxShadow: '0 24px 48px rgba(43, 15, 30,0.15)',
    }}>
      {children}
    </div>
  </div>
);

interface User {
  id: number | string;
  fullName: string;
  email: string;
  avatarUrl?: string;
  role: 'ADMIN' | 'INSTRUCTOR' | 'STUDENT' | string;
  isBanned: boolean;
  isEmailVerified: boolean;
  subscriptionStatus: 'ACTIVE' | 'INACTIVE' | string;
  createdAt: string;
  /** Courses completed — drives the user's real badge level. */
  completedCourses?: number;
  enrolledCourses?: number;
  completedLessons?: number;
  certificates?: number;
  quizzesTaken?: number;
  avgQuizScore?: number | null;
  gradedAssignments?: number;
  avgAssignmentScore?: number | null;
  bestAssignmentScore?: number | null;
  activeWeeks?: number;
  communityPosts?: number;
  communityContributions?: number;
  reviews?: number;
  completedMasterclasses?: number;
  liveMasterclasses?: number;
  eliteApprovedAt?: string | null;
  badgeFloor?: number;
}

const AdminUsers: React.FC = () => {
  const { t, i18n } = useTranslation();
  const dispatch = useAppDispatch();
  const { users, usersPagination, isLoadingUsers, error } = useAppSelector(
    (state: any) => state.admin
  ) as {
    users: User[];
    usersPagination: { totalPages: number; totalElements: number };
    isLoadingUsers: boolean;
    error: string | null;
  };

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<UserRoleFilter | ''>('');
  // Whole-dataset counts for the stat cards (not just the current page)
  const [userStats, setUserStats] = useState<UserStats | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(0);
  const [banModalVisible, setBanModalVisible] = useState<boolean>(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [banReason, setBanReason] = useState<string>('');

  // Activate subscription state
  const [planModalUserId, setPlanModalUserId] = useState<string | null>(null);
  const [activating, setActivating] = useState(false);

  // Create user state
  const [createModal, setCreateModal] = useState(false);
  // Staff password reset: confirm first, then show the new password once.
  const [resetUser, setResetUser] = useState<User | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetPassword, setResetPassword] = useState<string | null>(null);
  const [createForm, setCreateForm] = useState({ fullName: '', email: '', role: 'STUDENT' as 'STUDENT' | 'INSTRUCTOR' | 'ADMIN' });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState(false);

  const reloadUsers = () =>
    dispatch(fetchUsers({ page: currentPage, size: 20, search: searchTerm || undefined, role: roleFilter || undefined }));

  const loadUserStats = () => {
    adminService.getUserStats().then(setUserStats).catch(() => setUserStats(null));
  };

  useEffect(() => {
    dispatch(fetchUsers({ page: currentPage, size: 20, search: searchTerm || undefined, role: roleFilter || undefined }));
  }, [dispatch, currentPage, searchTerm, roleFilter]);

  useEffect(() => {
    adminService.getUserStats().then(setUserStats).catch(() => setUserStats(null));
  }, []);

  useEffect(() => {
    if (error) message.error(error);
  }, [error]);

  const handleSearch = (value: string) => {
    setSearchTerm(value);
    setCurrentPage(0);
  };

  const handleRoleFilterChange = (value?: UserRoleFilter) => {
    setRoleFilter(value || '');
    setCurrentPage(0);
  };

  const handlePageChange = (page: number) => setCurrentPage(page - 1);

  const handleBanUser = (userId: string) => {
    setSelectedUserId(userId);
    setBanModalVisible(true);
  };

  const confirmBan = async () => {
    if (selectedUserId) {
      try {
        await dispatch(banUser({ userId: selectedUserId, reason: banReason })).unwrap();
        message.success('User banned successfully');
        setBanModalVisible(false);
        setBanReason('');
        setSelectedUserId(null);
      } catch {
        message.error('Failed to ban user');
      }
    }
  };

  const handleEliteApproval = async (userId: string, approved: boolean) => {
    try {
      await adminService.setEliteApproval(userId, approved);
      message.success(approved
        ? t('admin.users.eliteApproved', 'Elite approved')
        : t('admin.users.eliteWithdrawn', 'Elite approval withdrawn'));
      reloadUsers();
    } catch {
      message.error(t('admin.users.eliteFailed', 'Could not change the Elite approval'));
    }
  };

  const handleUnbanUser = async (userId: string) => {
    try {
      await dispatch(unbanUser(userId)).unwrap();
      message.success('User unbanned successfully');
    } catch {
      message.error('Failed to unban user');
    }
  };

  const closeReset = () => { setResetUser(null); setResetPassword(null); };

  const confirmReset = async () => {
    if (!resetUser) return;
    setResetBusy(true);
    try {
      setResetPassword(await adminService.resetUserPassword(resetUser.id));
    } catch (e: any) {
      message.error(e?.response?.data?.message || t('admin.users.resetFailed', 'Could not reset the password'));
    } finally {
      setResetBusy(false);
    }
  };

  const resetShareText = () => t('admin.users.resetShare',
    'Hello {{name}}, here is your new SARALÖWE password.\nEmail: {{email}}\nPassword: {{password}}\nSign in at www.saralowe.ma then change it in your profile settings.',
    { name: resetUser?.fullName || '', email: resetUser?.email || '', password: resetPassword || '' });

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      message.success(t('admin.users.copied', 'Copied'));
    } catch {
      message.info(text);
    }
  };

  const handleDeleteUser = async (userId: string) => {
    try {
      await dispatch(deleteUser(userId)).unwrap();
      message.success('User deleted successfully');
      loadUserStats();
      reloadUsers();
    } catch {
      message.error('Failed to delete user');
    }
  };

  const openCreateModal = () => {
    setCreateForm({ fullName: '', email: '', role: 'STUDENT' });
    setCreateError(null);
    setCreateSuccess(false);
    setCreateModal(true);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.fullName.trim() || !createForm.email.trim()) return;
    setCreating(true);
    setCreateError(null);
    try {
      await adminService.createUser(createForm);
      setCreateSuccess(true);
      reloadUsers();
      loadUserStats();
    } catch (err) {
      setCreateError(extractApiError(err, 'Failed to create user'));
    } finally {
      setCreating(false);
    }
  };

  const handleActivateSubscription = async () => {
    if (!planModalUserId) return;
    setActivating(true);
    try {
      await adminService.activateSubscription(planModalUserId);
      message.success(t('admin.users.subscriptionActivated', 'Yearly subscription activated successfully'));
      setPlanModalUserId(null);
      reloadUsers();
    } catch (err) {
      message.error(extractApiError(err, 'Failed to activate subscription'));
    } finally {
      setActivating(false);
    }
  };

  const closeCreateModal = () => {
    setCreateModal(false);
    setCreateSuccess(false);
    setCreateError(null);
  };

  const getRoleBadge = (role: string) => {
    const map: Record<string, { cls: string; label: string }> = {
      ADMIN:      { cls: 'badge-danger',  label: t('common.admin', 'Admin') },
      INSTRUCTOR: { cls: 'badge-success', label: t('common.instructor', 'Instructor') },
      STUDENT:    { cls: 'badge-warning', label: t('common.student', 'Student') },
    };
    const b = map[role] || { cls: 'badge-info', label: role };
    return <span className={`lx-badge ${b.cls}`}>{b.label}</span>;
  };

  const getStatusBadge = (isBanned: boolean, isEmailVerified: boolean) => {
    if (isBanned) return <span className="lx-badge badge-danger">{t('admin.users.banned', 'Banned')}</span>;
    if (!isEmailVerified) return <span className="lx-badge badge-warning">{t('admin.users.unverified', 'Unverified')}</span>;
    return <span className="lx-badge badge-success">{t('admin.users.active', 'Active')}</span>;
  };

  // Role filtering is done server-side; the page already holds only matching users.
  const filteredUsers: User[] = users;

  const studentCount = userStats?.students ?? 0;
  const instructorCount = userStats?.instructors ?? 0;
  const adminCount = userStats?.admins ?? 0;

  return (
    <LuxuryDashboardLayout>
      {/* ── Stats Cards ── */}
      <div className="row g-4 mb-4">
        {[
          { label: t('admin.users.students', 'Students'),       value: studentCount,    icon: 'isax isax-user',        color: 'gold'  },
          { label: t('admin.users.instructors', 'Instructors'), value: instructorCount, icon: 'isax isax-teacher',     color: 'sage'  },
          { label: t('admin.users.admins', 'Admins'),           value: adminCount,      icon: 'isax isax-shield-tick', color: 'rose'  },
        ].map((s, i) => (
          <div key={i} className="col-md-4">
            <div className="lx-stat-card">
              <div className={`stat-icon ${s.color}`}>
                <i className={s.icon} />
              </div>
              <div className="stat-info">
                <p className="stat-label">{s.label}</p>
                <h3 className="stat-value">{s.value}</h3>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ── Glass Users Table ── */}
      <div className="lx-card">
        <div className="lx-card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
          <h6>{t('admin.users.title', 'All Users')}</h6>
          <div className="d-flex flex-wrap gap-2 align-items-center">
            <Search
              placeholder={t('admin.users.searchUsers', 'Search users...')}
              allowClear
              onSearch={handleSearch}
              style={{ width: 250 }}
            />
            <Select
              placeholder={t('admin.users.role', 'Filter by role')}
              allowClear
              style={{ width: 150 }}
              value={roleFilter || undefined}
              onChange={(value?: UserRoleFilter) => handleRoleFilterChange(value)}
              options={[
                { value: 'STUDENT', label: t('admin.users.students', 'Students') },
                { value: 'INSTRUCTOR', label: t('admin.users.instructors', 'Instructors') },
                { value: 'ADMIN', label: t('admin.users.admins', 'Admins') },
              ]}
            />
            <button
              type="button"
              className="lx-btn lx-btn-gold"
              onClick={openCreateModal}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <i className="isax isax-user-add" />
              {t('admin.users.addUser', 'Create User')}
            </button>
          </div>
        </div>

        <div className="lx-card-body" style={{ padding: 0 }}>
          {isLoadingUsers ? (
            <div className="d-flex justify-content-center py-5">
              <Spin size="large" />
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="lx-empty-state">
              <div className="empty-icon"><i className="isax isax-people" /></div>
              <h6>{t('admin.users.noUsers', 'No users found')}</h6>
              <p>{t('common.noResults', 'Try adjusting your search or filters.')}</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="lx-table">
                <thead>
                  <tr>
                    <th>{t('admin.users.name', 'User')}</th>
                    <th>{t('admin.users.role', 'Role')}</th>
                    <th>{t('admin.users.status', 'Status')}</th>
                    <th>{t('admin.subscriptions.plan', 'Subscription')}</th>
                    <th>{t('admin.users.joinDate', 'Joined')}</th>
                    <th style={{ textAlign: 'center' }}>{t('admin.users.actions', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((user: User) => (
                    <tr key={user.id}>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          <BadgeAvatar
                            avatarUrl={user.avatarUrl ? (getImageUrl(user.avatarUrl, 256) ?? user.avatarUrl) : undefined}
                            name={user.fullName}
                            badge={getBadgeForUser(user.role, progressOf(null, user))}
                            size="sm"
                          />
                          <div>
                            <p style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--lx-text)', margin: '0 0 1px' }}>
                              {user.fullName}
                            </p>
                            <span style={{ fontSize: 12, color: 'var(--lx-text-muted)' }}>
                              {user.email}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>
                        {getRoleBadge(user.role)}
                        {(() => {
                          const bd = getBadgeForUser(user.role, progressOf(null, user));
                          return (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                              <img src={bd.image} alt="" width={28} height={28} style={{ objectFit: 'contain' }} />
                              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--lx-text)' }}>{t(bd.nameKey)}</span>
                              {user.role === 'STUDENT' && studentLevel(progressOf(null, user)) < 1 && (
                                <span style={{ fontSize: 12, color: 'var(--lx-text-muted)' }}>· {t('admin.users.badgeInProgress', 'in progress')}</span>
                              )}
                            </div>
                          );
                        })()}
                        {user.role === 'STUDENT' && (
                          <div style={{ fontSize: 12, color: 'var(--lx-text-muted)', marginTop: 3 }}>
                            {t('admin.users.badgeNumbers2', '{{count}} certificates · quiz {{quiz}} · assignments {{assign}} · {{days}} days', {
                              count: user.certificates ?? 0,
                              quiz: (user.quizzesTaken ?? 0) > 0 ? `${user.avgQuizScore ?? 0}%` : '—',
                              assign: (user.gradedAssignments ?? 0) > 0 ? `${user.avgAssignmentScore ?? 0}%` : '—',
                              days: memberDays(user.createdAt),
                            })}
                          </div>
                        )}
                        {/* Elite needs the chef's approval: offered once the student reached Master Chef */}
                        {user.role === 'STUDENT' && (user.eliteApprovedAt || studentLevel(progressOf(null, user)) >= 6) && (
                          <button
                            type="button"
                            className="lx-btn lx-btn-outline lx-btn-sm"
                            style={{ marginTop: 6, fontSize: 12, padding: '3px 10px' }}
                            onClick={() => handleEliteApproval(String(user.id), !user.eliteApprovedAt)}
                          >
                            {user.eliteApprovedAt
                              ? t('admin.users.eliteWithdraw', 'Withdraw Elite approval')
                              : t('admin.users.eliteApprove', 'Approve Elite showpiece')}
                          </button>
                        )}
                      </td>
                      <td>{getStatusBadge(user.isBanned, user.isEmailVerified)}</td>
                      <td>
                        {user.subscriptionStatus === 'ACTIVE' ? (
                          <span
                            className="lx-badge"
                            style={{
                              background: 'var(--lx-gold-pale)',
                              color: 'var(--lx-gold)',
                            }}
                          >
                            <i className="isax isax-crown-1" style={{ fontSize: 12, marginRight: 3 }} />
                            {t('admin.users.premium', 'Premium')}
                          </span>
                        ) : (
                          <span className="lx-badge badge-info">{t('admin.users.free', 'Free')}</span>
                        )}
                      </td>
                      <td>
                        <span style={{ fontSize: 12.5, color: 'var(--lx-text-muted)' }}>
                          {new Date(user.createdAt).toLocaleDateString(i18n.language)}
                        </span>
                      </td>
                      <td>
                        <div className="d-flex justify-content-center gap-2">
                          {/* Bank transfers: activate a year, or add a year to an active plan */}
                          <button
                            className="lx-btn lx-btn-outline lx-btn-sm"
                            style={{ color: '#855A0E', borderColor: 'rgba(197, 145, 44,0.20)' }}
                            onClick={() => setPlanModalUserId(String(user.id))}
                            title={user.subscriptionStatus === 'ACTIVE'
                              ? t('admin.users.extendPlan', 'Add 1 year (renewal)')
                              : t('admin.users.activatePlan', 'Activate Yearly Plan')}
                          >
                            <i className={user.subscriptionStatus === 'ACTIVE' ? 'isax isax-calendar-add' : 'isax isax-crown-1'} />
                          </button>
                          {user.isBanned ? (
                            <button
                              className="lx-btn lx-btn-outline lx-btn-sm"
                              style={{ color: 'var(--lx-green)', borderColor: 'rgba(197, 145, 44, 0.20)' }}
                              onClick={() => handleUnbanUser(String(user.id))}
                              title="Unban User"
                            >
                              <i className="isax isax-shield-tick" />
                            </button>
                          ) : (
                            <button
                              className="lx-btn lx-btn-outline lx-btn-sm"
                              style={{ color: 'var(--lx-gold)', borderColor: 'rgba(197, 145, 44, 0.20)' }}
                              onClick={() => handleBanUser(String(user.id))}
                              title="Ban User"
                              disabled={user.role === 'ADMIN'}
                            >
                              <i className="isax isax-shield-cross" />
                            </button>
                          )}
                          <button
                            className="lx-btn lx-btn-outline lx-btn-sm"
                            style={{ color: 'var(--lx-text-mid)', borderColor: 'rgba(197, 145, 44, 0.20)' }}
                            onClick={() => { setResetPassword(null); setResetUser(user); }}
                            title={t('admin.users.resetPassword', 'New password')}
                            disabled={user.role === 'ADMIN'}
                          >
                            <i className="isax isax-key" />
                          </button>
                          <Popconfirm
                            title="Delete User"
                            description="Are you sure? This action cannot be undone."
                            onConfirm={() => handleDeleteUser(String(user.id))}
                            okText="Yes, Delete"
                            cancelText="Cancel"
                            okButtonProps={{ danger: true }}
                          >
                            <button
                              className="lx-btn lx-btn-sm"
                              style={{
                                background: 'rgba(101, 28, 50, 0.08)',
                                color: '#651C32',
                                border: '1.5px solid rgba(101, 28, 50, 0.15)',
                              }}
                              title="Delete User"
                              disabled={user.role === 'ADMIN'}
                            >
                              <i className="isax isax-trash" />
                            </button>
                          </Popconfirm>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination */}
        {usersPagination.totalPages > 1 && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              padding: '16px 24px',
              borderTop: 'var(--lx-glass-border)',
              background: 'var(--lx-glass-light)',
            }}
          >
            <Pagination
              current={currentPage + 1}
              total={usersPagination.totalElements}
              pageSize={20}
              onChange={handlePageChange}
              showSizeChanger={false}
            />
          </div>
        )}
      </div>

      {/* ── Create User Modal ── */}
      {createModal && (
        <GlassModal onClose={closeCreateModal}>
          {/* Header */}
          <div style={{
            padding: '20px 24px', borderBottom: '1px solid rgba(101, 28, 50,0.08)',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <h5 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--lx-text)' }}>
              {t('admin.users.addUser', 'Create New User')}
            </h5>
            <button
              type="button"
              onClick={closeCreateModal}
              style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--lx-text-muted)', lineHeight: 1 }}
            >
              <i className="isax isax-close-circle" />
            </button>
          </div>

          {/* Success state */}
          {createSuccess ? (
            <div style={{ padding: '40px 24px', textAlign: 'center' }}>
              <div style={{
                width: 60, height: 60, borderRadius: '50%', margin: '0 auto 16px',
                background: 'rgba(197, 145, 44,0.10)', display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <i className="isax isax-tick-circle" style={{ fontSize: 28, color: '#855A0E' }} />
              </div>
              <h5 style={{ fontWeight: 700, fontSize: 17, color: 'var(--lx-text)', marginBottom: 8 }}>
                {t('admin.users.userCreated', 'User Created!')}
              </h5>
              <p style={{ color: 'var(--lx-text-muted)', fontSize: 14, marginBottom: 28 }}>
                {t('admin.users.credentialsSent', 'The account was created and login credentials were sent to')} <strong>{createForm.email}</strong>.
              </p>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 10 }}>
                <button type="button" className="lx-btn lx-btn-gold" onClick={() => {
                  setCreateSuccess(false);
                  setCreateForm({ fullName: '', email: '', role: 'STUDENT' });
                  setCreateError(null);
                }}>
                  {t('admin.users.createAnother', 'Create Another')}
                </button>
                <button type="button" className="lx-btn lx-btn-outline" onClick={closeCreateModal}>
                  {t('common.close', 'Close')}
                </button>
              </div>
            </div>
          ) : (
            /* Form */
            <form onSubmit={handleCreateUser}>
              <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>

                {createError && (
                  <div style={{
                    padding: '10px 14px', borderRadius: 8,
                    background: 'rgba(101, 28, 50,0.06)', border: '1px solid rgba(101, 28, 50,0.12)',
                    color: '#651C32', fontSize: 13,
                  }}>
                    <i className="isax isax-warning-2" style={{ marginRight: 6 }} />{createError}
                  </div>
                )}

                {/* Full Name */}
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--lx-text-mid)', marginBottom: 6 }}>
                    {t('admin.users.name', 'Full Name')} <span style={{ color: '#651C32' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={createForm.fullName}
                    onChange={e => setCreateForm(f => ({ ...f, fullName: e.target.value }))}
                    placeholder="e.g. Sarah Johnson"
                    style={{
                      width: '100%', padding: '10px 14px',
                      border: '1.5px solid rgba(101, 28, 50,0.12)', borderRadius: 'var(--lx-radius-sm)',
                      fontSize: 14, outline: 'none', background: 'rgba(255,255,255,0.6)', color: 'var(--lx-text)',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                {/* Email */}
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--lx-text-mid)', marginBottom: 6 }}>
                    {t('admin.users.email', 'Email Address')} <span style={{ color: '#651C32' }}>*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={createForm.email}
                    onChange={e => setCreateForm(f => ({ ...f, email: e.target.value }))}
                    placeholder="e.g. sarah@example.com"
                    style={{
                      width: '100%', padding: '10px 14px',
                      border: '1.5px solid rgba(101, 28, 50,0.12)', borderRadius: 'var(--lx-radius-sm)',
                      fontSize: 14, outline: 'none', background: 'rgba(255,255,255,0.6)', color: 'var(--lx-text)',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                {/* Role */}
                <div>
                  <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--lx-text-mid)', marginBottom: 6 }}>
                    {t('admin.users.role', 'Role')} <span style={{ color: '#651C32' }}>*</span>
                  </label>
                  <select
                    value={createForm.role}
                    onChange={e => setCreateForm(f => ({ ...f, role: e.target.value as any }))}
                    style={{
                      width: '100%', padding: '10px 14px',
                      border: '1.5px solid rgba(101, 28, 50,0.12)', borderRadius: 'var(--lx-radius-sm)',
                      fontSize: 14, outline: 'none', background: 'rgba(255,255,255,0.6)', color: 'var(--lx-text)',
                      cursor: 'pointer', appearance: 'auto',
                    }}
                  >
                    <option value="STUDENT">{t('common.student', 'Student')}</option>
                    <option value="INSTRUCTOR">{t('common.instructor', 'Instructor')}</option>
                    <option value="ADMIN">{t('common.admin', 'Admin')}</option>
                  </select>
                </div>

                {/* Info hint */}
                <div style={{
                  display: 'flex', gap: 8, padding: '10px 14px', borderRadius: 8,
                  background: 'rgba(101, 28, 50,0.04)', border: '1px solid rgba(101, 28, 50,0.08)',
                }}>
                  <i className="isax isax-info-circle" style={{ color: 'var(--lx-primary)', fontSize: 15, flexShrink: 0, marginTop: 1 }} />
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--lx-text-muted)', lineHeight: 1.5 }}>
                    A secure password will be auto-generated and sent to the user's email address along with their login credentials.
                  </p>
                </div>
              </div>

              {/* Footer */}
              <div style={{
                padding: '16px 24px', borderTop: '1px solid rgba(101, 28, 50,0.08)',
                display: 'flex', justifyContent: 'flex-end', gap: 10,
              }}>
                <button type="button" className="lx-btn lx-btn-outline" onClick={closeCreateModal} disabled={creating}>
                  {t('common.cancel', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="lx-btn lx-btn-gold"
                  disabled={creating || !createForm.fullName.trim() || !createForm.email.trim()}
                >
                  {creating ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.4)', borderTopColor: '#fff', animation: 'spin 0.8s linear infinite', display: 'inline-block' }} />
                      {t('admin.users.creating', 'Creating…')}
                    </span>
                  ) : (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <i className="isax isax-user-add" />
                      {t('admin.users.createAndSend', 'Create & Send Email')}
                    </span>
                  )}
                </button>
              </div>
            </form>
          )}
        </GlassModal>
      )}

      {/* ── Activate Subscription Modal ── */}
      {planModalUserId && (() => {
        const planUser = users.find((u) => String(u.id) === planModalUserId);
        const isRenewal = planUser?.subscriptionStatus === 'ACTIVE';
        return (
        <GlassModal onClose={() => setPlanModalUserId(null)} maxWidth={420}>
          <div style={{
            padding: '20px 24px', borderBottom: '1px solid rgba(101, 28, 50,0.08)',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <h5 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--lx-text)' }}>
              {isRenewal ? t('admin.users.extendPlan', 'Add 1 year (renewal)') : t('admin.users.activatePlan', 'Activate Yearly Plan')}
            </h5>
            <button
              type="button"
              onClick={() => setPlanModalUserId(null)}
              style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--lx-text-muted)', lineHeight: 1 }}
            >
              <i className="isax isax-close-circle" />
            </button>
          </div>
          <div style={{ padding: 24 }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '16px 18px',
              background: 'rgba(197, 145, 44,0.06)', border: '1px solid rgba(197, 145, 44,0.15)',
              borderRadius: 10, marginBottom: 20,
            }}>
              <i className="isax isax-crown-1" style={{ fontSize: 24, color: 'var(--lx-gold)' }} />
              <div>
                <p style={{ margin: 0, fontWeight: 700, fontSize: 14, color: 'var(--lx-text)' }}>
                  {t('admin.users.yearlyPlan', 'Yearly Plan')}
                </p>
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--lx-text-muted)' }}>
                  {isRenewal
                    ? t('admin.users.planExtendDuration', 'One more year, added after the current end date')
                    : t('admin.users.planDuration', 'Access for 1 year from today')}
                </p>
              </div>
            </div>
            <p style={{ fontSize: 13.5, color: 'var(--lx-text-mid)', lineHeight: 1.6, margin: '0 0 6px' }}>
              {isRenewal
                ? t('admin.users.extendConfirm', 'Use this when the user has renewed by bank transfer. Their current access is kept and one year is added after it ends.')
                : t('admin.users.activateConfirm', 'This will activate a yearly subscription for this user without requiring payment. The user will get full access to all courses.')}
            </p>
          </div>
          <div style={{
            padding: '16px 24px', borderTop: '1px solid rgba(101, 28, 50,0.08)',
            display: 'flex', justifyContent: 'flex-end', gap: 10,
          }}>
            <button
              type="button"
              className="lx-btn lx-btn-outline"
              onClick={() => setPlanModalUserId(null)}
              disabled={activating}
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="button"
              className="lx-btn lx-btn-gold"
              onClick={handleActivateSubscription}
              disabled={activating}
            >
              {activating ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.4)', borderTopColor: '#fff', animation: 'spin 0.8s linear infinite', display: 'inline-block' }} />
                  {t('admin.users.activating', 'Activating...')}
                </span>
              ) : (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <i className="isax isax-crown-1" />
                  {isRenewal ? t('admin.users.confirmExtend', 'Add 1 year') : t('admin.users.confirmActivate', 'Activate Plan')}
                </span>
              )}
            </button>
          </div>
        </GlassModal>
        );
      })()}

      {/* ── Staff password reset ── */}
      {resetUser && (
        <GlassModal onClose={resetBusy ? () => {} : closeReset} maxWidth={440}>
          <div style={{
            padding: '20px 24px', borderBottom: '1px solid rgba(101, 28, 50,0.08)',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <h5 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--lx-text)' }}>
              {t('admin.users.resetPassword', 'New password')}
            </h5>
            <button type="button" onClick={closeReset} disabled={resetBusy}
              style={{ background: 'none', border: 'none', fontSize: 20, cursor: 'pointer', color: 'var(--lx-text-muted)', lineHeight: 1 }}>
              <i className="isax isax-close-circle" />
            </button>
          </div>
          <div style={{ padding: 24 }}>
            <p style={{ margin: '0 0 4px', fontWeight: 700, fontSize: 14, color: 'var(--lx-text)' }}>{resetUser.fullName}</p>
            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'var(--lx-text-muted)', wordBreak: 'break-all' }}>{resetUser.email}</p>
            {!resetPassword ? (
              <p style={{ fontSize: 13.5, color: 'var(--lx-text-mid)', lineHeight: 1.6, margin: 0 }}>
                {t('admin.users.resetConfirm', 'A new password will be created and shown here once. No email is sent. The user is signed out on all devices and the old password stops working.')}
              </p>
            ) : (
              <>
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                  padding: '14px 16px', background: 'rgba(197, 145, 44,0.06)',
                  border: '1px solid rgba(197, 145, 44,0.20)', borderRadius: 10, marginBottom: 12,
                }}>
                  <code dir="ltr" style={{ fontSize: 20, letterSpacing: 1, color: 'var(--lx-text)', background: 'none' }}>{resetPassword}</code>
                  <button type="button" className="lx-btn lx-btn-outline lx-btn-sm" onClick={() => copyText(resetPassword)}>
                    <i className="isax isax-copy" /> {t('admin.users.copy', 'Copy')}
                  </button>
                </div>
                <p style={{ fontSize: 13, color: 'var(--lx-text-mid)', lineHeight: 1.6, margin: 0 }}>
                  {t('admin.users.resetDone', 'Send it to the user yourself (WhatsApp or phone). It will not be shown again once you close this window.')}
                </p>
              </>
            )}
          </div>
          <div style={{
            padding: '16px 24px', borderTop: '1px solid rgba(101, 28, 50,0.08)',
            display: 'flex', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap',
          }}>
            {!resetPassword ? (
              <>
                <button type="button" className="lx-btn lx-btn-outline" onClick={closeReset} disabled={resetBusy}>
                  {t('common.cancel', 'Cancel')}
                </button>
                <button type="button" className="lx-btn lx-btn-gold" onClick={confirmReset} disabled={resetBusy}>
                  <i className="isax isax-key" /> {resetBusy ? t('admin.users.resetting', 'Creating...') : t('admin.users.resetGo', 'Create new password')}
                </button>
              </>
            ) : (
              <>
                <button type="button" className="lx-btn lx-btn-outline" onClick={() => copyText(resetShareText())}>
                  <i className="isax isax-message-text" /> {t('admin.users.copyMessage', 'Copy message')}
                </button>
                <button type="button" className="lx-btn lx-btn-gold" onClick={closeReset}>
                  {t('admin.users.done', 'Done')}
                </button>
              </>
            )}
          </div>
        </GlassModal>
      )}

      {/* ── Ban User Modal ── */}
      <Modal
        title={t('admin.users.banUser', 'Ban User')}
        open={banModalVisible}
        onOk={confirmBan}
        onCancel={() => {
          setBanModalVisible(false);
          setBanReason('');
          setSelectedUserId(null);
        }}
        okText={t('admin.users.banUser', 'Ban User')}
        cancelText={t('common.cancel', 'Cancel')}
        okButtonProps={{ danger: true }}
      >
        <p style={{ color: 'var(--lx-text-mid)', marginBottom: 16 }}>
          {t('admin.users.banConfirm', 'Are you sure you want to ban this user?')}
        </p>
        <Input.TextArea
          placeholder={t('admin.users.banReason', 'Reason for banning (optional)')}
          value={banReason}
          onChange={(e) => setBanReason(e.target.value)}
          rows={3}
        />
      </Modal>
    </LuxuryDashboardLayout>
  );
};

export default AdminUsers;
