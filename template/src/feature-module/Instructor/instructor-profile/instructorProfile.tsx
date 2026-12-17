import LuxuryDashboardLayout from '../../../components/LuxuryDashboardLayout';
import { Link } from 'react-router-dom'
import { useAppSelector } from '../../../core/redux/hooks'
import { all_routes } from '../../router/all_routes'
import { useTranslation } from 'react-i18next'
import UserBadge from '../../../components/UserBadge';
import { getBadgeForUser } from '../../../config/badges';
import { uiLocale } from '../../../utils/uiLocale';

const InstructorProfile = () => {
  const { t, i18n } = useTranslation();
  const { user } = useAppSelector((state) => state.auth);
  const instructorBadge = getBadgeForUser(user?.role || 'INSTRUCTOR', 0);

  const formatDate = (dateString: string | undefined) => {
    if (!dateString) return '—';
    const date = new Date(dateString);
    return date.toLocaleDateString(uiLocale(), {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getSocialLinks = () => {
    if (!user?.socialLinks) return null;
    try {
      return JSON.parse(user.socialLinks);
    } catch {
      return null;
    }
  };

  const socialLinks = getSocialLinks();

  const getNameParts = (fullName: string | undefined) => {
    if (!fullName) return { firstName: 'N/A', lastName: 'N/A' };
    const parts = fullName.split(' ');
    return {
      firstName: parts[0] || 'N/A',
      lastName: parts.slice(1).join(' ') || 'N/A'
    };
  };

  const nameParts = getNameParts(user?.fullName);

  // ── Field card helper ────────────────────────────────────────────────────
  const FieldCard = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div
      style={{
        padding: 16,
        borderRadius: 'var(--lx-radius)',
        background: 'rgba(101, 28, 50, 0.02)',
        border: '1px solid rgba(101, 28, 50, 0.04)',
      }}
    >
      <p style={{ fontSize: 12, color: 'var(--lx-text-muted)', marginBottom: 4, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
        {label}
      </p>
      {children}
    </div>
  );

  return (
    <LuxuryDashboardLayout>
      {/* Header */}
      <div className="d-flex align-items-center justify-content-between mb-4">
        <h5 style={{ fontWeight: 700, color: 'var(--lx-text)', margin: 0 }}>{t('instructor.profilePage.title', 'My Profile')}</h5>
        <Link to={all_routes.instructorsettings} className="lx-btn lx-btn-outline lx-btn-sm">
          <i className="isax isax-edit-2" />
          {t('instructor.profilePage.editProfile', 'Edit Profile')}
        </Link>
      </div>

      {/* ── Badge Card ── */}
      <div
        style={{
          background: 'linear-gradient(135deg, #2B0F1E 0%, #4A1428 60%, #2B0F1E 100%)',
          border: `1px solid ${instructorBadge.color}44`,
          borderRadius: 16,
          padding: '24px 28px',
          marginBottom: 24,
          display: 'flex',
          alignItems: 'center',
          gap: 24,
          boxShadow: `0 4px 24px ${instructorBadge.color}18`,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: -40,
            right: -40,
            width: 180,
            height: 180,
            borderRadius: '50%',
            background: `radial-gradient(circle, ${instructorBadge.color}18, transparent 70%)`,
            pointerEvents: 'none',
          }}
        />
        <UserBadge badge={instructorBadge} size="lg" showLabel={false} showTooltip={false} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontSize: 12, fontWeight: 700, color: instructorBadge.color, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 4 }}>
            {t('badges.popup.yourBadge', 'Your Badge')}
          </p>
          <h5 style={{ fontWeight: 800, color: '#fff', fontSize: 20, marginBottom: 6, letterSpacing: 0.5, textTransform: 'uppercase' }}>
            {t(instructorBadge.nameKey, 'Instructor')}
          </h5>
          <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13, lineHeight: 1.6, margin: 0 }}>
            {t(instructorBadge.descKey)}
          </p>
        </div>
      </div>

      {/* Basic Information Card */}
      <div className="lx-card mb-4">
        <div className="lx-card-body">
          <h6 style={{ fontWeight: 700, color: 'var(--lx-text)', fontSize: 16, marginBottom: 20, paddingBottom: 12, borderBottom: '1px solid rgba(101, 28, 50, 0.06)' }}>
            {t('instructor.profilePage.basicInfo', 'Basic Information')}
          </h6>
          <div className="row g-4">
            <div className="col-md-4">
              <FieldCard label={t('instructor.profilePage.firstName', 'First Name')}>
                <span style={{ fontSize: 14, color: 'var(--lx-text)', fontWeight: 500 }}>{nameParts.firstName}</span>
              </FieldCard>
            </div>
            <div className="col-md-4">
              <FieldCard label={t('instructor.profilePage.lastName', 'Last Name')}>
                <span style={{ fontSize: 14, color: 'var(--lx-text)', fontWeight: 500 }}>{nameParts.lastName}</span>
              </FieldCard>
            </div>
            <div className="col-md-4">
              <FieldCard label={t('instructor.profilePage.registrationDate', 'Registration Date')}>
                <span style={{ fontSize: 14, color: 'var(--lx-text)', fontWeight: 500 }}>{formatDate(user?.createdAt)}</span>
              </FieldCard>
            </div>
            <div className="col-md-4">
              <FieldCard label={t('instructor.profilePage.role', 'Role')}>
                <span className="lx-badge badge-success">{t(`enums.role.${user?.role || 'INSTRUCTOR'}`, user?.role || 'INSTRUCTOR')}</span>
              </FieldCard>
            </div>
            <div className="col-md-4">
              <FieldCard label={t('instructor.profilePage.phone', 'Phone Number')}>
                <span style={{ fontSize: 14, color: 'var(--lx-text)', fontWeight: 500 }}>{user?.phone || t('instructor.profilePage.notProvided', 'Not provided')}</span>
              </FieldCard>
            </div>
            <div className="col-md-4">
              <FieldCard label={t('instructor.profilePage.email', 'Email')}>
                <span className="d-inline-flex align-items-center gap-2" style={{ fontSize: 14, color: 'var(--lx-text)', fontWeight: 500 }}>
                  {user?.email || '—'}
                  {user?.isEmailVerified && (
                    <i className="isax isax-verify5" style={{ color: 'var(--lx-green)', fontSize: 16 }} title={t('instructor.profilePage.verified', 'Verified')} />
                  )}
                </span>
              </FieldCard>
            </div>
            <div className="col-md-4">
              <FieldCard label={t('instructor.profilePage.accountStatus', 'Account Status')}>
                <span className={`lx-badge ${user?.isEmailVerified ? 'badge-success' : 'badge-warning'}`}>
                  {user?.isEmailVerified ? t('instructor.profilePage.verified', 'Verified') : t('instructor.profilePage.pendingVerification', 'Pending Verification')}
                </span>
              </FieldCard>
            </div>
            <div className="col-md-4">
              <FieldCard label={t('instructor.profilePage.subscriptionStatus', 'Subscription Status')}>
                <span
                  className={`lx-badge ${
                    user?.subscriptionStatus === 'ACTIVE' ? 'badge-success' :
                    user?.subscriptionStatus === 'EXPIRED' ? 'badge-danger' :
                    user?.subscriptionStatus === 'PAST_DUE' ? 'badge-warning' : 'badge-slate'
                  }`}
                >
                  {t(`enums.subscriptionStatus.${user?.subscriptionStatus || 'NONE'}`, user?.subscriptionStatus || 'None')}
                </span>
              </FieldCard>
            </div>
            {user?.subscriptionEndDate && (
              <div className="col-md-4">
                <FieldCard label={t('instructor.profilePage.subscriptionEnds', 'Subscription Ends')}>
                  <span style={{ fontSize: 14, color: 'var(--lx-text)', fontWeight: 500 }}>{formatDate(user.subscriptionEndDate)}</span>
                </FieldCard>
              </div>
            )}
            <div className="col-12">
              <FieldCard label={t('instructor.profilePage.bio', 'Bio')}>
                <span style={{ fontSize: 14, color: user?.bio ? 'var(--lx-text)' : 'var(--lx-text-muted)', fontWeight: 400, lineHeight: 1.7 }}>
                  {user?.bio || t('instructor.profilePage.noBio', 'No bio yet. Click "Edit Profile" to add one: students see it on your courses.')}
                </span>
              </FieldCard>
            </div>
          </div>
        </div>
      </div>

      {/* Social Links Card */}
      {socialLinks && (
        <div className="lx-card mb-4">
          <div className="lx-card-body">
            <h6 style={{ fontWeight: 700, color: 'var(--lx-text)', fontSize: 16, marginBottom: 20, paddingBottom: 12, borderBottom: '1px solid rgba(101, 28, 50, 0.06)' }}>
              {t('instructor.profilePage.socialLinks', 'Social Links')}
            </h6>
            <div className="d-flex flex-wrap gap-2">
              {[
                { key: 'website', icon: 'isax isax-global', label: t('instructor.profilePage.website', 'Website') },
                { key: 'linkedin', icon: 'isax isax-link', label: 'LinkedIn' },
                { key: 'twitter', icon: 'isax isax-message-text', label: 'Twitter' },
                { key: 'youtube', icon: 'isax isax-video-play', label: 'YouTube' },
                { key: 'instagram', icon: 'isax isax-camera', label: 'Instagram' },
              ]
                .filter((s) => socialLinks[s.key])
                .map((s) => (
                  <a
                    key={s.key}
                    href={socialLinks[s.key]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lx-btn lx-btn-outline lx-btn-sm"
                    style={{ textDecoration: 'none' }}
                  >
                    <i className={s.icon} />
                    {s.label}
                  </a>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Account Info Card */}
      <div className="lx-card">
        <div className="lx-card-body">
          <h6 style={{ fontWeight: 700, color: 'var(--lx-text)', fontSize: 16, marginBottom: 20, paddingBottom: 12, borderBottom: '1px solid rgba(101, 28, 50, 0.06)' }}>
            {t('instructor.profilePage.accountInfo', 'Account Information')}
          </h6>
          <div className="row g-4">
            <div className="col-md-6">
              <div className="d-flex align-items-center gap-3">
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 'var(--lx-radius)',
                    background: 'rgba(101, 28, 50, 0.04)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <i className="isax isax-user" style={{ fontSize: 20, color: 'var(--lx-primary)' }} />
                </div>
                <div>
                  <p style={{ fontSize: 12, color: 'var(--lx-text-muted)', marginBottom: 2, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{t('instructor.profilePage.userId', 'User ID')}</p>
                  <p style={{ color: 'var(--lx-text-mid)', marginBottom: 0, fontSize: 12, fontFamily: 'monospace' }}>{user?.id || '—'}</p>
                </div>
              </div>
            </div>
            <div className="col-md-6">
              <div className="d-flex align-items-center gap-3">
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 'var(--lx-radius)',
                    background: 'rgba(101, 28, 50, 0.04)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <i className="isax isax-calendar" style={{ fontSize: 20, color: 'var(--lx-primary)' }} />
                </div>
                <div>
                  <p style={{ fontSize: 12, color: 'var(--lx-text-muted)', marginBottom: 2, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>{t('instructor.profilePage.memberSince', 'Member Since')}</p>
                  <p style={{ color: 'var(--lx-text-mid)', marginBottom: 0, fontSize: 14 }}>{formatDate(user?.createdAt)}</p>
                </div>
              </div>
            </div>
          </div>
          <div style={{ marginTop: 24 }}>
            <Link to={all_routes.instructorsettings} className="lx-btn lx-btn-gold" style={{ textDecoration: 'none' }}>
              <i className="isax isax-edit-2" />
              {t('instructor.profilePage.editProfile', 'Edit Profile')}
            </Link>
          </div>
        </div>
      </div>
    </LuxuryDashboardLayout>
  );
}

export default InstructorProfile
