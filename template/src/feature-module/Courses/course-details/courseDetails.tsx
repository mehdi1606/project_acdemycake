import MemberBadgeAvatar from '../../../components/MemberBadgeAvatar';
import MemberLink from '../../../components/MemberLink';
import BackButton from '../../../components/BackButton';
import React, { useState, useEffect, useCallback } from 'react';
import useIsPhone from '../../../hooks/useIsPhone';
import { Link, useParams, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { all_routes } from '../../router/all_routes';
import { courseService } from '../../../services/api/course.service';
import {
  Course, CourseModule, CourseReview,
  PublicInstructorProfile, CreateReviewRequest,
} from '../../../services/api/types';
import { getFileUrl, getImageUrl } from '../../../environment';
import { sanitizeHtml } from '../../../core/common/sanitizeHtml';
import BadgeAvatar from '../../../components/BadgeAvatar';
import { getBadgeFromRole } from '../../../config/badges';
import { Spin, App, Rate, Collapse } from 'antd';
import { useAppDispatch, useAppSelector } from '../../../core/redux/hooks';
import { addToWishlist, removeFromWishlist } from '../../../core/redux/courseSlice';
import { selectForCheckout, checkoutItemFor } from '../../../core/redux/cartSlice';
import { useLocalizedCourse } from '../../../hooks/useLocalizedCourse';
import { getLocalizedCategory } from '../../../hooks/useLocalizedCategory';
import { assignmentService } from '../../../services/api/assignment.service';
import LiveMasterclassBooking, { liveSeatInfo, formatSessionDate, formatSessionTimeRange, useLiveBookingActions } from './LiveMasterclassBooking';
import ReactPlayer from 'react-player';
import CourseComments from '../../../components/courseComments/CourseComments';
import { courseCommentService } from '../../../services/api/courseComment.service';

const { Panel } = Collapse;
const route = all_routes;

/* helpers */
function fmtDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}hr`;
  return `${h}hr ${m}min`;
}
function fmtSecDuration(secs: number) { return fmtDuration(Math.floor(secs / 60)); }
type TFn = (key: string, def: string, opts?: Record<string, unknown>) => string;
function levelLabel(level: string, t: TFn) {
  const map: Record<string, string> = {
    BEGINNER: t('courses.list.beginner', 'Beginner'), INTERMEDIATE: t('courses.list.intermediate', 'Intermediate'),
    ADVANCED: t('courses.list.advanced', 'Advanced'), ALL_LEVELS: t('courses.list.allLevels', 'All Levels'),
  };
  return map[level] ?? level;
}
function timeAgo(dateStr: string, t: TFn): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return t('courseDetails.ago.today', 'Today');
  if (days === 1) return t('courseDetails.ago.yesterday', 'Yesterday');
  if (days < 30) return t('courseDetails.ago.days', '{{n}} days ago', { n: days });
  if (days < 365) return t('courseDetails.ago.months', '{{n}} months ago', { n: Math.floor(days / 30) });
  return t('courseDetails.ago.years', '{{n}} years ago', { n: Math.floor(days / 365) });
}
function parseSocialLinks(raw?: string): Record<string, string> {
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}

const StarBar = ({ pct }: { pct: number }) => (
  <div style={{ flex: 1, height: 6, borderRadius: 3, background: 'rgba(197,145,44,0.12)', overflow: 'hidden' }}>
    <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg,#C5973E,#DEBB6B)', borderRadius: 3 }} />
  </div>
);

/* ================================================ */
/** Reviews come flat from the server (userId, userName, userAvatar); older shape nested them under `user`. */
const revUserId = (r: CourseReview): string | undefined => (r as any).userId ?? (r.user?.id != null ? String(r.user.id) : undefined);
const revName = (r: CourseReview): string | undefined => r.user?.fullName ?? (r as any).userName;

const CourseDetails = () => {
  const { t, i18n } = useTranslation();
  const { slug }   = useParams<{ slug: string }>();
  const navigate   = useNavigate();
  const location   = useLocation();
  const dispatch   = useAppDispatch();
  const { isAuthenticated, user } = useAppSelector((s) => s.auth);
  const { message }               = App.useApp();

  const [course,       setCourse]       = useState<Course | null>(null);
  const [curriculum,   setCurriculum]   = useState<CourseModule[]>([]);
  const [reviews,      setReviews]      = useState<CourseReview[]>([]);
  const [instructor,   setInstructor]   = useState<PublicInstructorProfile | null>(null);
  const [loading,      setLoading]      = useState(true);
  const [enrolling,    setEnrolling]    = useState(false);
  const [wishlistBusy, setWishlistBusy] = useState(false);
  // ?tab=comments (from a notification) opens the course's discussion directly.
  const [activeTab,    setActiveTab]    = useState<'overview'|'curriculum'|'comments'|'instructor'|'reviews'>(
    () => (new URLSearchParams(location.search).get('tab') === 'comments' ? 'comments' : 'overview'));
  const [commentCount, setCommentCount] = useState(0);
  // a notification link opened while already on this page
  useEffect(() => {
    if (new URLSearchParams(location.search).get('tab') === 'comments') setActiveTab('comments');
  }, [location.search]);
  // the number on the Questions tab, before it is opened
  useEffect(() => {
    if (!course?.id || !isAuthenticated) { setCommentCount(0); return; }
    let off = false;
    courseCommentService.list(course.id, { size: 1 })
      .then((r) => { if (!off) setCommentCount(r.totalCount ?? 0); })
      .catch(() => {});
    return () => { off = true; };
  }, [course?.id, isAuthenticated]);
  const [promoPlaying, setPromoPlaying] = useState(false);

  /** Hero play button: show the Overview tab, scroll to the video and start it. */
  const playPromo = () => {
    setActiveTab('overview');
    setPromoPlaying(true);
    window.setTimeout(() => document.getElementById('sl-promo-video')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const [reviewRating,  setReviewRating]  = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingRev, setSubmittingRev] = useState(false);
  const [userReview,    setUserReview]    = useState<CourseReview | null>(null);
  /** True while an enrolled student still has an unmarked assignment (certificate withheld). */
  const [certPendingMark, setCertPendingMark] = useState(false);
  const isPhone = useIsPhone();

  // Phones get a fixed bottom action bar; keep the page end clear of it.
  useEffect(() => {
    if (!isPhone) return;
    document.body.classList.add('sl-has-bottom-bar');
    return () => document.body.classList.remove('sl-has-bottom-bar');
  }, [isPhone]);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    const load = async () => {
      try {
        setLoading(true);
        const courseData = await courseService.getCourseBySlug(slug);
        if (cancelled) return;
        setCourse(courseData);
        const [curr, revResp] = await Promise.all([
          courseService.getCourseCurriculum(courseData.id).catch(() => [] as CourseModule[]),
          courseService.getCourseReviews(courseData.id, 0, 10).catch(() => ({
            content: [] as CourseReview[], totalPages: 0, totalElements: 0,
            size: 10, number: 0, first: true, last: true, empty: true,
          })),
        ]);
        if (cancelled) return;
        setCurriculum(curr);
        setReviews(revResp.content ?? []);
        const own = (revResp.content ?? []).find((r) => r.isOwner);
        if (own) { setUserReview(own); setReviewRating(own.rating); setReviewComment(own.comment); }
        if (courseData.instructor?.id) {
          courseService.getInstructorProfile(courseData.instructor.id)
            .then((p) => { if (!cancelled) setInstructor(p); })
            .catch(() => {});
        }
      } catch {
        if (!cancelled) message.error(t('courseDetails.toast.loadFailed', 'Could not load this course. Please refresh the page.'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  // The certificate is only issued once every assignment of the course is passed (70%+).
  // A course without any assignment has no certificate at all.
  useEffect(() => {
    if (!course?.id || !course.isEnrolled || user?.role !== 'STUDENT') { setCertPendingMark(false); return; }
    let cancelled = false;
    assignmentService.getAssignmentsForCourse(course.id)
      .then(list => { if (!cancelled) setCertPendingMark((list ?? []).some(a => a.myPassed !== true)); })
      .catch(() => { if (!cancelled) setCertPendingMark(false); });
    return () => { cancelled = true; };
  }, [course?.id, course?.isEnrolled, user?.role]);

  /** Sends a visitor to sign in, explaining why, and brings them back to this page afterwards. */
  const goToLogin = useCallback((reason: 'enroll' | 'wishlist' | 'book') => {
    const msgs = {
      enroll:   t('authPrompt.enroll', "Create a free account or sign in to start this course — you'll come right back here."),
      wishlist: t('authPrompt.wishlist', "Create a free account or sign in to save courses to your wishlist — you'll come right back here."),
      book:     t('authPrompt.book', "Create a free account or sign in to book your place — you'll come right back here."),
    };
    message.info(msgs[reason]);
    navigate(route.login, { state: { from: `${location.pathname}${location.search}`, reason } });
  }, [t, message, navigate, location.pathname, location.search]);

  const handleEnroll = useCallback(async () => {
    if (!isAuthenticated) { goToLogin('enroll'); return; }
    if (!course) return;
    try {
      setEnrolling(true);
      await courseService.enrollInCourse(course.id);
      if (user?.role === 'ADMIN') {
        message.success(t('courseDetails.toast.accessGranted', 'Access granted!'));
        navigate(`${route.courseWatch}/${course.slug}`);
        return;
      }
      message.success(t('courseDetails.toast.enrolled', 'Successfully enrolled!'));
      const updated = await courseService.getCourseBySlug(slug!);
      setCourse(updated);
    } catch (err: any) {
      const serverMsg: string = err?.response?.data?.message ?? '';
      if (serverMsg.toLowerCase().includes('already enrolled')) {
        message.info(t('courseDetails.toast.alreadyEnrolled', 'You are already enrolled')); navigate(`${route.courseWatch}/${course.slug}`);
      } else if (serverMsg.toLowerCase().includes('subscription')) {
        message.warning(t('courseDetails.toast.subRequired', 'This course is included with Premium. Choose a plan to start learning.')); navigate(route.pricingPlan);
      } else if (serverMsg.toLowerCase().includes('purchase') || serverMsg.toLowerCase().includes('masterclass')) {
        message.warning(t('courseDetails.toast.purchaseRequired', 'This masterclass has to be purchased first.'));
      } else {
        message.error(t('courseDetails.toast.enrollFailed', 'Could not enrol you. Please try again.'));
      }
    } finally { setEnrolling(false); }
  }, [isAuthenticated, user, course, slug, message, navigate, goToLogin, t]);

  /** Silent reload (fresh seat availability for a live masterclass). */
  const refreshCourse = useCallback(() => {
    if (!slug) return;
    courseService.getCourseBySlug(slug).then(setCourse).catch(() => {});
  }, [slug]);

  const handleWishlist = useCallback(async () => {
    if (!isAuthenticated) { goToLogin('wishlist'); return; }
    if (!course || wishlistBusy) return;
    try {
      setWishlistBusy(true);
      if (course.isWishlisted) {
        await dispatch(removeFromWishlist(course.id)).unwrap(); message.success(t('courseDetails.toast.wishlistRemoved', 'Removed from wishlist'));
      } else {
        await dispatch(addToWishlist(course.id)).unwrap(); message.success(t('courseDetails.toast.wishlistAdded', 'Added to wishlist'));
      }
      const updated = await courseService.getCourseBySlug(slug!); setCourse(updated);
    } catch { message.error(t('courseDetails.toast.wishlistFailed', 'Could not update your wishlist. Please try again.')); }
    finally { setWishlistBusy(false); }
  }, [isAuthenticated, course, wishlistBusy, slug, dispatch, message, goToLogin, t]);

  const handleBuyNow = useCallback(() => {
    if (!course) return;
    dispatch(selectForCheckout(checkoutItemFor(course)));
    navigate(route.courseCheckout);
  }, [course, dispatch, navigate, route.courseCheckout]);

  const handleSubmitReview = useCallback(async () => {
    if (!isAuthenticated) { goToLogin('enroll'); return; }
    if (!course || reviewRating === 0) { message.warning(t('courseDetails.toast.pickRating', 'Please choose a star rating')); return; }
    if (!reviewComment.trim()) { message.warning(t('courseDetails.toast.writeComment', 'Please write a short comment')); return; }
    try {
      setSubmittingRev(true);
      const req: CreateReviewRequest = { rating: reviewRating, reviewText: reviewComment.trim() };
      if (userReview) {
        await courseService.updateReview(course.id, String(userReview.id), req); message.success(t('courseDetails.toast.reviewUpdated', 'Review updated!'));
      } else {
        await courseService.createReview(course.id, req); message.success(t('courseDetails.toast.reviewSubmitted', 'Review submitted! Thank you.'));
      }
      const rev2 = await courseService.getCourseReviews(course.id, 0, 10);
      setReviews(rev2.content ?? []);
      const own = (rev2.content ?? []).find((r) => r.isOwner); if (own) setUserReview(own);
    } catch { message.error(t('courseDetails.toast.reviewFailed', 'Could not submit your review. Please try again.')); }
    finally { setSubmittingRev(false); }
  }, [isAuthenticated, course, reviewRating, reviewComment, userReview, message, goToLogin, t]);

  // Booking actions for a LIVE masterclass (used by the phone bottom bar; the sidebar panel has its own).
  const liveActions = useLiveBookingActions(course, { isAuthenticated, user: user as any, onRefresh: refreshCourse });

  /* loading */
  if (loading) return (
    <div style={{ background: '#F2EFE8', minHeight: '100vh' }}>
      <div style={{ background: 'linear-gradient(135deg,#1a0a0f 0%,#2d1018 60%,#3a1420 100%)', height: 320 }} />
      <div style={{ textAlign: 'center', paddingTop: 120 }}>
        <Spin size="large" />
        <p style={{ marginTop: 16, color: '#9A8080', fontSize: 14 }}>{t('courses.watch.loadingCourse', 'Loading course…')}</p>
      </div>
    </div>
  );

  if (!course) return (
    <div style={{ background: '#F2EFE8', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ textAlign: 'center' }}>
        <i className="isax isax-book" style={{ fontSize: 72, color: 'rgba(107,29,42,0.15)', display: 'block', marginBottom: 20 }} />
        <h3 style={{ fontFamily: "'Playfair Display',serif", color: '#2C1810', marginBottom: 8 }}>{t('courses.list.noCoursesFound', 'No courses found')}</h3>
        <p style={{ color: '#9A8080', marginBottom: 24 }}>{t('courseDetails.courseNotFound', 'This course does not exist or has been removed.')}</p>
        <Link to={route.courseGrid} style={{
          display: 'inline-block', padding: '12px 28px', borderRadius: 10, fontWeight: 700,
          background: 'linear-gradient(135deg,#651C32,#8B2335)', color: '#fff', textDecoration: 'none',
        }}>{t('student.dashboard.browseCourses', 'Browse Courses')}</Link>
      </div>
    </div>
  );

  /* non-null from here — narrow once */
  const c = course;

  const hasDiscount = c.originalPrice && c.price && c.originalPrice > c.price;
  const discountPct = hasDiscount ? Math.round(((c.originalPrice! - c.price!) / c.originalPrice!) * 100) : 0;
  const isAdmin       = isAuthenticated && user?.role === 'ADMIN';
  const isInstructor  = isAuthenticated && user?.role === 'INSTRUCTOR';
  // Only the course owner gets the instructor preview; other instructors see the normal buyer view.
  const isOwnInstructor = isInstructor && !!user?.id && c.instructor?.id === user.id;
  const _isStaff      = isAdmin || isInstructor;
  const hasActiveSub  = isAuthenticated && user?.subscriptionStatus === 'ACTIVE'
    && !!user?.subscriptionEndDate && new Date(user.subscriptionEndDate) > new Date();
  const isPlan        = c.courseType === 'PLAN' || !c.courseType;
  const isMasterclass = c.courseType === 'MASTERCLASS';

  // A LIVE masterclass is an in-person session: booked on WhatsApp or paid by card
  // (see LiveMasterclassBooking).
  const isLiveMasterclass = isMasterclass && c.masterclassFormat === 'LIVE';
  // Seats remaining for a live session, as computed by the server (paid seats +
  // in-progress card payments). Null when the instructor set no limit.
  const { capacity: seatCap, remaining: seatsLeft } = liveSeatInfo(c);

  const thumb        = getImageUrl(c.thumbnailUrl, 960) ?? `${process.env.PUBLIC_URL}/assets/img/course/course-01.jpg`;
  const instrAvatar  = getImageUrl(c.instructor?.avatarUrl ?? instructor?.avatarUrl, 256) ?? `${process.env.PUBLIC_URL}/assets/img/user/user-01.jpg`;
  const totalLessons = curriculum.reduce((s, m) => s + (m.lessons?.length ?? 0), 0);
  const quizLessons  = curriculum.reduce((s, m) => s + (m.lessons?.filter((l) => l.contentType === 'QUIZ').length ?? 0), 0);
  const totalDurSec  = curriculum.reduce((s, m) => s + (m.totalDurationSeconds ?? 0), 0);
  const socialLinks  = parseSocialLinks(instructor?.socialLinks);
  const ratingDist   = [5, 4, 3, 2, 1].map((star) => {
    const pct = star === Math.round(c.ratingAverage) ? Math.min(100, Math.round(c.ratingCount * 0.6))
      : star === Math.round(c.ratingAverage) - 1 ? 30 : star === Math.round(c.ratingAverage) + 1 ? 15 : 5;
    return { star, count: Math.round(c.ratingCount * pct / 100), pct };
  });

  const ALL_TABS = ['overview', 'curriculum', 'comments', 'instructor', 'reviews'] as const;
  const lessonTitles = Object.fromEntries(curriculum.flatMap((m) => (m.lessons ?? []).map((l) => [l.id, l.titleTr || l.title] as [string, string])));
  // A LIVE masterclass has no recorded lessons, so its Curriculum tab is hidden.
  const TABS = ALL_TABS.filter((tab) => !(isLiveMasterclass && tab === 'curriculum'));

  /* ===== RENDER ===== */
  return (
    <div style={{ background: '#F2EFE8', minHeight: '100vh' }}>

      {/* HERO */}
      <div style={{
        position: 'relative', overflow: 'hidden',
        background: 'linear-gradient(145deg,#0e0508 0%,#1e0a10 35%,#2d1018 65%,#3d1522 100%)',
        paddingBottom: 0,
      }}>
        <div style={{ position: 'absolute', top: -80, right: -80, width: 400, height: 400, borderRadius: '50%', background: 'radial-gradient(circle,rgba(197,145,62,0.08) 0%,transparent 70%)', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', bottom: -60, left: -60, width: 300, height: 300, borderRadius: '50%', background: 'radial-gradient(circle,rgba(107,29,42,0.18) 0%,transparent 70%)', pointerEvents: 'none' }} />

        {/* Back + breadcrumb: starts below the site's fixed header (60px + notch on phones, 69px on computers) */}
        <div style={{ maxWidth: 1200, margin: '0 auto', padding: isPhone ? 'calc(env(safe-area-inset-top, 0px) + 76px) 16px 0' : '92px 24px 0', position: 'relative', zIndex: 1 }}>
          <div style={{ marginBottom: 16 }}><BackButton tone="dark" fallback={route.courseGrid} /></div>
          <nav style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'rgba(255,255,255,0.45)', marginBottom: 28 }}>
            <Link to={route.homeone} style={{ color: 'rgba(197,145,62,0.7)', textDecoration: 'none', fontWeight: 500 }}>{t('sharedComponents.breadcrumb.home', 'Home')}</Link>
            <i className="fa-solid fa-chevron-right" style={{ fontSize: 9 }} />
            <Link to={route.courseGrid} style={{ color: 'rgba(197,145,62,0.7)', textDecoration: 'none', fontWeight: 500 }}>{t('nav.courses', 'Courses')}</Link>
            <i className="fa-solid fa-chevron-right" style={{ fontSize: 9 }} />
            <span style={{ color: 'rgba(255,255,255,0.55)' }}>{c.title}</span>
          </nav>
        </div>

        {/* Hero grid: info left, thumbnail right */}
        <div className="sl-cd-hero-grid" style={{ maxWidth: 1200, margin: '0 auto', padding: '0 24px 48px', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) min(420px,40%)', gap: 40, alignItems: 'center' }}>

          {/* LEFT */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
              {c.category?.name && (
                <span style={{
                  background: 'linear-gradient(135deg,rgba(197,145,62,0.25),rgba(197,145,62,0.12))',
                  color: '#DEBB6B', fontSize: 11, fontWeight: 800, padding: '4px 14px',
                  borderRadius: 20, border: '1px solid rgba(197,145,62,0.25)',
                  letterSpacing: '0.05em', textTransform: 'uppercase',
                }}>
                  {c.category.name}
                </span>
              )}
              <span style={{
                background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.65)',
                fontSize: 11, fontWeight: 600, padding: '4px 14px', borderRadius: 20,
                border: '1px solid rgba(255,255,255,0.1)',
              }}>
                {levelLabel(c.level, t as TFn)}
              </span>
              {!c.requiresPurchase && !isPlan && (
                <span style={{ background: 'rgba(16,185,129,0.18)', color: '#34D399', fontSize: 11, fontWeight: 800, padding: '4px 14px', borderRadius: 20, border: '1px solid rgba(16,185,129,0.25)', textTransform: 'uppercase' }}>{t('courseDetails.free', 'Free')}</span>
              )}
              {c.isEnrolled && (
                <span style={{ background: 'rgba(16,185,129,0.18)', color: '#34D399', fontSize: 11, fontWeight: 800, padding: '4px 14px', borderRadius: 20, border: '1px solid rgba(16,185,129,0.25)', textTransform: 'uppercase' }}>
                  <i className="fa-solid fa-check" style={{ marginInlineEnd: 4 }} />{t('courseDetails.enrolled', 'Enrolled')}
                </span>
              )}
            </div>

            <h1 style={{
              fontFamily: "'Playfair Display', serif",
              fontSize: 'clamp(26px, 4vw, 40px)',
              fontWeight: 800, color: '#fff', lineHeight: 1.25, marginBottom: 14,
              textShadow: '0 2px 20px rgba(0,0,0,0.3)',
            }}>{c.title}</h1>

            {c.shortDescription && (
              <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: 15, lineHeight: 1.7, marginBottom: 20, maxWidth: 520 }}>
                {c.shortDescriptionTr || c.shortDescription}
              </p>
            )}

            <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginBottom: 18 }}>
              {(isLiveMasterclass ? [
                // Live session: show when / where / availability instead of lesson stats.
                ...(c.sessionDate ? [{ icon: 'fa-calendar-day', val: formatSessionDate(c.sessionDate, i18n.language || 'fr') ?? '' }] : []),
                ...(formatSessionTimeRange(c) ? [{ icon: 'fa-clock', val: formatSessionTimeRange(c) as string }] : []),
                ...(c.sessionLocation ? [{ icon: 'fa-location-dot', val: c.sessionLocation }] : []),
                ...(seatsLeft !== null ? [{ icon: 'fa-users', val: seatsLeft > 0
                    ? t('courseDetails.placesLeftOf', '{{count}} of {{capacity}} places left', { count: seatsLeft, capacity: seatCap })
                    : t('liveBooking.status.full', 'Fully booked') }] : []),
              ] : [
                { icon: 'fa-book-open', val: t('courseDetails.lessonCount', '{{count}} lessons', { count: totalLessons }) },
                ...(c.durationMinutes > 0 ? [{ icon: 'fa-clock', val: fmtDuration(c.durationMinutes) }] : []),
                { icon: 'fa-users', val: `${c.enrolledCount?.toLocaleString()} ${t('common.enrolled', 'Enrolled')}` },
                ...(quizLessons > 0 ? [{ icon: 'fa-circle-question', val: t('courseDetails.quizCount', '{{count}} quizzes', { count: quizLessons }) }] : []),
              ]).map((s, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>
                  <i className={`fa-solid ${s.icon}`} style={{ color: 'rgba(197,145,62,0.8)', fontSize: 13 }} />
                  <span>{s.val}</span>
                </div>
              ))}
            </div>

            {(c.ratingCount ?? 0) > 0 ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 22 }}>
                <span style={{ fontSize: 22, fontWeight: 800, color: '#DEBB6B', lineHeight: 1 }}>
                  {c.ratingAverage?.toFixed(1)}
                </span>
                <Rate disabled value={c.ratingAverage} allowHalf style={{ fontSize: 15, color: '#C5973E' }} />
                <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13 }}>{t('courseDetails.reviewCount', '({{count}} reviews)', { count: c.ratingCount })}</span>
              </div>
            ) : (
              <div style={{ marginBottom: 22 }}>
                <span style={{ background: 'rgba(197,145,62,0.2)', color: '#DEBB6B', fontSize: 12, fontWeight: 800, padding: '4px 14px', borderRadius: 20, border: '1px solid rgba(197,145,62,0.3)' }}>
                  {t('common.new', 'New')}
                </span>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <BadgeAvatar
                avatarUrl={instrAvatar}
                name={c.instructor?.fullName}
                badge={getBadgeFromRole('INSTRUCTOR')}
                size="sm"
              />
              <div>
                <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11, marginBottom: 2 }}>{t('courseDetails.createdBy', 'Created by')}</div>
                <button
                  onClick={() => setActiveTab('instructor')}
                  style={{ background: 'none', border: 'none', padding: 0, color: '#DEBB6B', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}
                >
                  {c.instructor?.fullName}
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT: Thumbnail */}
          <div>
            <div style={{
              borderRadius: 20, overflow: 'hidden', position: 'relative',
              boxShadow: '0 30px 80px rgba(0,0,0,0.5), 0 0 0 1px rgba(197,145,62,0.15)',
              aspectRatio: '16/10',
            }}>
              <img
                src={thumb} alt={c.title}
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                onError={(e) => { const img = e.target as HTMLImageElement; if (!img.dataset.fallback) { img.dataset.fallback = '1'; img.src = `${process.env.PUBLIC_URL}/assets/img/course/course-01.jpg`; } }}
              />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top,rgba(30,10,16,0.4) 0%,transparent 60%)', pointerEvents: 'none' }} />
              {c.previewVideoUrl && (
                <button
                  type="button"
                  onClick={playPromo}
                  aria-label={t('courseDetails.playPromo', 'Play the course video')}
                  style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', background: 'none', border: 'none', padding: 0, width: '100%' }}
                >
                  <div style={{
                    width: 70, height: 70, borderRadius: '50%',
                    background: 'rgba(255,255,255,0.95)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    boxShadow: '0 4px 30px rgba(0,0,0,0.35)',
                    transition: 'transform 0.2s',
                  }}>
                    <i className="fa-solid fa-play" style={{ fontSize: 24, color: '#651C32', marginLeft: 4 }} />
                  </div>
                </button>
              )}
              {isMasterclass && (
                <div style={{ position: 'absolute', top: 16, left: 16, background: 'linear-gradient(135deg,#C5973E,#DEBB6B)', color: '#fff', fontWeight: 800, fontSize: 11, padding: '4px 14px', borderRadius: 20, letterSpacing: '0.06em' }}>
                  <span style={{ textTransform: 'uppercase' }}>{t('courseDetails.masterclassBadge', 'Masterclass')}</span>
                </div>
              )}
            </div>
          </div>

        </div>

        <svg viewBox="0 0 1440 40" style={{ display: 'block', marginBottom: -1 }} preserveAspectRatio="none">
          <path d="M0,40 C360,0 1080,0 1440,40 L1440,40 L0,40 Z" fill="#F2EFE8" />
        </svg>
      </div>

      {/* BODY */}
      <div style={{ background: '#F2EFE8', paddingBottom: 80 }}>
        <div className="sl-cd-main-grid" style={{ maxWidth: 1200, margin: '0 auto', padding: '48px 24px 0', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) min(360px,34%)', gap: 32, alignItems: 'start' }}>

          {/* LEFT: Tabs */}
          <div style={{ minWidth: 0, overflow: 'hidden' }}>

            {/* Tab nav */}
            <div style={{
              display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 32,
              background: '#fff', borderRadius: 14, padding: 6,
              boxShadow: '0 2px 20px rgba(78,20,32,0.06)',
              border: '1px solid rgba(197,145,44,0.1)',
            }}>
              {TABS.map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  style={{
                    flex: 1, padding: '10px 8px', border: 'none', cursor: 'pointer',
                    fontWeight: 700, fontSize: 13, textTransform: 'capitalize',
                    borderRadius: 10, transition: 'all 0.22s ease',
                    background: activeTab === tab ? 'linear-gradient(135deg,#651C32,#8B2335)' : 'transparent',
                    color: activeTab === tab ? '#fff' : '#7A6060',
                    boxShadow: activeTab === tab ? '0 4px 14px rgba(101,28,50,0.25)' : 'none',
                  }}
                >
                  {{
                    overview: t('courseDetails.tab.overview', 'Overview'),
                    curriculum: t('courseDetails.tab.curriculum', 'Curriculum'),
                    comments: t('courseDetails.tab.comments', 'Questions'),
                    instructor: t('courseDetails.tab.instructor', 'Instructor'),
                    reviews: t('courseDetails.tab.reviews', 'Reviews'),
                  }[tab]}
                  {tab === 'comments' && commentCount > 0 && (
                    <span style={{
                      marginInlineStart: 5, fontSize: 10, fontWeight: 800,
                      background: activeTab === tab ? 'rgba(255,255,255,0.25)' : 'rgba(107,29,42,0.08)',
                      color: activeTab === tab ? '#fff' : '#6B1D2A',
                      padding: '1px 6px', borderRadius: 10,
                    }}>
                      {commentCount}
                    </span>
                  )}
                  {tab === 'reviews' && c.ratingCount > 0 && (
                    <span style={{
                      marginLeft: 5, fontSize: 10, fontWeight: 800,
                      background: activeTab === tab ? 'rgba(255,255,255,0.25)' : 'rgba(107,29,42,0.08)',
                      color: activeTab === tab ? '#fff' : '#6B1D2A',
                      padding: '1px 6px', borderRadius: 10,
                    }}>
                      {c.ratingCount}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* OVERVIEW */}
            {activeTab === 'overview' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

                <div style={cardStyle}>
                  <SectionTitle>{t('courses.details.overview', 'Overview')}</SectionTitle>
                  <div style={{ color: '#4b5563', lineHeight: 1.8, fontSize: 15, wordBreak: 'break-word', overflowWrap: 'break-word', overflow: 'hidden' }}
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(c.description || c.shortDescriptionTr || c.shortDescription || '') }} />
                </div>

                {c.previewVideoUrl && (
                  <div id="sl-promo-video" style={{ ...cardStyle, scrollMarginTop: 90 }}>
                    <SectionTitle>{t('courses.details.promoVideo', 'Watch the video')}</SectionTitle>
                    <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', borderRadius: 14, overflow: 'hidden', background: '#000' }}>
                      <ReactPlayer
                        url={c.previewVideoUrl}
                        controls
                        playing={promoPlaying}
                        onPlay={() => setPromoPlaying(true)}
                        onPause={() => setPromoPlaying(false)}
                        width="100%"
                        height="100%"
                        style={{ position: 'absolute', inset: 0 }}
                      />
                    </div>
                  </div>
                )}

                {(c.whatYouWillLearnTr || c.whatYouWillLearn)?.trim() && (
                  <div style={{ ...cardStyle, background: 'linear-gradient(135deg,rgba(197,145,62,0.04) 0%,#fff 60%)', border: '1px solid rgba(197,145,62,0.15)' }}>
                    <SectionTitle accent>{t('courses.details.whatYouLearn', "What You'll Learn")}</SectionTitle>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))', gap: '8px 16px' }}>
                      {(c.whatYouWillLearnTr || c.whatYouWillLearn)!.split('\n').filter((o) => o.trim()).map((obj, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                          <div style={{
                            width: 22, height: 22, borderRadius: '50%', background: 'rgba(16,185,129,0.12)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1,
                          }}>
                            <i className="fa-solid fa-check" style={{ color: '#10B981', fontSize: 10 }} />
                          </div>
                          <span style={{ fontSize: 14, color: '#374151', lineHeight: 1.55 }}>{obj.trim()}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(c.requirementsTr || c.requirements)?.trim() && (
                  <div style={cardStyle}>
                    <SectionTitle>{t('courses.details.requirements', 'Requirements')}</SectionTitle>
                    <ul style={{ paddingLeft: 0, listStyle: 'none', margin: 0 }}>
                      {(c.requirementsTr || c.requirements)!.split('\n').filter((r) => r.trim()).map((req, i) => (
                        <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 10, color: '#4b5563', fontSize: 14 }}>
                          <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#C5973E', flexShrink: 0, marginTop: 7 }} />
                          {req.trim()}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {c.targetAudience?.trim() && (
                  <div style={cardStyle}>
                    <SectionTitle>{t('courseDetails.whoFor', 'Who this course is for')}</SectionTitle>
                    <ul style={{ paddingLeft: 0, listStyle: 'none', margin: 0 }}>
                      {c.targetAudience!.split('\n').filter((line) => line.trim()).map((line, i) => (
                        <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 10, color: '#4b5563', fontSize: 14 }}>
                          <i className="fa-solid fa-user-check" style={{ color: '#651C32', fontSize: 13, marginTop: 2, flexShrink: 0 }} />
                          {line.trim()}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* CURRICULUM */}
            {activeTab === 'curriculum' && (
              <div>
                <div style={{ ...cardStyle, marginBottom: 20 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <SectionTitle noMargin>{t('courses.details.curriculum', 'Curriculum')}</SectionTitle>
                    <div style={{ display: 'flex', gap: 16, fontSize: 13, color: '#9A8080' }}>
                      <span><i className="fa-solid fa-layer-group" style={{ color: '#C5973E', marginInlineEnd: 4 }} />{t('courseDetails.moduleCount', '{{count}} modules', { count: curriculum.length })}</span>
                      <span><i className="fa-solid fa-book-open" style={{ color: '#651C32', marginInlineEnd: 4 }} />{t('courseDetails.lessonCount', '{{count}} lessons', { count: totalLessons })}</span>
                      <span><i className="fa-solid fa-clock" style={{ color: '#10B981', marginRight: 4 }} />{fmtSecDuration(totalDurSec)}</span>
                    </div>
                  </div>
                </div>

                {curriculum.length === 0 ? (
                  <div style={{ ...cardStyle, textAlign: 'center', padding: '48px 24px', color: '#9ca3af' }}>
                    <i className="isax isax-book" style={{ fontSize: 52, display: 'block', marginBottom: 12, opacity: 0.3 }} />
                    <p style={{ margin: 0 }}>{t('courseDetails.curriculumSoon', 'Curriculum will be available soon.')}</p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {curriculum.map((mod, mi) => (
                      <div key={mod.id} style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
                        <Collapse accordion expandIconPosition="end" bordered={false} style={{ background: 'transparent' }}>
                          <Panel
                            key={mod.id}
                            style={{ border: 'none' }}
                            header={
                              <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '4px 0' }}>
                                <div style={{
                                  width: 34, height: 34, borderRadius: 10,
                                  background: 'linear-gradient(135deg,rgba(101,28,50,0.1),rgba(101,28,50,0.05))',
                                  border: '1px solid rgba(101,28,50,0.12)',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  fontSize: 13, fontWeight: 800, color: '#651C32', flexShrink: 0,
                                }}>
                                  {mi + 1}
                                </div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div style={{ fontWeight: 700, color: '#2C1810', fontSize: 14, marginBottom: 2 }}>{mod.titleTr || mod.title}</div>
                                  <div style={{ fontSize: 12, color: '#9A8080' }}>
                                    {t('courseDetails.lessonCount', '{{count}} lessons', { count: mod.lessons?.length ?? 0 })}
                                    {mod.totalDurationSeconds ? ` · ${fmtSecDuration(mod.totalDurationSeconds)}` : ''}
                                  </div>
                                </div>
                              </div>
                            }
                          >
                            {(mod.lessons ?? []).length === 0 ? (
                              <p style={{ padding: '8px 16px 16px', color: '#9ca3af', fontSize: 13, margin: 0 }}>{t('courseDetails.noLessonsYet', 'No lessons yet')}</p>
                            ) : (mod.lessons ?? []).map((lesson, li) => {
                              const isQuiz  = lesson.contentType === 'QUIZ';
                              const isVideo = lesson.contentType === 'VIDEO';
                              const iconCls   = isQuiz ? 'fa-circle-question' : isVideo ? 'fa-circle-play' : 'fa-file-lines';
                              const iconColor = isQuiz ? '#C5973E' : isVideo ? '#A6192E' : '#8B6D5E';
                              const durMin    = Math.floor((lesson.videoDurationSeconds ?? 0) / 60);
                              return (
                                <div key={lesson.id} style={{
                                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                  padding: '10px 20px',
                                  borderTop: li === 0 ? '1px solid rgba(197,145,44,0.08)' : 'none',
                                  borderBottom: '1px solid rgba(197,145,44,0.06)',
                                  background: li % 2 === 0 ? 'rgba(242,239,232,0.4)' : 'transparent',
                                }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
                                    {lesson.isCompleted ? (
                                      <i className="fa-solid fa-circle-check" style={{ color: '#10B981', fontSize: 16, flexShrink: 0 }} />
                                    ) : (
                                      <i className={`fa-solid ${iconCls}`} style={{ color: iconColor, fontSize: 16, flexShrink: 0 }} />
                                    )}
                                    <span style={{ fontSize: 13, color: lesson.isCompleted ? '#10B981' : '#374151', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {lesson.titleTr || lesson.title}
                                    </span>
                                    {(lesson.isPreview || lesson.isFreePreview) && (
                                      <span style={{ background: '#ECFDF5', color: '#10B981', fontSize: 10, fontWeight: 800, padding: '1px 7px', borderRadius: 10, flexShrink: 0 }}>{t('courseDetails.preview', 'Preview')}</span>
                                    )}
                                    {isQuiz && (
                                      <span style={{ background: '#FFFBEB', color: '#D97706', fontSize: 10, fontWeight: 800, padding: '1px 7px', borderRadius: 10, flexShrink: 0 }}>{t('courseDetails.quizBadge', 'Quiz')}</span>
                                    )}
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                                    {isQuiz && c.isEnrolled && (
                                      <Link to={`${route.studentQuizQuestion}?lessonId=${lesson.id}`} style={{
                                        fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 8,
                                        background: 'rgba(245,158,11,0.1)', color: '#D97706',
                                        textDecoration: 'none', border: '1px solid rgba(245,158,11,0.2)',
                                      }}>{t('courseDetails.takeQuiz', 'Take Quiz')}</Link>
                                    )}
                                    {durMin > 0 && (
                                      <span style={{ fontSize: 11, color: '#9ca3af', minWidth: 36, textAlign: 'right' }}>{t('courseDetails.minutesShort', '{{n}} min', { n: durMin })}</span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </Panel>
                        </Collapse>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* INSTRUCTOR */}
            {activeTab === 'instructor' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
                <div style={{
                  ...cardStyle,
                  background: 'linear-gradient(135deg,rgba(101,28,50,0.03) 0%,#fff 50%)',
                  border: '1px solid rgba(101,28,50,0.08)',
                }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 24, flexWrap: 'wrap' }}>
                    <BadgeAvatar
                      avatarUrl={instrAvatar}
                      name={c.instructor?.fullName}
                      badge={getBadgeFromRole('INSTRUCTOR')}
                      size="lg"
                    />

                    <div style={{ flex: 1, minWidth: 200 }}>
                      <h4 style={{ fontFamily: "'Playfair Display',serif", fontSize: 22, fontWeight: 800, color: '#2C1810', marginBottom: 4 }}>
                        {instructor?.fullName ?? c.instructor?.fullName}
                      </h4>
                      {c.instructor?.headline && (
                        <p style={{ color: '#9A8080', fontSize: 14, marginBottom: 16 }}>{c.instructor.headline}</p>
                      )}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginBottom: 16 }}>
                        {[
                          { icon: 'fa-star',    color: '#C5973E', val: (instructor?.averageRating ?? 0).toFixed(1), label: t('common.rating', 'Rating') },
                          { icon: 'fa-users',   color: '#A6192E', val: (instructor?.totalStudents ?? 0).toLocaleString(), label: t('common.students', 'students') },
                          { icon: 'fa-book',    color: '#651C32', val: instructor?.totalCourses ?? 0, label: t('nav.courses', 'Courses') },
                          { icon: 'fa-comment', color: '#8A6416', val: instructor?.totalReviews ?? 0, label: t('common.reviews', 'reviews') },
                        ].map((s) => (
                          <div key={s.label} style={{ textAlign: 'center' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, justifyContent: 'center' }}>
                              <i className={`fa-solid ${s.icon}`} style={{ color: s.color, fontSize: 13 }} />
                              <strong style={{ color: '#2C1810', fontSize: 16 }}>{s.val}</strong>
                            </div>
                            <div style={{ color: '#9A8080', fontSize: 11 }}>{s.label}</div>
                          </div>
                        ))}
                      </div>
                      {Object.keys(socialLinks).length > 0 && (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {Object.entries(socialLinks).map(([platform, url]) => {
                            if (!url) return null;
                            const icons: Record<string, string>  = { facebook: 'fa-facebook', twitter: 'fa-twitter', linkedin: 'fa-linkedin', youtube: 'fa-youtube', instagram: 'fa-instagram', website: 'fa-globe' };
                            const colors: Record<string, string> = { facebook: '#1877F2', twitter: '#1DA1F2', linkedin: '#0A66C2', youtube: '#FF0000', instagram: '#E1306C', website: '#651C32' };
                            return (
                              <a key={platform} href={url} target="_blank" rel="noopener noreferrer"
                                style={{
                                  width: 36, height: 36, borderRadius: '50%',
                                  background: `${colors[platform] ?? '#6B7280'}12`,
                                  color: colors[platform] ?? '#6B7280',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  textDecoration: 'none', fontSize: 15,
                                  border: `1px solid ${colors[platform] ?? '#6B7280'}25`,
                                }}>
                                <i className={`fa-brands ${icons[platform] ?? 'fa-link'}`} />
                              </a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {instructor?.bio && (
                    <div style={{ marginTop: 24, paddingTop: 24, borderTop: '1px solid rgba(197,145,62,0.1)' }}>
                      <p style={{ color: '#4b5563', fontSize: 14, lineHeight: 1.85, margin: 0 }}>{instructor.bio}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* QUESTIONS & COMMENTS: the course's private discussion */}
            {activeTab === 'comments' && (
              <div style={{ ...cardStyle, overflow: 'visible' }}>
                <CourseComments courseId={c.id} lessonTitles={lessonTitles} onCount={setCommentCount} />
              </div>
            )}

            {/* REVIEWS */}
            {activeTab === 'reviews' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

                {c.ratingCount > 0 && (
                  <div style={{ ...cardStyle, background: 'linear-gradient(135deg,rgba(197,145,62,0.04) 0%,#fff 60%)', border: '1px solid rgba(197,145,62,0.12)' }}>
                    <div style={{ display: 'flex', gap: 32, alignItems: 'center', flexWrap: 'wrap' }}>
                      <div style={{ textAlign: 'center', minWidth: 90 }}>
                        <div style={{ fontFamily: "'Playfair Display',serif", fontSize: 60, fontWeight: 800, color: '#2C1810', lineHeight: 1 }}>
                          {c.ratingAverage.toFixed(1)}
                        </div>
                        <Rate disabled value={c.ratingAverage} allowHalf style={{ fontSize: 15, color: '#C5973E' }} />
                        <div style={{ fontSize: 12, color: '#9A8080', marginTop: 6 }}>{t('courses.details.rating', 'Rating')}</div>
                      </div>
                      <div style={{ flex: 1, minWidth: 200 }}>
                        {ratingDist.map((d) => (
                          <div key={d.star} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                            <span style={{ fontSize: 12, color: '#7A6060', width: 8, textAlign: 'right' }}>{d.star}</span>
                            <i className="fa-solid fa-star" style={{ fontSize: 11, color: '#C5973E' }} />
                            <StarBar pct={d.pct} />
                            <span style={{ fontSize: 11, color: '#9ca3af', width: 32, textAlign: 'right' }}>{d.pct}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {c.isEnrolled && (
                  <div style={cardStyle}>
                    <SectionTitle>{userReview ? t('courseDetails.updateReview', 'Update Your Review') : t('courseDetails.writeReview', 'Write a Review')}</SectionTitle>
                    <div style={{ marginBottom: 14 }}>
                      <Rate value={reviewRating} onChange={setReviewRating} style={{ fontSize: 26, color: '#C5973E' }} />
                    </div>
                    <textarea
                      rows={4} value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder={t('courseDetails.reviewPlaceholder', 'Share your experience with this course...')}
                      style={{
                        width: '100%', padding: '12px 16px', borderRadius: 10, fontSize: 14,
                        border: '1.5px solid rgba(197,145,44,0.18)', outline: 'none',
                        resize: 'vertical', background: '#FAFAF8', color: '#374151', lineHeight: 1.7,
                        fontFamily: 'inherit',
                      }}
                    />
                    <button onClick={handleSubmitReview} disabled={submittingRev || reviewRating === 0}
                      style={{
                        marginTop: 12, padding: '10px 28px', borderRadius: 10, border: 'none',
                        background: reviewRating === 0 ? 'rgba(107,29,42,0.08)' : 'linear-gradient(135deg,#651C32,#8B2335)',
                        color: reviewRating === 0 ? '#9ca3af' : '#fff',
                        fontWeight: 700, fontSize: 14, cursor: reviewRating === 0 ? 'not-allowed' : 'pointer',
                        boxShadow: reviewRating > 0 ? '0 4px 14px rgba(101,28,50,0.25)' : 'none',
                      }}>
                      {submittingRev ? <Spin size="small" /> : userReview ? t('courseDetails.updateReview', 'Update Review') : t('student.reviews.submitReview', 'Submit Review')}
                    </button>
                  </div>
                )}

                {reviews.length === 0 ? (
                  <div style={{ ...cardStyle, textAlign: 'center', padding: '48px 24px', color: '#9ca3af' }}>
                    <i className="fa-regular fa-star" style={{ fontSize: 44, display: 'block', marginBottom: 14, opacity: 0.4 }} />
                    <p style={{ margin: 0 }}>{t('courseDetails.noReviews', 'No reviews yet.')} {c.isEnrolled ? t('courseDetails.beFirstReview', 'Be the first to review!') : t('courseDetails.enrollToReview', 'Enroll to write a review.')}</p>
                  </div>
                ) : (
                  <div style={cardStyle}>
                    {reviews.map((rev, idx) => (
                      <div key={rev.id} style={{
                        display: 'flex', gap: 16, padding: '18px 0',
                        borderBottom: idx < reviews.length - 1 ? '1px solid rgba(197,145,44,0.08)' : 'none',
                      }}>
                        <MemberLink id={revUserId(rev)} name={revName(rev)}>
                          <MemberBadgeAvatar
                            avatarUrl={getFileUrl(rev.user?.avatarUrl ?? (rev as any).userAvatar) ?? undefined}
                            name={revName(rev)}
                            userId={revUserId(rev)}
                            role="STUDENT"
                            size="sm"
                          />
                        </MemberLink>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                            <strong style={{ fontSize: 14, color: '#2C1810' }}><MemberLink id={revUserId(rev)} name={revName(rev)}>{revName(rev)}</MemberLink></strong>
                            {rev.isOwner && (
                              <span style={{ fontSize: 10, fontWeight: 800, background: 'rgba(101,28,50,0.08)', color: '#651C32', padding: '1px 8px', borderRadius: 10 }}>{t('courseDetails.you', 'You')}</span>
                            )}
                            <Rate disabled value={rev.rating} style={{ fontSize: 12, color: '#C5973E' }} />
                            <span style={{ fontSize: 11, color: '#9ca3af' }}>{timeAgo(rev.createdAt, t as TFn)}</span>
                          </div>
                          <p style={{ margin: 0, fontSize: 14, color: '#4b5563', lineHeight: 1.75 }}>{rev.comment}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* RIGHT: Sticky sidebar */}
          <div style={{ minWidth: 0 }}>
            <div className="sl-cd-sticky" style={{ position: 'sticky', top: 100 }}>
              <div style={{
                background: '#fff', borderRadius: 20, overflow: 'hidden',
                boxShadow: '0 12px 60px rgba(78,20,32,0.12)',
                border: '1px solid rgba(197,145,44,0.12)',
              }}>

                {isLiveMasterclass ? (
                  /* LIVE masterclass: session details + WhatsApp / card booking */
                  <LiveMasterclassBooking
                    course={c}
                    isAuthenticated={isAuthenticated}
                    user={user as any}
                    isInstructor={isInstructor}
                    isAdmin={isAdmin}
                    onRefresh={refreshCourse}
                    onWishlist={handleWishlist}
                    wishlistBusy={wishlistBusy}
                  />
                ) : (<>
                {/* Price / status header */}
                <div style={{
                  padding: '24px 22px 20px',
                  borderBottom: '1px solid rgba(197,145,44,0.08)',
                  background: c.isEnrolled
                    ? 'linear-gradient(145deg,#064e3b 0%,#065f46 60%,#047857 100%)'
                    : isOwnInstructor
                    ? 'linear-gradient(145deg,#1e3a8a 0%,#1d4ed8 100%)'
                    : isAdmin
                    ? 'linear-gradient(145deg,#3b0a15 0%,#651C32 100%)'
                    : 'linear-gradient(145deg,rgba(197,145,62,0.06),rgba(197,145,62,0.01))',
                }}>
                  {c.isEnrolled ? (
                    <div>
                      {/* Enrolled badge */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                        <div style={{
                          width: 40, height: 40, borderRadius: '50%', flexShrink: 0,
                          background: 'rgba(255,255,255,0.15)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          boxShadow: '0 0 0 6px rgba(255,255,255,0.07)',
                        }}>
                          <i className="fa-solid fa-graduation-cap" style={{ color: '#fff', fontSize: 18 }} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 800, color: '#fff', fontSize: 15, lineHeight: 1.2 }}>{t('courses.details.enrolled', 'You are Enrolled')}</div>
                          <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)', marginTop: 2 }}>{t('courseDetails.accessAllContent', 'Access to all course content')}</div>
                        </div>
                      </div>

                      {/* Progress */}
                      {typeof c.enrollmentProgress === 'number' && (
                        <div style={{ background: 'rgba(0,0,0,0.2)', borderRadius: 12, padding: '10px 12px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)', fontWeight: 600 }}>{t('courses.details.progress', 'Progress')}</span>
                            <span style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>{c.enrollmentProgress}%</span>
                          </div>
                          <div style={{ height: 7, borderRadius: 6, background: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
                            <div style={{
                              width: `${c.enrollmentProgress}%`, height: '100%',
                              background: c.enrollmentProgress >= 100
                                ? 'linear-gradient(90deg,#34D399,#6EE7B7)'
                                : 'linear-gradient(90deg,#A7F3D0,#34D399)',
                              borderRadius: 6,
                              transition: 'width 0.6s ease',
                            }} />
                          </div>
                          {c.enrollmentProgress >= 100 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 6 }}>
                              <i className="fa-solid fa-check-circle" style={{ color: '#34D399', fontSize: 11 }} />
                              <span style={{ fontSize: 11, color: '#34D399', fontWeight: 700 }}>{t('courses.details.courseCompleted', 'Course Completed!')}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : isOwnInstructor ? (
                    <div>
                      <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(197,151,62,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
                        <i className="fa-solid fa-chalkboard-teacher" style={{ fontSize: 24, color: '#C5973E' }} />
                      </div>
                      <div style={{ fontSize: 17, fontWeight: 800, color: '#651C32' }}>{t('courseDetails.instructorView', 'Instructor view')}</div>
                      <p style={{ fontSize: 12, color: '#9A8080', margin: '6px 0 0' }}>{t('courseDetails.instructorViewSub', 'You can preview this course')}</p>
                    </div>
                  ) : isAdmin ? (
                    <div>
                      <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(101,28,50,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
                        <i className="fa-solid fa-shield-halved" style={{ fontSize: 24, color: '#651C32' }} />
                      </div>
                      <div style={{ fontSize: 17, fontWeight: 800, color: '#651C32' }}>{t('courseDetails.adminAccess', 'Admin access')}</div>
                      <p style={{ fontSize: 12, color: '#9A8080', margin: '6px 0 0' }}>{t('courseDetails.adminAccessSub', 'Full access — no payment required')}</p>
                    </div>
                  ) : isPlan ? (
                    hasActiveSub ? (
                      <div>
                        <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(197,145,62,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
                          <i className="fa-solid fa-crown" style={{ fontSize: 24, color: '#C5973E' }} />
                        </div>
                        <div style={{ fontSize: 16, fontWeight: 800, color: '#C5973E' }}>{t('courseDetails.includedInPlan', 'Included in your Premium plan')}</div>
                        <p style={{ fontSize: 12, color: '#9A8080', margin: '6px 0 0' }}>{t('courseDetails.includedInPlanSub', 'Your subscription gives you access')}</p>
                      </div>
                    ) : (
                      <div>
                        <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(107,29,42,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 10px' }}>
                          <i className="fa-solid fa-lock" style={{ fontSize: 24, color: '#9ca3af' }} />
                        </div>
                        <div style={{ fontSize: 16, fontWeight: 800, color: '#374151' }}>{t('courseDetails.premiumCourse', 'Premium course')}</div>
                        <p style={{ fontSize: 12, color: '#9A8080', margin: '6px 0 0' }}>{t('courseDetails.premiumCourseSub', 'One Premium subscription unlocks every course')}</p>
                      </div>
                    )
                  ) : isMasterclass ? (
                    !c.requiresPurchase ? (
                      <div>
                        <span style={{ fontFamily: "'Playfair Display',serif", fontSize: 40, fontWeight: 800, color: '#10B981' }}>{t('courseDetails.free', 'Free')}</span>
                        <div style={{ fontSize: 12, color: '#9A8080', marginTop: 4 }}>{t('courseDetails.noPaymentRequired', 'No payment required')}</div>
                      </div>
                    ) : (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 12, marginBottom: 6 }}>
                          <span style={{ fontFamily: "'Playfair Display',serif", fontSize: 38, fontWeight: 800, color: '#2C1810' }}>{c.price}</span>
                          <span style={{ fontSize: 16, fontWeight: 600, color: '#9A8080' }}>MAD</span>
                          {hasDiscount && (
                            <del style={{ fontSize: 16, color: '#c4b5b5' }}>{c.originalPrice} MAD</del>
                          )}
                        </div>
                        {hasDiscount && (
                          <span style={{ background: 'rgba(220,38,38,0.08)', color: '#DC2626', fontSize: 12, fontWeight: 800, padding: '4px 12px', borderRadius: 20, border: '1px solid rgba(220,38,38,0.15)' }}>
                            {t('courseDetails.percentOff', '{{n}}% off', { n: discountPct })}
                          </span>
                        )}
                      </div>
                    )
                  ) : (
                    !c.requiresPurchase
                      ? <span style={{ fontFamily: "'Playfair Display',serif", fontSize: 40, fontWeight: 800, color: '#10B981' }}>{t('courseDetails.free', 'Free')}</span>
                      : <span style={{ fontFamily: "'Playfair Display',serif", fontSize: 38, fontWeight: 800, color: '#2C1810' }}>{c.price} MAD</span>
                  )}
                </div>

                {/* CTA buttons */}
                <div style={{ padding: '16px 18px' }}>
                  {c.isEnrolled ? (
                    <>
                    {(c.enrollmentProgress ?? 0) >= 100 && !c.hasMyCertificate && certPendingMark && (
                      <Link to={`${route.courseWatch}/${c.slug}`} style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                        width: '100%', padding: '13px 16px', borderRadius: 12, fontWeight: 800, fontSize: 13,
                        background: 'rgba(197,151,62,0.10)', color: '#8a6516', textDecoration: 'none',
                        border: '1px solid rgba(197,151,62,0.35)', marginBottom: 10, boxSizing: 'border-box',
                      }}>
                        <i className="fa-regular fa-clock" style={{ fontSize: 14 }} />
                        <span>{t('courseWatch.certPendingPassBanner', 'Pass your assignment (70% or more) to get your certificate')}</span>
                      </Link>
                    )}
                    {c.hasMyCertificate && (
                      <Link to={route.studentCertificates} style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                        width: '100%', padding: '13px 16px', borderRadius: 12, fontWeight: 800, fontSize: 14,
                        background: 'linear-gradient(135deg,#C5973E,#A67825)', color: '#fff', textDecoration: 'none',
                        boxShadow: '0 6px 20px rgba(197,151,62,0.35)', marginBottom: 10, boxSizing: 'border-box',
                      }}>
                        <i className="fa-solid fa-award" style={{ fontSize: 14 }} />
                        <span>{t('courseWatch.getCertificate', 'Get Your Certificate')}</span>
                      </Link>
                    )}
                    <Link to={`${route.courseWatch}/${c.slug}`} style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                      width: '100%', padding: '13px 16px', borderRadius: 12, fontWeight: 800, fontSize: 14,
                      background: 'linear-gradient(135deg,#047857,#059669)', color: '#fff', textDecoration: 'none',
                      boxShadow: '0 6px 20px rgba(4,120,87,0.35)', marginBottom: 10,
                      boxSizing: 'border-box',
                    }}>
                      <i className="fa-solid fa-play" style={{ fontSize: 13 }} />
                      <span>{t('courseDetails.cta.continue', 'Continue learning')}</span>
                    </Link>
                    </>
                  ) : isOwnInstructor ? (
                    /* Instructors: preview only — no enrollment */
                    <Link to={`${route.courseWatch}/${c.slug}`} style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                      width: '100%', padding: '13px 16px', borderRadius: 12, fontWeight: 800, fontSize: 14, boxSizing: 'border-box' as const,
                      background: 'linear-gradient(135deg,#651C32,#8B2335)', color: '#fff', textDecoration: 'none',
                      boxShadow: '0 6px 20px rgba(101,28,50,0.28)', marginBottom: 10,
                    }}>
                      <i className="fa-solid fa-eye" />{t('courseDetails.previewCourse', 'Preview course')}
                    </Link>
                  ) : isAdmin ? (
                    <button onClick={handleEnroll} disabled={enrolling} style={{
                      width: '100%', padding: '14px 20px', borderRadius: 12, border: 'none',
                      fontWeight: 800, fontSize: 15, cursor: enrolling ? 'not-allowed' : 'pointer',
                      background: 'linear-gradient(135deg,#651C32,#8B2335)', color: '#fff',
                      boxShadow: '0 6px 20px rgba(101,28,50,0.28)', marginBottom: 10,
                      opacity: enrolling ? 0.7 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    }}>
                      {enrolling ? <Spin size="small" /> : <i className="fa-solid fa-shield-halved" />}
                      {enrolling ? t('courseDetails.opening', 'Opening…') : t('courseDetails.accessCourse', 'Open course')}
                    </button>
                  ) : isPlan ? (
                    hasActiveSub ? (
                      <button onClick={handleEnroll} disabled={enrolling} style={{
                        width: '100%', padding: '14px 20px', borderRadius: 12, border: 'none',
                        fontWeight: 800, fontSize: 15, cursor: enrolling ? 'not-allowed' : 'pointer',
                        background: 'linear-gradient(135deg,#C5912C,#A67825)', color: '#fff',
                        boxShadow: '0 6px 20px rgba(197,145,44,0.3)', marginBottom: 10,
                        opacity: enrolling ? 0.7 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                      }}>
                        {enrolling ? <Spin size="small" /> : <i className="fa-solid fa-graduation-cap" />}
                        {enrolling ? t('courseDetails.enrolling', 'Enrolling…') : t('courseDetails.cta.startLearning', 'Start learning')}
                      </button>
                    ) : (
                      <React.Fragment>
                        {!isAuthenticated ? (
                          <button type="button" onClick={() => goToLogin('enroll')} style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, border: 'none', cursor: 'pointer',
                            width: '100%', padding: '13px 16px', borderRadius: 12, fontWeight: 800, fontSize: 14, boxSizing: 'border-box' as const,
                            background: 'linear-gradient(135deg,#651C32,#8B2335)', color: '#fff', textDecoration: 'none',
                            boxShadow: '0 6px 20px rgba(101,28,50,0.28)', marginBottom: 10,
                          }}>
                            <i className="fa-solid fa-right-to-bracket" />{t('courseDetails.cta.signInToStart', 'Sign in to start')}
                          </button>
                        ) : (
                          <Link to={route.pricingPlan} style={{
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                            width: '100%', padding: '13px 16px', borderRadius: 12, fontWeight: 800, fontSize: 14, boxSizing: 'border-box' as const,
                            background: 'linear-gradient(135deg,#C5912C,#A67825)', color: '#fff', textDecoration: 'none',
                            boxShadow: '0 6px 20px rgba(197,145,44,0.3)', marginBottom: 10,
                          }}>
                            <i className="fa-solid fa-crown" />{t('courseDetails.cta.getPremium', 'Get Premium to access')}
                          </Link>
                        )}
                        <p style={{ fontSize: 13, color: '#6B5050', textAlign: 'center', margin: '0 0 10px', lineHeight: 1.5 }}>
                          <i className="fa-solid fa-crown" style={{ color: '#C5912C', marginInlineEnd: 6 }} />
                          {t('courseDetails.includedWithPremium', 'Included with Premium — one subscription unlocks every course')}
                        </p>
                      </React.Fragment>
                    )
                  ) : (
                    <React.Fragment>
                      {!isAuthenticated ? (
                        <button type="button" onClick={() => goToLogin('enroll')} style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, border: 'none', cursor: 'pointer',
                          width: '100%', padding: '13px 16px', borderRadius: 12, fontWeight: 800, fontSize: 14, boxSizing: 'border-box' as const,
                          background: 'linear-gradient(135deg,#651C32,#8B2335)', color: '#fff', textDecoration: 'none',
                          boxShadow: '0 6px 20px rgba(101,28,50,0.28)', marginBottom: 10,
                        }}>
                          <i className="fa-solid fa-right-to-bracket" />{t('courseDetails.cta.signInToStart', 'Sign in to start')}
                        </button>
                      ) : (
                        c.requiresPurchase ? (
                          <button onClick={handleBuyNow} style={{
                            width: '100%', padding: '14px 20px', borderRadius: 12, border: 'none',
                            fontWeight: 800, fontSize: 15, cursor: 'pointer',
                            background: 'linear-gradient(135deg,#651C32,#8B2335)', color: '#fff',
                            boxShadow: '0 6px 20px rgba(101,28,50,0.28)', marginBottom: 10,
                            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                          }}>
                            <i className="isax isax-card" />{t('courseDetails.cta.buyNow', 'Buy now')}
                          </button>
                        ) : (
                          <button onClick={handleEnroll} disabled={enrolling} style={{
                            width: '100%', padding: '14px 20px', borderRadius: 12, border: 'none',
                            fontWeight: 800, fontSize: 15, cursor: enrolling ? 'not-allowed' : 'pointer',
                            background: 'linear-gradient(135deg,#651C32,#8B2335)', color: '#fff',
                            boxShadow: '0 6px 20px rgba(101,28,50,0.28)', marginBottom: 10,
                            opacity: enrolling ? 0.7 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                          }}>
                            {enrolling ? <Spin size="small" /> : <i className="fa-solid fa-graduation-cap" />}
                            {enrolling ? t('common.loading', 'Loading...') : !c.requiresPurchase ? t('courseDetails.cta.startFree', 'Start for free') : t('courses.details.enroll', 'Enroll Now')}
                          </button>
                        )
                      )}
                    </React.Fragment>
                  )}

                  {/* Wishlist — not shown for instructors */}
                  {!isOwnInstructor && (
                    <button onClick={handleWishlist} disabled={wishlistBusy} style={{
                      width: '100%', padding: '11px 16px', borderRadius: 12,
                      border: `1.5px solid ${c.isWishlisted ? 'rgba(239,68,68,0.25)' : 'rgba(197,145,44,0.15)'}`,
                      fontWeight: 600, fontSize: 13, cursor: 'pointer',
                      background: c.isWishlisted ? 'rgba(239,68,68,0.04)' : 'transparent',
                      color: c.isWishlisted ? '#EF4444' : '#7A6060',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                      boxSizing: 'border-box',
                    }}>
                      <i className={`fa-${c.isWishlisted ? 'solid' : 'regular'} fa-heart`} />
                      <span>{c.isWishlisted ? t('courses.details.removeFromWishlist', 'Remove from Wishlist') : t('courses.details.addToWishlist', 'Add to Wishlist')}</span>
                    </button>
                  )}
                </div>
                </>)}

                {/* Course includes */}
                <div style={{ padding: '0 18px 20px' }}>
                  <div style={{ height: 1, background: 'rgba(197,145,44,0.08)', marginBottom: 20 }} />
                  <h6 style={{ fontWeight: 800, color: '#2C1810', marginBottom: 14, fontSize: 14, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    {t('courses.details.courseIncludes', 'This course includes')}
                  </h6>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {(isLiveMasterclass ? [
                      { icon: 'fa-video',              color: '#A6192E', text: t('courseDetails.liveIncludeSessionV2', 'In-person live session with the instructor') },
                      { icon: 'fa-users',              color: '#C5973E', text: seatsLeft !== null
                          ? t('courseDetails.placesLeftOf', '{{count}} of {{capacity}} places left', { count: seatsLeft, capacity: seatCap })
                          : t('courseDetails.limitedPlaces', 'Limited places') },
                      { icon: 'fa-signal',             color: '#8A6416', text: levelLabel(c.level, t as TFn) },
                      { icon: 'fa-globe',              color: '#651C32', text: c.language ?? t('courseDetails.defaultLanguage', 'English') },
                      ...(Number(c.price ?? 0) > 0
                        ? [{ icon: 'fa-credit-card', color: '#651C32', text: t('courseDetails.liveIncludeCard', 'Secure online card payment') }]
                        : []),
                      { icon: 'fa-brands fa-whatsapp', color: '#1DA851', text: t('courseDetails.liveIncludeWhatsappV2', 'Questions & reservations on WhatsApp') },
                    ] : [
                      { icon: 'fa-video',          color: '#A6192E', text: t('courseDetails.onDemandVideo', '{{duration}} on-demand video', { duration: fmtDuration(c.durationMinutes) }) },
                      { icon: 'fa-file-lines',     color: '#8B6D5E', text: `${t('courseDetails.lessonCount', '{{count}} lessons', { count: totalLessons })} · ${t('courseDetails.moduleCount', '{{count}} modules', { count: curriculum.length })}` },
                      ...(quizLessons > 0 ? [{ icon: 'fa-circle-question', color: '#C5973E', text: t('courseDetails.quizCount', '{{count}} quizzes', { count: quizLessons }) }] : []),
                      { icon: 'fa-signal',         color: '#8A6416', text: levelLabel(c.level, t as TFn) },
                      { icon: 'fa-globe',          color: '#651C32', text: c.language ?? t('courseDetails.defaultLanguage', 'English') },
                      { icon: 'fa-infinity',       color: '#C5973E', text: t('courses.details.fullLifetimeAccess', 'Full lifetime access') },
                      { icon: 'fa-mobile-screen',  color: '#651C32', text: t('courses.details.accessOnMobile', 'Access on mobile and desktop') },
                      { icon: 'fa-certificate',    color: '#C5973E', text: t('courses.details.certificate', 'Certificate of completion') },
                    ]).map((item) => (
                      <div key={item.text} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#4b5563' }}>
                        <div style={{ width: 30, height: 30, borderRadius: 8, flexShrink: 0, background: `${item.color}12`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <i className={item.icon.includes(' ') ? item.icon : `fa-solid ${item.icon}`} style={{ color: item.color, fontSize: 13 }} />
                        </div>
                        <span>{item.text}</span>
                      </div>
                    ))}
                  </div>

                  {c.tags?.trim() && (
                    <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid rgba(197,145,44,0.08)' }}>
                      <div style={{ fontSize: 11, fontWeight: 800, color: '#9A8080', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>{t('courseDetails.tags', 'Tags')}</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {c.tags!.split(',').filter((tag) => tag.trim()).map((tag, i) => (
                          <span key={i} style={{
                            background: 'rgba(101,28,50,0.05)', color: '#651C32',
                            fontSize: 11, fontWeight: 600, padding: '3px 10px', borderRadius: 20,
                            border: '1px solid rgba(101,28,50,0.1)',
                          }}>
                            {tag.trim()}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid rgba(197,145,44,0.08)', textAlign: 'center' }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#9A8080', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>{t('common.share', 'Share')}</div>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 8 }}>
                      {[
                        { icon: 'fa-facebook', color: '#1877F2', href: `https://facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.href)}` },
                        { icon: 'fa-twitter',  color: '#1DA1F2', href: `https://twitter.com/intent/tweet?url=${encodeURIComponent(window.location.href)}&text=${encodeURIComponent(c.title)}` },
                        { icon: 'fa-linkedin', color: '#0A66C2', href: `https://linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(window.location.href)}` },
                      ].map((s) => (
                        <a key={s.icon} href={s.href} target="_blank" rel="noopener noreferrer"
                          style={{
                            width: 38, height: 38, borderRadius: '50%',
                            background: `${s.color}12`, color: s.color,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            textDecoration: 'none', fontSize: 15,
                            border: `1px solid ${s.color}25`,
                          }}>
                          <i className={`fa-brands ${s.icon}`} />
                        </a>
                      ))}
                    </div>
                  </div>
                </div>

              </div>
            </div>
          </div>

        </div>
      </div>


      {/* ══ Phones: fixed bottom action bar — price/status + the main action ══ */}
      {isPhone && (() => {
        const barBtn: React.CSSProperties = {
          flex: '0 0 auto', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
          height: 48, padding: '0 20px', borderRadius: 14, border: 'none', cursor: 'pointer',
          fontWeight: 800, fontSize: 14.5, color: '#fff', textDecoration: 'none', whiteSpace: 'nowrap',
        };
        const GOLD_BTN = 'linear-gradient(135deg,#C5912C,#A67825)';
        const BURG_BTN = 'linear-gradient(135deg,#651C32,#8B2335)';
        const loginBtn = (
          <button type="button" onClick={() => goToLogin('enroll')} style={{ ...barBtn, background: BURG_BTN }}>
            <i className="fa-solid fa-right-to-bracket" />{t('courseDetails.cta.signInToStart', 'Sign in to start')}
          </button>
        );
        const enrollBtn = (text: React.ReactNode, bg: string, icon: string) => (
          <button onClick={handleEnroll} disabled={enrolling} style={{ ...barBtn, background: bg, opacity: enrolling ? 0.7 : 1 }}>
            {enrolling ? <Spin size="small" /> : <i className={`fa-solid ${icon}`} />}{text}
          </button>
        );

        let label: React.ReactNode;
        let sub: React.ReactNode = null;
        let action: React.ReactNode = null;
        /** Live masterclass: two booking buttons on their own row under the price. */
        let stacked = false;

        if (isLiveMasterclass && !isAdmin && !isInstructor) {
          const la = liveActions;
          if (c.isEnrolled) {
            label = t('liveBooking.booked', 'Your place is confirmed');
            action = (
              <button type="button"
                onClick={() => document.getElementById('sl-live-booking')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                style={{ ...barBtn, background: 'linear-gradient(135deg,#047857,#065f46)' }}>
                <i className="fa-solid fa-circle-check" />{t('liveBooking.details', 'Details')}
              </button>
            );
          } else {
            stacked = true;
            label = la.cardEnabled ? `${la.price} ${la.currency}` : t('liveBooking.badge', 'Live masterclass');
            if (seatsLeft !== null) {
              sub = seatsLeft > 0
                ? t('courseDetails.placesLeft', '{{count}} places left', { count: seatsLeft })
                : t('liveBooking.status.full', 'Fully booked');
            }
            const cardBlocked = la.isFull || la.past;
            action = (
              <>
                {la.cardEnabled && (
                  <button type="button" onClick={la.confirmPayment} disabled={la.paying || cardBlocked}
                    style={{ ...barBtn, flex: '1 1 0', minWidth: 0, padding: '0 10px', fontSize: 13.5, whiteSpace: 'normal', lineHeight: 1.2,
                      background: cardBlocked ? '#d1d5db' : BURG_BTN, opacity: la.paying ? 0.8 : 1,
                      cursor: (la.paying || cardBlocked) ? 'not-allowed' : 'pointer' }}>
                    {la.paying ? <Spin size="small" /> : <i className="fa-regular fa-credit-card" />}
                    {la.past ? t('liveBooking.status.past', 'Session over')
                      : la.isFull ? t('liveBooking.status.full', 'Fully booked')
                      : t('liveBooking.payToBook', 'Book & pay · {{price}} {{currency}}', { price: la.price, currency: la.currency })}
                  </button>
                )}
                {la.waHref && (
                  <a href={la.waHref} target="_blank" rel="noopener noreferrer"
                    title={t('liveBooking.waHint', 'Opens WhatsApp to talk to us')}
                    style={{ ...barBtn, flex: '1 1 0', minWidth: 0, padding: '0 10px', fontSize: 13.5, whiteSpace: 'normal', lineHeight: 1.2,
                      background: la.cardEnabled ? '#fff' : 'linear-gradient(135deg,#25D366,#1da851)',
                      color: la.cardEnabled ? '#146C35' : '#fff',
                      border: la.cardEnabled ? '1.5px solid rgba(29,168,81,0.45)' : 'none' }}>
                    <i className="fa-brands fa-whatsapp" style={{ fontSize: 18 }} />{t('liveBooking.bookWhatsapp', 'Book via WhatsApp')}
                  </a>
                )}
              </>
            );
          }
        } else if (c.isEnrolled) {
          label = t('courses.details.enrolled', 'You are Enrolled');
          if (typeof c.enrollmentProgress === 'number') sub = `${t('courses.details.progress', 'Progress')} · ${c.enrollmentProgress}%`;
          action = (
            <Link to={`${route.courseWatch}/${c.slug}`} style={{ ...barBtn, background: 'linear-gradient(135deg,#047857,#059669)' }}>
              <i className="fa-solid fa-play" />{t('courseDetails.cta.continue', 'Continue learning')}
            </Link>
          );
        } else if (isOwnInstructor) {
          label = t('courseDetails.instructorView', 'Instructor view');
          action = (
            <Link to={`${route.courseWatch}/${c.slug}`} style={{ ...barBtn, background: 'linear-gradient(135deg,#651C32,#8B2335)' }}>
              <i className="fa-solid fa-eye" />{t('courseDetails.preview', 'Preview')}
            </Link>
          );
        } else if (isAdmin) {
          label = t('courseDetails.adminAccess', 'Admin access');
          action = enrollBtn(t('courseDetails.accessCourse', 'Open course'), BURG_BTN, 'fa-shield-halved');
        } else if (isPlan) {
          label = hasActiveSub ? t('courseDetails.includedInPlan', 'Included in your Premium plan') : t('courseDetails.premiumCourse', 'Premium course');
          if (!hasActiveSub) sub = t('courseDetails.includedWithPremiumShort', 'One subscription unlocks every course');
          action = hasActiveSub
            ? enrollBtn(t('courseDetails.cta.startLearning', 'Start learning'), GOLD_BTN, 'fa-graduation-cap')
            : !isAuthenticated
              ? loginBtn
              : (
                <Link to={route.pricingPlan} style={{ ...barBtn, background: GOLD_BTN }}>
                  <i className="fa-solid fa-crown" />{t('courseDetails.cta.getPremium', 'Get Premium to access')}
                </Link>
              );
        } else {
          label = !c.requiresPurchase ? t('courseDetails.free', 'Free') : `${c.price} MAD`;
          if (hasDiscount) sub = <del>{c.originalPrice} MAD</del>;
          action = !isAuthenticated
            ? loginBtn
            : enrollBtn(!c.requiresPurchase ? t('courseDetails.cta.startFree', 'Start for free') : t('courses.details.enroll', 'Enroll Now'), BURG_BTN, 'fa-graduation-cap');
        }

        if (stacked) {
          return (
            <div style={{
              position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1030,
              padding: '8px 14px calc(10px + env(safe-area-inset-bottom))',
              background: 'rgba(255,255,255,0.95)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
              borderTop: '1px solid rgba(197,145,44,0.24)', boxShadow: '0 -10px 34px rgba(78,20,32,0.14)',
            }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
                <span style={{ fontFamily: "'Playfair Display',serif", fontWeight: 800, fontSize: 16, color: '#2C1810' }}>{label}</span>
                {sub && <span style={{ fontSize: 12, color: '#7A6060' }}>{sub}</span>}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>{action}</div>
            </div>
          );
        }

        return (
          <div style={{
            position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 1030,
            display: 'flex', alignItems: 'center', gap: 12,
            padding: '10px 14px calc(10px + env(safe-area-inset-bottom))',
            background: 'rgba(255,255,255,0.95)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
            borderTop: '1px solid rgba(197,145,44,0.24)', boxShadow: '0 -10px 34px rgba(78,20,32,0.14)',
          }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontFamily: "'Playfair Display',serif", fontWeight: 800, fontSize: 17, color: '#2C1810', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.2 }}>
                {label}
              </div>
              {sub && <div style={{ fontSize: 12, color: '#9A8080', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</div>}
            </div>
            {action}
          </div>
        );
      })()}
    </div>
  );
};

/* Sub-components */
const cardStyle: React.CSSProperties = {
  background: '#fff',
  borderRadius: 16,
  padding: 28,
  boxShadow: '0 2px 20px rgba(78,20,32,0.06)',
  border: '1px solid rgba(197,145,44,0.1)',
  overflow: 'hidden',
  wordBreak: 'break-word',
  overflowWrap: 'break-word',
};

const SectionTitle: React.FC<{ children: React.ReactNode; accent?: boolean; noMargin?: boolean }> = ({ children, accent, noMargin }) => (
  <h3 style={{
    fontFamily: "'Playfair Display',serif",
    fontSize: 18, fontWeight: 800,
    color: accent ? '#C5973E' : '#2C1810',
    marginBottom: noMargin ? 0 : 16,
    paddingBottom: noMargin ? 0 : 12,
    borderBottom: noMargin ? 'none' : '1px solid rgba(197,145,44,0.1)',
  }}>
    {children}
  </h3>
);

export default CourseDetails;
