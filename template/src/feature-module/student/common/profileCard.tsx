import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { all_routes } from '../../router/all_routes';
import ImageWithBasePath from '../../../core/common/imageWithBasePath';
import { useAppSelector } from '../../../core/redux/hooks';
import { getFileUrl, getImageUrl } from '../../../environment';
import BadgeAvatar from '../../../components/BadgeAvatar';
import { getBadgeForUser, progressOf } from '../../../config/badges';

const ProfileCard = () => {
  const { t } = useTranslation()
  const { user } = useAppSelector((state) => state.auth);
  const { stats } = useAppSelector((state) => state.student);
  const userBadge = getBadgeForUser(user?.role || 'STUDENT', progressOf(stats, user));

  return (
    <div className="profile-card overflow-hidden bg-blue-gradient2 mb-5 p-5">
      <div className="profile-card-bg">
        <ImageWithBasePath
          src="assets/img/bg/card-bg-01.png"
          className="profile-card-bg-1"
          alt=""
        />
      </div>
      <div className="row align-items-center row-gap-3">
        <div className="col-lg-6">
          <div className="d-flex align-items-center">
            <div className="me-3">
              <BadgeAvatar
                avatarUrl={user?.avatarUrl ? (getImageUrl(user.avatarUrl, 256) ?? user.avatarUrl) : undefined}
                name={user?.fullName || 'S'}
                badge={userBadge}
                size="lg"
              />
            </div>
            <div>
              <h5 className="mb-1 text-white d-inline-flex align-items-center">
                <Link to={all_routes.studentProfile} className="text-white">
                  {user?.fullName || t('common.student', 'Student')}
                </Link>
                <Link
                  to={all_routes.studentSettings}
                  className="link-light fs-16 ms-2"
                >
                  <i className="isax isax-edit-2" />
                </Link>
              </h5>
              <p className="text-light">{t(`enums.role.${user?.role || 'STUDENT'}`, user?.role === 'INSTRUCTOR' ? 'Instructor' : user?.role === 'ADMIN' ? 'Admin' : 'Student')}</p>
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="d-flex align-items-center justify-content-lg-end flex-wrap gap-2">
            {user?.subscriptionStatus === "ACTIVE" ? (
              <span
                className="rounded-pill px-3 py-2 d-inline-flex align-items-center"
                style={{
                  background: 'linear-gradient(135deg, #C5973E 0%, #DEBB6B 50%, #C5973E 100%)',
                  color: '#1a1a2e',
                  fontWeight: 700,
                  fontSize: '13px',
                  boxShadow: '0 2px 10px rgba(197, 151, 62, 0.45)',
                  letterSpacing: '0.3px',
                }}
              >
                <i className="isax isax-crown-1 me-1" style={{ fontSize: '15px' }} />
                {t('student.profileCard.premiumMember', 'Premium Member')}
              </span>
            ) : (
              <Link
                to={all_routes.pricingPlan}
                className="btn btn-white rounded-pill"
              >
                <i className="isax isax-crown me-1" />
                {t('student.profileCard.getPremium', 'Get Premium')}
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfileCard;
