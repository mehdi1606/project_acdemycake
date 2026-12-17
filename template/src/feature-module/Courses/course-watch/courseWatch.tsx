import React, { useCallback, useEffect, useRef, useState } from 'react';
import { hideOnError } from '../../../core/common/imageFallback';
import BackButton from '../../../components/BackButton';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import VideoPlayer from '../../../components/VideoPlayer';
import ChristmasLights from '../../../components/season/ChristmasLights';
import PdfCanvasViewer from '../../../components/PdfCanvasViewer';
import ContentShield from '../../../components/ContentShield';
import AssignmentLockedNotice from '../../../components/AssignmentLockedNotice';
import CourseComments from '../../../components/courseComments/CourseComments';
import { courseCommentService } from '../../../services/api/courseComment.service';
import courseService from '../../../services/api/course.service';
import quizService from '../../../services/api/quiz.service';
import {
  Assignment, Course, CourseLesson, CourseModule,
  LessonDetail, LessonResource, Quiz, QuizAttempt,
} from '../../../services/api/types';
import { assignmentService, localizeAssignment } from '../../../services/api/assignment.service';
import { all_routes } from '../../router/all_routes';
import { getFileUrl } from '../../../environment';
import { sanitizeHtml, safePdfPath } from '../../../core/common/sanitizeHtml';
import { useAppSelector } from '../../../core/redux/hooks';
import { useLocalizedCourse } from '../../../hooks/useLocalizedCourse';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmtDuration = (seconds?: number) => {
  if (!seconds) return '';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};
const flatLessons = (mods: CourseModule[]): CourseLesson[] =>
  mods.flatMap(m => m.lessons ?? []);

/** The lesson PDF marker, whatever the attribute order (the sanitizer may reorder them). */
const PDF_MARKER = () => /<div\b(?=[^>]*\bclass="sl-pdf-embed")[^>]*\bdata-pdf-url="([^"]+)"[^>]*>[\s\S]*?<\/div>/g;

/* Replace instructor "display PDF as content" markers with an inline viewer
   (#toolbar=0 hides the browser PDF toolbar → no download/print buttons) */
const renderLessonHtml = (html: string): string =>
  // Sanitize first (removes script / handlers); the PDF iframe below is our own markup
  // and only ever points at a validated API file path.
  sanitizeHtml(html).replace(
    PDF_MARKER(),
    (_m, rawUrl) => {
      const url = safePdfPath(rawUrl);
      if (!url) return '';
      const full = (getFileUrl(url) ?? url).replace(/&/g, '&amp;');
      return `<div style="border:1px solid rgba(197,151,62,0.35);border-radius:14px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,0.45);margin:4px 0;background:#3a3d40;">
        <iframe src="${full}#toolbar=0&amp;navpanes=0&amp;view=FitH" title="Lesson PDF" style="width:100%;height:calc(100vh - 180px);min-height:560px;border:none;display:block;background:#3a3d40;" oncontextmenu="return false"></iframe>
      </div>`;
    }
  );

const contentHasPdf = (html?: string | null): boolean => !!html && html.includes('sl-pdf-embed');

/** Splits lesson HTML into plain HTML chunks and PDF markers (phones draw PDFs with pdf.js). */
const splitLessonHtml = (html: string): { html?: string; pdfRaw?: string }[] => {
  const parts: { html?: string; pdfRaw?: string }[] = [];
  const marker = PDF_MARKER();
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = marker.exec(html)) !== null) {
    if (m.index > last) parts.push({ html: sanitizeHtml(html.slice(last, m.index)) });
    const pdf = safePdfPath(m[1]);
    if (pdf) parts.push({ pdfRaw: pdf });
    last = m.index + m[0].length;
  }
  if (last < html.length) parts.push({ html: sanitizeHtml(html.slice(last)) });
  return parts;
};

/** True on phones (< 768px). Desktop and tablets keep the original layout. */
const PHONE_QUERY = '(max-width: 767.98px)';
const useIsPhone = () => {
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia(PHONE_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(PHONE_QUERY);
    const onChange = () => setPhone(mq.matches);
    onChange();
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      else mq.removeListener(onChange);
    };
  }, []);
  return phone;
};

// ─── Design tokens ────────────────────────────────────────────────────────────
const DARK_BG    = '#0e0508';
const SIDEBAR_BG = 'linear-gradient(180deg,#130710 0%,#1e0c13 55%,#2b0f1a 100%)';
const GOLD       = '#C5973E';
const GOLD_L     = '#DEBB6B';
const BURG       = '#651C32';
const BURG_D     = '#8B2335';
const IVORY      = '#F7F4EE';
const WHITE      = '#ffffff';

// ─── Panel styles (used in overview tab) ─────────────────────────────────────
const panelStyle: React.CSSProperties = {
  background: WHITE,
  borderRadius: 14,
  padding: 22,
  boxShadow: '0 2px 20px rgba(78,20,32,0.06)',
  border: '1px solid rgba(197,151,62,0.1)',
};
const panelTitle: React.CSSProperties = {
  fontFamily: "'Playfair Display',Georgia,serif",
  fontSize: 16,
  fontWeight: 800,
  color: '#2C1810',
  marginBottom: 14,
  paddingBottom: 10,
  borderBottom: '2px solid rgba(197,151,62,0.12)',
};

/** Prev / Next buttons of the phone bottom bar. */
const phoneNavBtn: React.CSSProperties = {
  display:'inline-flex', alignItems:'center', justifyContent:'center', gap:7,
  height:44, padding:'0 14px', borderRadius:12, cursor:'pointer',
  border:'1px solid rgba(197,151,62,0.28)', background:'rgba(255,255,255,0.04)',
  color:'#F5E6C8', fontWeight:700, fontSize:13.5,
};

// ─── Component ────────────────────────────────────────────────────────────────
const CourseWatch: React.FC = () => {
  const { t, i18n } = useTranslation()
  const { courseSlug } = useParams<{ courseSlug: string }>();
  const navigate       = useNavigate();
  const routes         = all_routes;
  const { user }       = useAppSelector(s => s.auth);
  const isPhone        = useIsPhone();
  const isRtl          = (i18n.language || '').startsWith('ar');
  const [drawerOpen, setDrawerOpen] = useState(false);   // phones: lesson list drawer

  // Course state
  const [course,          setCourse]          = useState<Course | null>(null);
  const [modules,         setModules]         = useState<CourseModule[]>([]);
  const [selectedLesson,  setSelectedLesson]  = useState<CourseLesson | null>(null);
  const [lessonDetail,    setLessonDetail]    = useState<LessonDetail | null>(null);
  /** Lesson text in the visitor's language when the server translated it. */
  const lessonText = lessonDetail?.textContentTr || lessonDetail?.textContent;
  const [videoUrl,        setVideoUrl]        = useState<string | null>(null);
  const [videoStartAt,    setVideoStartAt]    = useState<number>(0);
  const [videoAutoPlay,   setVideoAutoPlay]   = useState<boolean>(false);
  const [videoAuthError,  setVideoAuthError]  = useState<string>('');
  const [loading,         setLoading]         = useState(true);
  const [lessonLoading,   setLessonLoading]   = useState(false);
  const [error,           setError]           = useState('');
  const [completedIds,    setCompletedIds]    = useState<Set<string>>(new Set());
  const [openModuleIds,   setOpenModuleIds]   = useState<Set<string>>(new Set());
  const [markingDone,     setMarkingDone]     = useState(false);
  const [activeTab,       setActiveTab]       = useState<'overview'|'resources'|'assignments'|'questions'>('overview');
  const [commentCount,    setCommentCount]    = useState(0);
  // the number on the Questions tab, before it is opened
  useEffect(() => {
    if (!course?.id) return;
    let off = false;
    courseCommentService.list(course.id, { size: 1 })
      .then((r) => { if (!off) setCommentCount(r.totalCount ?? 0); })
      .catch(() => {});
    return () => { off = true; };
  }, [course?.id]);
  const [assignments,     setAssignments]     = useState<Assignment[]>([]);
  const [courseComplete,  setCourseComplete]  = useState(false);
  /**
   * The certificate is earned only by passing every assignment (70%+) after finishing the
   * lessons — quizzes alone never give one, and a course without an assignment has none.
   *   ready   → the student has (or has just earned) the certificate
   *   pending → the course has assignments not passed yet
   *   none    → the course has no assignment, so no certificate
   */
  const allAssignmentsPassed = assignments.length > 0 && assignments.every(a => a.myPassed === true);
  const certState: 'ready' | 'pending' | 'none' =
    course?.hasMyCertificate || (allAssignmentsPassed && courseComplete) ? 'ready'
    : assignments.length > 0 ? 'pending'
    : 'none';
  const certPendingMark = certState === 'pending';
  const [showCertModal,   setShowCertModal]   = useState(false);
  const certShownRef       = useRef(false);   // popup shown once per session
  const certInitCheckedRef = useRef(false);   // recorded the on-load completion state?
  const certWasCompleteRef = useRef(false);   // was the course already complete on load?

  // Resource viewer
  const [activeRes,       setActiveRes]       = useState<LessonResource | null>(null);
  const [pdfBlobUrl,      setPdfBlobUrl]      = useState<string | null>(null);
  const [pdfBlobLoading,  setPdfBlobLoading]  = useState(false);
  const [pdfBlobError,    setPdfBlobError]    = useState(false);
  /** Bumped by the "Try again" button to re-fetch the PDF. */
  const [pdfRetry,        setPdfRetry]        = useState(0);

  // Quiz panel state
  const [lessonQuiz,      setLessonQuiz]      = useState<Quiz | null>(null);
  const [quizLoading,     setQuizLoading]     = useState(false);
  const [quizAttempts,    setQuizAttempts]    = useState<QuizAttempt[]>([]);

  // Inline quiz overlay
  type QuizPhase = 'loading'|'error'|'quiz'|'result'|'violation';
  type QuizAnswer = { questionId: string; selectedOptionIds: string[] };
  type QResult    = { score: number; totalPoints: number; percentage: number; passed: boolean; violated: boolean };
  type QQuestion  = { id: string; type: string; text: string; points: number; orderIndex: number;
                      options: { id: string; text: string; isCorrect: boolean|null; orderIndex: number }[] };
  type QData      = { id: string; title: string; description: string; passingScore: number;
                      duration: number; shuffleQuestions: boolean; totalPoints: number; questions: QQuestion[] };

  const [quizOpen,    setQuizOpen]    = useState(false);
  const [quizPhase,   setQuizPhase]   = useState<QuizPhase>('loading');
  const [quizErr,     setQuizErr]     = useState('');
  const [quizData,    setQuizData]    = useState<QData | null>(null);
  const [attemptId,   setAttemptId]   = useState<string | null>(null);
  const [endsAt,      setEndsAt]      = useState<Date | null>(null);
  const [qIdx,        setQIdx]        = useState(0);
  const [answers,     setAnswers]     = useState<QuizAnswer[]>([]);
  const [qResult,     setQResult]     = useState<QResult | null>(null);
  const [timeLeft,    setTimeLeft]    = useState(0);
  const [submitting,  setSubmitting]  = useState(false);
  /** Pre-quiz warning (shown before the attempt starts) and its "I understand" tick. */
  const [quizIntro,   setQuizIntro]   = useState<{ id: string; minutes: number } | null>(null);
  const [quizAck,     setQuizAck]     = useState(false);
  /** "Exit quiz?" confirmation while an attempt is running (exiting submits it). */
  const [exitAsk,     setExitAsk]     = useState(false);

  const attemptIdRef     = useRef<string | null>(null);
  const answersRef       = useRef<QuizAnswer[]>([]);
  const quizPhaseRef     = useRef<QuizPhase>('loading');
  /** Timestamp (ms) of the last progress update sent to the backend. */
  const lastProgressRef  = useRef<number>(0);
  /** Tracks current video position and token renewal retries for seamless recovery. */
  const videoPositionRef = useRef<number>(0);
  const tokenRenewCountRef = useRef<number>(0);
  const tokenRenewInFlightRef = useRef<boolean>(false);
  const tokenRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Localized course content — auto-translates via API if no DB translation ──
  const localCourse = useLocalizedCourse(course, i18n.language);

  // ── Load course ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!courseSlug) return;
    (async () => {
      setLoading(true); setError('');
      try {
        const c = await courseService.getCourseBySlug(courseSlug);
        setCourse(c);
        const mods = await courseService.getCourseCurriculum(c.id);
        setModules(mods);
        setOpenModuleIds(new Set(mods.map(m => m.id)));
        const done = new Set<string>();
        try {
          const ids = await courseService.getMyProgress(c.id);
          ids.forEach(id => done.add(id));
        } catch {
          mods.forEach(m => (m.lessons ?? []).forEach(l => { if (l.isCompleted) done.add(l.id); }));
        }
        setCompletedIds(done);
        const total = mods.reduce((s, m) => s + (m.lessons?.length ?? 0), 0);
        setCourseComplete(done.size > 0 && done.size === total);
        const all  = flatLessons(mods);
        const pick = all.find(l => !done.has(l.id)) ?? all[0] ?? null;
        if (pick) doSelectLesson(pick);
      } catch (e: any) {
        setError(e?.response?.data?.message ?? 'Failed to load course.');
      } finally { setLoading(false); }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseSlug]);

  // Show the "get your certificate" popup the moment the course is finished —
  // only on a fresh completion in this session, not when reopening a done course.
  useEffect(() => {
    if (loading) return;
    if (!certInitCheckedRef.current) {
      certInitCheckedRef.current = true;
      certWasCompleteRef.current = courseComplete;   // never popup for an already-finished course
      return;
    }
    if (courseComplete && !certWasCompleteRef.current && !certShownRef.current) {
      certShownRef.current = true;
      setShowCertModal(true);
    }
  }, [courseComplete, loading]);

  // ── Load this course's published assignments (students only) ──────────────
  useEffect(() => {
    if (!course?.id || user?.role !== 'STUDENT') { setAssignments([]); return; }
    let cancelled = false;
    assignmentService.getAssignmentsForCourse(course.id)
      .then(list => { if (!cancelled) setAssignments(list ?? []); })
      .catch(() => { if (!cancelled) setAssignments([]); });
    return () => { cancelled = true; };
  }, [course?.id, user?.role]);

  // ── Clear token refresh timer on unmount ──────────────────────────────────
  useEffect(() => {
    return () => {
      if (tokenRefreshTimerRef.current) {
        clearTimeout(tokenRefreshTimerRef.current);
      }
    };
  }, []);

  // ── Schedule proactive video token renewal before expiry ──────────────────
  const scheduleVideoTokenRenewal = useCallback((lessonId: string, expiresAtIso?: string) => {
    if (tokenRefreshTimerRef.current) {
      clearTimeout(tokenRefreshTimerRef.current);
      tokenRefreshTimerRef.current = null;
    }
    // Default renewal after 25 minutes if expiresAt is missing or unparsable
    let delayMs = 25 * 60 * 1000;
    if (expiresAtIso) {
      const expMs = new Date(expiresAtIso).getTime();
      if (Number.isFinite(expMs)) {
        const remainingMs = expMs - Date.now();
        if (remainingMs > 120_000) {
          // Renew 2 minutes before expiry
          delayMs = remainingMs - 120_000;
        }
      }
    }
    tokenRefreshTimerRef.current = setTimeout(async () => {
      if (tokenRenewInFlightRef.current) return;
      tokenRenewInFlightRef.current = true;
      try {
        const res = await courseService.getLessonVideoUrl(lessonId);
        if (res?.playbackUrl) {
          setVideoStartAt(videoPositionRef.current);
          setVideoUrl(res.playbackUrl);
          tokenRenewCountRef.current = 0;
          scheduleVideoTokenRenewal(lessonId, res.expiresAt);
        }
      } catch {
        // Reactive onError handler will recover if playback is interrupted
      } finally {
        tokenRenewInFlightRef.current = false;
      }
    }, delayMs);
  }, []);

  // ── Select a lesson ───────────────────────────────────────────────────────
  const doSelectLesson = useCallback(async (lesson: CourseLesson) => {
    if (tokenRefreshTimerRef.current) {
      clearTimeout(tokenRefreshTimerRef.current);
      tokenRefreshTimerRef.current = null;
    }
    videoPositionRef.current = 0;
    tokenRenewCountRef.current = 0;
    tokenRenewInFlightRef.current = false;
    setSelectedLesson(lesson);
    setLessonDetail(null);
    setVideoUrl(null);
    setVideoStartAt(0);
    setVideoAutoPlay(false);
    setVideoAuthError('');
    setLessonLoading(true);
    setActiveTab('overview');
    setLessonQuiz(null);
    setQuizAttempts([]);
    setActiveRes(null);

    if (lesson.contentType === 'QUIZ') {
      setQuizLoading(true);
      quizService.getStudentQuizByLessonId(lesson.id)
        .then(async q => {
          setLessonQuiz(q);
          if (q?.id) quizService.getMyQuizAttempts(q.id).then(a => setQuizAttempts(a)).catch(() => {});
        })
        .catch(() => setLessonQuiz(null))
        .finally(() => setQuizLoading(false));
    }

    try {
      const detail = await courseService.getLessonDetail(lesson.id);
      setLessonDetail(detail);
      if (detail.contentType === 'VIDEO') {
        try {
          const { playbackUrl, expiresAt } = await courseService.getLessonVideoUrl(lesson.id);
          setVideoUrl(playbackUrl || null);
          if (playbackUrl) {
            scheduleVideoTokenRenewal(lesson.id, expiresAt);
          }
        } catch {
          setVideoUrl(null);
        }
      }
    } catch { setLessonDetail(null); }
    finally { setLessonLoading(false); }
  }, [scheduleVideoTokenRenewal]);

  // ── Refresh progress ──────────────────────────────────────────────────────
  const refreshProgress = useCallback(async () => {
    if (!course?.id) return;
    try {
      const [mods, ids] = await Promise.all([
        courseService.getCourseCurriculum(course.id),
        courseService.getMyProgress(course.id).catch(() => [] as string[]),
      ]);
      setModules(mods);
      const done = new Set<string>(ids);
      if (!done.size) mods.forEach(m => (m.lessons ?? []).forEach(l => { if (l.isCompleted) done.add(l.id); }));
      setCompletedIds(done);
      const total = mods.reduce((s, m) => s + (m.lessons?.length ?? 0), 0);
      setCourseComplete(done.size > 0 && done.size === total);
      if (selectedLesson?.contentType === 'QUIZ' && lessonQuiz?.id)
        quizService.getMyQuizAttempts(lessonQuiz.id).then(a => setQuizAttempts(a)).catch(() => {});
    } catch { /* ignore */ }
  }, [course?.id, selectedLesson, lessonQuiz?.id]);

  // ── PDF blob fetch (bypasses X-Frame-Options entirely) ────────────────────
  useEffect(() => {
    // Revoke previous blob URL to free memory
    if (pdfBlobUrl) { URL.revokeObjectURL(pdfBlobUrl); setPdfBlobUrl(null); }
    setPdfBlobError(false);

    if (!activeRes) return;
    const ext = activeRes.name.split('.').pop()?.toLowerCase() ?? '';
    if (ext !== 'pdf') return;

    const url = getFileUrl(activeRes.url) ?? activeRes.url;
    let cancelled = false;
    setPdfBlobLoading(true);

    fetch(url)
      .then(r => {
        if (!r.ok) throw new Error('fetch failed');
        return r.blob();
      })
      .then(blob => {
        if (cancelled) return;
        setPdfBlobUrl(URL.createObjectURL(blob));
      })
      .catch(() => { if (!cancelled) setPdfBlobError(true); })
      .finally(() => { if (!cancelled) setPdfBlobLoading(false); });

    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRes, pdfRetry]);

  // Revoke blob URL on component unmount
  useEffect(() => () => { if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl); }, [pdfBlobUrl]);

  // ── Refs sync ─────────────────────────────────────────────────────────────
  useEffect(() => { attemptIdRef.current  = attemptId;  }, [attemptId]);
  useEffect(() => { answersRef.current    = answers;    }, [answers]);
  useEffect(() => { quizPhaseRef.current  = quizPhase;  }, [quizPhase]);

  useEffect(() => {
    const fn = () => { if (!document.hidden && !quizOpen) refreshProgress(); };
    document.addEventListener('visibilitychange', fn);
    return () => document.removeEventListener('visibilitychange', fn);
  }, [refreshProgress, quizOpen]);

  // ── Quiz timer ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!quizOpen || quizPhase !== 'quiz' || !endsAt) return;
    const iv = setInterval(() => {
      const rem = Math.max(0, Math.round((endsAt.getTime() - Date.now()) / 1000));
      setTimeLeft(rem);
      if (rem <= 0) {
        clearInterval(iv);
        const aid = attemptIdRef.current; const acc = answersRef.current;
        if (aid) quizService.submitAttempt(aid, acc, false).then((r: any) => { setQResult(r); setQuizPhase('result'); }).catch(() => setQuizPhase('result'));
        else setQuizPhase('result');
      }
    }, 1000);
    return () => clearInterval(iv);
  }, [quizOpen, quizPhase, endsAt]);

  // ── Anti-cheat ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!quizOpen || quizPhase !== 'quiz') return;
    const block = (e: Event) => e.preventDefault();
    const onVis = async () => {
      if (!document.hidden || quizPhaseRef.current !== 'quiz') return;
      const aid = attemptIdRef.current; const acc = answersRef.current;
      try { if (aid) { const r = await quizService.submitAttempt(aid, acc, true) as any; setQResult(r); } }
      catch { /* ignore */ } finally { setQuizPhase('violation'); }
    };
    ['copy','cut','paste','contextmenu','selectstart'].forEach(e => document.addEventListener(e, block));
    document.addEventListener('visibilitychange', onVis);
    return () => {
      ['copy','cut','paste','contextmenu','selectstart'].forEach(e => document.removeEventListener(e, block));
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [quizOpen, quizPhase]);

  // ── Open quiz ─────────────────────────────────────────────────────────────
  const openQuiz = useCallback(async (quizId: string) => {
    setQuizOpen(true); setQuizPhase('loading'); setQuizErr('');
    setQuizData(null); setAttemptId(null); setEndsAt(null);
    setQIdx(0); setAnswers([]); setQResult(null); setTimeLeft(0);
    try {
      const qd = await quizService.getQuizForStudent(quizId) as any;
      const qs = qd.shuffleQuestions ? [...(qd.questions ?? [])].sort(() => Math.random() - 0.5) : (qd.questions ?? []);
      setQuizData({ ...qd, questions: qs });
      const att = await quizService.startQuizAttempt(quizId);
      setAttemptId(att.attemptId);
      // Timezone-proof countdown: the server sends startedAt/endsAt as naive timestamps
      // (no zone), so new Date(endsAt) is read in the browser's TZ and can land in the
      // past when server (UTC) ≠ browser (e.g. UTC+1) → instant auto-submit. Their
      // DIFFERENCE is the true duration regardless of TZ, so anchor it to the browser clock.
      const span = new Date(att.endsAt).getTime() - new Date(att.startedAt).getTime();
      const spanMs = Number.isFinite(span) && span > 0 ? span : ((qd.duration ?? 30) * 60000);
      const ea = new Date(Date.now() + spanMs);
      setEndsAt(ea);
      setTimeLeft(Math.round(spanMs / 1000));
      setQuizPhase('quiz'); setExitAsk(false);
    } catch (e: any) { setQuizErr(e?.response?.data?.message ?? t('quiz.loadFailed', 'Could not load the quiz. Please try again.')); setQuizPhase('error'); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openReview = useCallback((a: QuizAttempt) => {
    setQuizOpen(true); setQuizData(null);
    setQResult({ score: a.score ?? 0, totalPoints: a.totalPoints ?? 0, percentage: a.percentage ?? 0, passed: a.passed ?? false, violated: a.violated ?? false });
    setQuizPhase('result');
  }, []);

  const closeQuiz = useCallback(async () => {
    if (quizPhaseRef.current === 'quiz') {
      const aid = attemptIdRef.current; const acc = answersRef.current;
      if (aid) { try { await quizService.submitAttempt(aid, acc, false); } catch { /* ignore */ } }
    }
    setQuizOpen(false); setQuizPhase('loading'); setExitAsk(false); refreshProgress();
    if (lessonQuiz?.id) quizService.getMyQuizAttempts(lessonQuiz.id).then(a => setQuizAttempts(a)).catch(() => {});
  }, [refreshProgress, lessonQuiz?.id]);

  // ── Answer helpers ────────────────────────────────────────────────────────
  const curAnswers = (): string[] => {
    const q = quizData?.questions[qIdx]; if (!q) return [];
    return answers.find(a => a.questionId === q.id)?.selectedOptionIds ?? [];
  };
  const toggleOpt = (optId: string) => {
    const q = quizData?.questions[qIdx]; if (!q) return;
    const multi = q.type?.toUpperCase().includes('MULTIPLE');
    const cur   = curAnswers();
    const upd   = multi ? (cur.includes(optId) ? cur.filter(x => x !== optId) : [...cur, optId]) : [optId];
    setAnswers(prev => {
      const rest = prev.filter(a => a.questionId !== q.id);
      return upd.length ? [...rest, { questionId: q.id, selectedOptionIds: upd }] : rest;
    });
  };
  const finalSubmit = async () => {
    if (!attemptId) return;
    setSubmitting(true);
    try { const r = await quizService.submitAttempt(attemptId, answers, false) as any; setQResult(r); }
    catch { /* ignore */ } finally { setSubmitting(false); setQuizPhase('result'); }
  };
  const fmtTime = (s: number) => `${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`;

  // ── Video progress tracking ───────────────────────────────────────────────
  // Throttled to one backend call per 30 s via the lastProgressRef timestamp.
  const handleVideoTimeUpdate = useCallback((currentTime: number, duration: number) => {
    if (currentTime > 0) {
      videoPositionRef.current = currentTime;
    }
    if (!lessonDetail?.id) return;
    const now = Date.now();
    if (now - lastProgressRef.current >= 30_000) {
      lastProgressRef.current = now;
      courseService.updateLessonProgress(lessonDetail.id, currentTime, duration).catch(() => {});
    }
  }, [lessonDetail?.id]);

  // ── Transparent streaming token renewal on playback error ────────────────
  const handleVideoError = useCallback(async (failedAtTime: number, wasPlaying: boolean) => {
    if (!selectedLesson?.id || tokenRenewInFlightRef.current) return;
    const resumePos = failedAtTime > 0 ? failedAtTime : videoPositionRef.current;

    if (tokenRenewCountRef.current >= 2) {
      setVideoAuthError(
        t('courseWatch.videoStreamExpired', 'Video stream session expired or is temporarily unavailable. Please try again.')
      );
      return;
    }

    tokenRenewInFlightRef.current = true;
    tokenRenewCountRef.current += 1;
    try {
      const res = await courseService.getLessonVideoUrl(selectedLesson.id);
      if (res?.playbackUrl) {
        setVideoAuthError('');
        setVideoStartAt(resumePos);
        setVideoAutoPlay(wasPlaying);
        setVideoUrl(res.playbackUrl);
        scheduleVideoTokenRenewal(selectedLesson.id, res.expiresAt);
      } else {
        setVideoAuthError(
          t('courseWatch.videoStreamExpired', 'Video stream session expired or is temporarily unavailable. Please try again.')
        );
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message || t('courseWatch.videoStreamExpired', 'Video stream session expired or is temporarily unavailable. Please try again.');
      setVideoAuthError(msg);
    } finally {
      tokenRenewInFlightRef.current = false;
    }
  }, [selectedLesson?.id, scheduleVideoTokenRenewal, t]);

  const onVideoEnded = useCallback(async () => {
    if (!lessonDetail) return;
    try {
      await courseService.completeLessonProgress(lessonDetail.id);
      setCompletedIds(prev => new Set(Array.from(prev).concat(lessonDetail.id)));
    } catch { /* ignore */ }
  }, [lessonDetail]);

  // ── Mark complete ─────────────────────────────────────────────────────────
  const markComplete = async () => {
    if (!selectedLesson || markingDone) return;
    setMarkingDone(true);
    try {
      await courseService.completeLessonProgress(selectedLesson.id);
      const newDone = new Set(Array.from(completedIds).concat(selectedLesson.id));
      setCompletedIds(newDone);
      const total = flatLessons(modules).length;
      if (newDone.size === total) setCourseComplete(true);
      const all = flatLessons(modules);
      const idx = all.findIndex(l => l.id === selectedLesson.id);
      if (idx !== -1 && idx + 1 < all.length) doSelectLesson(all[idx + 1]);
    } catch { /* ignore */ } finally { setMarkingDone(false); }
  };

  // ── Navigation ────────────────────────────────────────────────────────────
  const goTo = (dir: 1|-1) => {
    if (!selectedLesson) return;
    const all = flatLessons(modules);
    const idx = all.findIndex(l => l.id === selectedLesson.id);
    const nxt = all[idx + dir];
    if (nxt) doSelectLesson(nxt);
  };
  const toggleModule = (id: string) =>
    setOpenModuleIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });

  // ── Resource viewer ───────────────────────────────────────────────────────
  const getViewer = (res: LessonResource) => {
    const url  = getFileUrl(res.url) ?? res.url;
    const ext  = res.name.split('.').pop()?.toLowerCase() ?? '';
    if (['png','jpg','jpeg','gif','webp','svg'].includes(ext)) return { type: 'image',    url };
    if (ext === 'pdf')                                          return { type: 'pdf',      url };
    if (['mp4','webm','ogg','mov'].includes(ext))               return { type: 'video',    url };
    // Office docs: Google Docs viewer (read-only, no download in embed mode)
    if (['doc','docx','ppt','pptx','xls','xlsx'].includes(ext)) return { type: 'gdocs',    url: `https://docs.google.com/gview?url=${encodeURIComponent(url)}&embedded=true` };
    return { type: 'none', url };
  };

  const getLessonIcon = (l: CourseLesson, locked: boolean, active: boolean, done: boolean) => {
    if (locked)               return { icon: 'fa-lock',          color: 'rgba(255,255,255,0.2)' };
    if (done)                 return { icon: 'fa-circle-check',  color: '#4ADE80' };
    if (active)               return { icon: 'fa-circle-play',   color: GOLD };
    if (l.contentType==='QUIZ') return { icon: 'fa-circle-question', color: '#F59E0B' };
    if (l.contentType==='TEXT') return { icon: 'fa-file-lines',      color: 'rgba(255,255,255,0.4)' };
    return { icon: 'fa-circle-play', color: 'rgba(255,255,255,0.3)' };
  };
  const isLocked = (lesson: CourseLesson) => {
    const all = flatLessons(modules);
    const idx = all.findIndex(l => l.id === lesson.id);
    return idx > 0 && !completedIds.has(all[idx - 1].id);
  };

  // ── Derived ───────────────────────────────────────────────────────────────
  const allLessons    = flatLessons(modules);
  const totalLessons  = allLessons.length;
  const doneLessons   = completedIds.size;
  const pct           = totalLessons > 0 ? Math.round((doneLessons / totalLessons) * 100) : 0;
  const isDone        = selectedLesson ? completedIds.has(selectedLesson.id) : false;
  const lessonIdx     = allLessons.findIndex(l => l.id === selectedLesson?.id);
  const hasPrev       = lessonIdx > 0;
  const hasNext       = lessonIdx !== -1 && lessonIdx + 1 < allLessons.length;
  const quizPassed    = quizAttempts.some(a => a.passed);
  const quizBest      = quizPassed ? Math.round(Math.max(...quizAttempts.filter(a => a.passed).map(a => a.percentage ?? 0))) : 0;
  const attLeft       = lessonQuiz ? (lessonQuiz.allowRetake ? Math.max(0,(lessonQuiz.maxAttempts??3)-quizAttempts.length) : quizAttempts.length===0?1:0) : 0;
  const canStart      = !quizPassed && attLeft > 0;

  // ── Loading screen ────────────────────────────────────────────────────────
  const lessonTitles = Object.fromEntries(modules.flatMap((m) => (m.lessons ?? []).map((l) => [l.id, l.titleTr || l.title] as [string, string])));

  if (loading) return (
    <div style={{ display:'flex', minHeight:'100vh', background:SIDEBAR_BG, alignItems:'center', justifyContent:'center', flexDirection:'column', gap:16 }}>
      <div style={{ width:52, height:52, borderRadius:'50%', border:`4px solid rgba(197,151,62,0.15)`, borderTopColor:GOLD, animation:'spin 0.9s linear infinite' }} />
      <p style={{ color:'rgba(255,255,255,0.4)', fontSize:14, margin:0, fontWeight:600 }}>Loading course…</p>
    </div>
  );

  if (error) return (
    <div style={{ display:'flex', minHeight:'100vh', background:IVORY, alignItems:'center', justifyContent:'center' }}>
      <div style={{ textAlign:'center', maxWidth:400, padding:32 }}>
        <div style={{ width:80, height:80, borderRadius:'50%', background:'rgba(139,35,53,0.08)', border:'2px solid rgba(139,35,53,0.2)', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 20px' }}>
          <i className="fa-solid fa-circle-exclamation" style={{ fontSize:36, color:BURG_D }} />
        </div>
        <h4 style={{ fontFamily:"'Playfair Display',serif", color:'#2C1810', marginBottom:10 }}>{t('courseWatch.unableToLoad', 'Unable to Load Course')}</h4>
        <p style={{ color:'#9A8080', fontSize:14, marginBottom:24 }}>{error}</p>
        <Link to={routes.studentCourses} style={{ display:'inline-flex', alignItems:'center', gap:8, padding:'12px 28px', borderRadius:10, background:`linear-gradient(135deg,${BURG},${BURG_D})`, color:WHITE, textDecoration:'none', fontWeight:700, fontSize:14 }}>
          <i className="fa-solid fa-arrow-left" />{t('courseWatch.backToMyCourses', 'Back to My Courses')}
        </Link>
      </div>
    </div>
  );

  // ── Main layout ───────────────────────────────────────────────────────────
  return (
    <ContentShield lessonId={lessonDetail?.id}>
    <div className="sl-cw-root" style={{ display:'flex', height: isPhone ? undefined : '100vh', overflow:'hidden', background:IVORY, fontFamily:"'Inter','Segoe UI',sans-serif" }}>

      {/* ══════════ SIDEBAR ══════════ */}
      {/* Phones: the lesson list is a slide-in drawer over a dimmed backdrop */}
      {isPhone && drawerOpen && (
        <div
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
          style={{ position:'fixed', inset:0, zIndex:1190, background:'rgba(8,3,12,0.62)', backdropFilter:'blur(3px)', WebkitBackdropFilter:'blur(3px)', animation:'slCwFade .25s ease' }}
        />
      )}
      <aside style={isPhone ? {
        position: 'fixed', top: 0, bottom: 0, insetInlineStart: 0, zIndex: 1200,
        width: 'min(88vw, 360px)',
        background: SIDEBAR_BG,
        display: 'flex', flexDirection: 'column', overflowY: 'auto',
        paddingBottom: 'env(safe-area-inset-bottom)',
        boxShadow: drawerOpen ? '0 0 60px rgba(0,0,0,0.6)' : 'none',
        transform: drawerOpen ? 'translateX(0)' : `translateX(${isRtl ? '105%' : '-105%'})`,
        visibility: drawerOpen ? 'visible' : 'hidden',
        transition: drawerOpen
          ? 'transform .32s cubic-bezier(.22,.8,.26,1)'
          : 'transform .32s cubic-bezier(.22,.8,.26,1), visibility 0s linear .32s',
      } : {
        width: 360, flexShrink: 0,
        background: SIDEBAR_BG,
        display: 'flex', flexDirection: 'column',
        height: '100vh', overflowY: 'auto',
        boxShadow: '4px 0 40px rgba(0,0,0,0.35)',
        position: 'relative', zIndex: 10,
      }}>
        {/* Gold accent line */}
        <div style={{ height:3, background:`linear-gradient(90deg,${BURG},${GOLD},${BURG})`, flexShrink:0 }} />

        {/* ── Top area ── */}
        <div style={{ padding:'18px 18px 0', flexShrink:0 }}>
          {/* Brand + back */}
          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:18 }}>
            <Link to={routes.homeone} style={{ display:'flex', alignItems:'center', gap:8, textDecoration:'none' }}>
              <div style={{ width:28, height:28, borderRadius:6, background:`linear-gradient(135deg,${BURG},${GOLD})`, display:'flex', alignItems:'center', justifyContent:'center' }}>
                <i className="fa-solid fa-crown" style={{ fontSize:12, color:WHITE }} />
              </div>
              <span style={{ fontFamily:"'Playfair Display',serif", fontSize:14, fontWeight:800, color:WHITE, letterSpacing:'0.02em' }}>SARALÖWE</span>
            </Link>
            <button
              onClick={() => (isPhone ? setDrawerOpen(false) : navigate(-1))}
              title={isPhone ? t('common.close', 'Close') : t('courseWatch.goBack', 'Go back')}
              style={{ background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.1)', borderRadius:8, width: isPhone ? 40 : 32, height: isPhone ? 40 : 32, display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', color:'rgba(255,255,255,0.5)', transition:'all 0.2s' }}
            >
              <i className={`fa-solid ${isPhone ? 'fa-xmark' : 'fa-arrow-left'}`} style={{ fontSize: isPhone ? 16 : 12 }} />
            </button>
          </div>

          {/* Course title */}
          <h6 style={{
            fontFamily:"'Playfair Display',serif", color:WHITE, fontWeight:800,
            fontSize:14, lineHeight:1.5, marginBottom:14,
            display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden',
          }}>{localCourse?.title ?? course?.title}</h6>

          {/* Progress */}
          <div style={{ marginBottom:16 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:6 }}>
              <span style={{ fontSize:12, fontWeight:800, color:GOLD, textTransform:'uppercase', letterSpacing:'0.08em' }}>{t('courseWatch.yourProgress', 'Your Progress')}</span>
              <span style={{ fontSize:12, fontWeight:700, color:'rgba(255,255,255,0.65)' }}>{doneLessons}/{totalLessons} {t('common.lessons', 'lessons')}</span>
            </div>
            <div style={{ height:6, borderRadius:3, background:'rgba(255,255,255,0.07)', overflow:'hidden', position:'relative' }}>
              <div style={{
                position:'absolute', left:0, top:0, height:'100%', borderRadius:3,
                width:`${pct}%`, transition:'width 0.6s ease',
                background: pct === 100
                  ? `linear-gradient(90deg,${GOLD},#F3D58E)`
                  : `linear-gradient(90deg,${BURG},${GOLD})`,
              }} />
            </div>
            <div style={{ display:'flex', justifyContent:'space-between', marginTop:4 }}>
              <span style={{ fontSize:12, color:'rgba(255,255,255,0.6)', fontWeight:600 }}>{pct}% {t('courseWatch.complete', 'complete')}</span>
              {pct===100 && <span style={{ fontSize:12, color:'#4ADE80', fontWeight:700 }}>🎉 {t('courseWatch.done', 'Done!')}</span>}
            </div>
          </div>

          {/* Course complete banner */}
          {courseComplete && (
            <div style={{ marginBottom:12, padding:'10px 14px', borderRadius:10, background:'rgba(74,222,128,0.07)', border:'1px solid rgba(74,222,128,0.18)', display:'flex', alignItems:'center', gap:10 }}>
              <i className="fa-solid fa-trophy" style={{ color:GOLD, fontSize:18 }} />
              <div>
                <p style={{ margin:0, fontWeight:800, fontSize:12, color:'#4ADE80' }}>{t('courseWatch.courseComplete', 'Course Complete!')}</p>
                <p style={{ margin:0, fontSize:12, color: certState === 'ready' ? 'rgba(74,222,128,0.8)' : certState === 'pending' ? '#DEBB6B' : 'rgba(255,255,255,0.6)' }}>
                  {certState === 'ready'
                    ? t('courseWatch.certificateGenerated', 'Certificate generated')
                    : certState === 'pending'
                      ? t('courseWatch.certPendingPassBanner', 'Pass your assignment (70% or more) to get your certificate')
                      : t('courseWatch.noCertificateBanner', 'This course does not include a certificate')}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Divider */}
        <div style={{ height:1, background:'rgba(255,255,255,0.04)', margin:'8px 18px 10px', flexShrink:0 }} />

        {/* ── Module accordion ── */}
        <div style={{ flex:1, overflowY:'auto', padding:'0 10px 24px' }}>
          {modules.map((mod, mi) => {
            const isOpen  = openModuleIds.has(mod.id);
            const mDone   = (mod.lessons ?? []).filter(l => completedIds.has(l.id)).length;
            const mTotal  = (mod.lessons ?? []).length;
            const allDone = mDone === mTotal && mTotal > 0;

            return (
              <div key={mod.id} style={{ marginBottom:4 }}>
                {/* Module header */}
                <div
                  role="button"
                  onClick={() => toggleModule(mod.id)}
                  style={{
                    display:'flex', alignItems:'center', gap:10,
                    padding: isPhone ? '13px 12px' : '10px 12px', borderRadius:10, cursor:'pointer',
                    background: isOpen ? 'rgba(197,151,62,0.07)' : 'transparent',
                    border:`1px solid ${isOpen ? 'rgba(197,151,62,0.14)' : 'transparent'}`,
                    transition:'all 0.2s',
                  }}
                >
                  <div style={{
                    width:26, height:26, borderRadius:8, flexShrink:0,
                    background: allDone ? 'rgba(74,222,128,0.1)' : 'rgba(197,151,62,0.1)',
                    border:`1px solid ${allDone ? 'rgba(74,222,128,0.2)' : 'rgba(197,151,62,0.18)'}`,
                    display:'flex', alignItems:'center', justifyContent:'center',
                    fontSize:10, fontWeight:800,
                    color: allDone ? '#4ADE80' : GOLD,
                  }}>
                    {allDone ? <i className="fa-solid fa-check" style={{ fontSize:10 }} /> : mi+1}
                  </div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <p style={{ margin:0, fontSize:12, fontWeight:700, color:WHITE, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{mod.titleTr || mod.title}</p>
                    <p style={{ margin:0, fontSize:12, color:'rgba(255,255,255,0.55)', fontWeight:600 }}>{mDone}/{mTotal} {t('common.lessons', 'lessons')}</p>
                  </div>
                  <i className={`fa-solid ${isOpen?'fa-chevron-up':'fa-chevron-down'}`} style={{ fontSize:9, color:'rgba(255,255,255,0.25)', flexShrink:0 }} />
                </div>

                {/* Lessons */}
                {isOpen && (
                  <div style={{ paddingLeft:4, marginTop:2, display:'flex', flexDirection:'column', gap:1 }}>
                    {(mod.lessons ?? []).map(lesson => {
                      const isAct  = lesson.id === selectedLesson?.id;
                      const locked = isLocked(lesson);
                      const done   = completedIds.has(lesson.id);
                      const { icon, color } = getLessonIcon(lesson, locked, isAct, done);

                      return (
                        <div
                          key={lesson.id}
                          role="button"
                          onClick={() => { if (!locked) { doSelectLesson(lesson); if (isPhone) setDrawerOpen(false); } }}
                          title={locked ? t('courseWatch.completePrevFirst', 'Complete the previous lesson first') : (lesson.titleTr || lesson.title)}
                          style={{
                            display:'flex', alignItems:'center', gap:10,
                            padding: isPhone ? '12px 12px' : '8px 12px', borderRadius:8,
                            cursor: locked ? 'not-allowed' : 'pointer',
                            opacity: locked ? 0.4 : 1,
                            background: isAct ? `linear-gradient(135deg,rgba(197,151,62,0.16),rgba(197,151,62,0.06))` : 'transparent',
                            border:`1px solid ${isAct ? 'rgba(197,151,62,0.28)' : 'transparent'}`,
                            transition:'all 0.18s',
                          }}
                        >
                          <i className={`fa-solid ${icon}`} style={{ fontSize:14, color, flexShrink:0 }} />
                          <p style={{
                            flex:1, margin:0, fontSize: isPhone ? 13.5 : 12,
                            fontWeight: isAct ? 700 : 500,
                            color: isAct ? GOLD_L : done ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.7)',
                            overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap',
                          }}>{lesson.titleTr || lesson.title}</p>
                          {!locked && fmtDuration(lesson.videoDurationSeconds) && (
                            <span style={{ fontSize:12, color:'rgba(255,255,255,0.5)', flexShrink:0, fontWeight:700 }}>
                              {fmtDuration(lesson.videoDurationSeconds)}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* ══════════ MAIN CONTENT ══════════ */}
      <main style={{ flex:1, minWidth:0, display:'flex', flexDirection:'column', overflow:'hidden' }}>

        {/* ── Top bar (matches Saralöwe header style) ── */}
        <div style={{
          minHeight:56, boxSizing:'border-box', background:`linear-gradient(135deg,#130710 0%,#1e0c13 60%,#2b0f1a 100%)`,
          borderBottom:`1px solid rgba(197,151,62,0.1)`,
          // On phones the bar starts below the notch / status bar, so its back button can be tapped.
          display:'flex', alignItems:'center', padding: isPhone ? 'env(safe-area-inset-top, 0px) 12px 0' : '0 24px',
          gap:16, flexShrink:0, boxShadow:'0 2px 20px rgba(0,0,0,0.25)',
          position:'relative', zIndex:5,
        }}>
          <ChristmasLights edge="bottom" spacing={62} />
          {/* Phones: back, then the lessons drawer button with progress */}
          {isPhone && <BackButton tone="dark" compact fallback={routes.studentCourses} />}
          {isPhone && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t('courseWatch.lessons', 'Lessons')}
              style={{ display:'inline-flex', alignItems:'center', gap:7, height:38, padding:'0 12px', borderRadius:10, border:'1px solid rgba(197,151,62,0.35)', background:'linear-gradient(135deg,rgba(197,151,62,0.18),rgba(197,151,62,0.06))', color:GOLD_L, fontSize:12.5, fontWeight:800, cursor:'pointer', flexShrink:0 }}
            >
              <i className="fa-solid fa-list-ul" style={{ fontSize:13 }} />
              {pct}%
            </button>
          )}

          {/* Course breadcrumb */}
          <div style={{ flex:1, minWidth:0, display:'flex', alignItems:'center', gap:8 }}>
            {!isPhone && (
              <>
                <Link to={routes.homeone} style={{ color:'rgba(255,255,255,0.3)', textDecoration:'none', fontSize:12, fontWeight:600, display:'flex', alignItems:'center', gap:5, transition:'color 0.2s' }}>
                  <i className="fa-solid fa-house" style={{ fontSize:11 }} />
                  {t('sharedComponents.breadcrumb.home', 'Home')}
                </Link>
                <i className="fa-solid fa-chevron-right" style={{ fontSize:9, color:'rgba(255,255,255,0.2)' }} />
                <Link to={routes.studentCourses} style={{ color:'rgba(255,255,255,0.3)', textDecoration:'none', fontSize:12, fontWeight:600, transition:'color 0.2s' }}>{t('nav.myCourses', 'My Courses')}</Link>
                <i className="fa-solid fa-chevron-right" style={{ fontSize:9, color:'rgba(255,255,255,0.2)' }} />
              </>
            )}
            <span style={{ color:GOLD, fontSize: isPhone ? 13 : 12, fontWeight:700, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', maxWidth: isPhone ? '100%' : 260 }}>
              {(selectedLesson?.titleTr || selectedLesson?.title) ?? localCourse?.title ?? course?.title ?? ''}
            </span>
          </div>

          {/* User pill */}
          {user && (
            <div style={{ display:'flex', alignItems:'center', gap:8, padding: isPhone ? 4 : '6px 12px', borderRadius:20, background:'rgba(255,255,255,0.05)', border:'1px solid rgba(255,255,255,0.08)', flexShrink:0 }}>
              <div style={{ width:24, height:24, borderRadius:'50%', background:`linear-gradient(135deg,${BURG},${GOLD})`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:10, fontWeight:800, color:WHITE }}>
                {user.fullName?.charAt(0).toUpperCase() || 'U'}
              </div>
              {!isPhone && <span style={{ fontSize:12, fontWeight:600, color:'rgba(255,255,255,0.7)' }}>{user.fullName}</span>}
            </div>
          )}
        </div>

        {/* ── Scrollable content ── */}
        <div style={{ flex:1, overflowY:'auto', display:'flex', flexDirection:'column', paddingBottom: isPhone ? 'calc(68px + env(safe-area-inset-bottom))' : undefined }}>

          {lessonLoading ? (
            <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', gap:14, minHeight:300 }}>
              <div style={{ width:44, height:44, borderRadius:'50%', border:`4px solid rgba(197,151,62,0.15)`, borderTopColor:GOLD, animation:'spin 0.9s linear infinite' }} />
              <span style={{ color:'#9A8080', fontSize:14, fontWeight:600 }}>{t('courseWatch.loadingLesson', 'Loading lesson…')}</span>
            </div>
          ) : selectedLesson ? (
            <>
              {/* ── Media zone ── */}
              <div style={{ background:'radial-gradient(ellipse at 50% 0%, #2b0f1a 0%, #0d0508 70%)', flexShrink:0, width:'100%', position:'relative' }}>

                {/* VIDEO — full-width 16:9, height follows width naturally */}
                {selectedLesson.contentType === 'VIDEO' && (
                  <>
                    <VideoPlayer
                      src={videoUrl}
                      title={selectedLesson.titleTr || selectedLesson.title}
                      startAt={videoStartAt}
                      autoPlay={videoAutoPlay}
                      onTimeUpdate={handleVideoTimeUpdate}
                      onEnded={onVideoEnded}
                      onError={handleVideoError}
                    />
                    {videoAuthError && (
                      <div style={{
                        padding: '12px 20px',
                        background: 'rgba(139,35,53,0.18)',
                        borderTop: '1px solid rgba(197,151,62,0.22)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 12,
                      }}>
                        <span style={{ color: '#F5E6C8', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                          <i className="fa-solid fa-circle-exclamation" style={{ color: '#F87171' }} />
                          {videoAuthError}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            tokenRenewCountRef.current = 0;
                            setVideoAuthError('');
                            handleVideoError(videoPositionRef.current, true);
                          }}
                          style={{
                            padding: '6px 16px',
                            borderRadius: 8,
                            border: 'none',
                            background: `linear-gradient(135deg,${GOLD},#A67825)`,
                            color: WHITE,
                            fontWeight: 700,
                            fontSize: 12.5,
                            cursor: 'pointer',
                          }}
                        >
                          <i className="fa-solid fa-rotate-right" style={{ marginInlineEnd: 6 }} />
                          {t('courseWatch.tryAgain', 'Try again')}
                        </button>
                      </div>
                    )}
                  </>
                )}

                {/* TEXT */}
                {selectedLesson.contentType === 'TEXT' && (
                  <div style={contentHasPdf(lessonText)
                    ? { padding: isPhone ? '12px 10px 16px' : '20px 24px', maxWidth:1200, margin:'0 auto', width:'100%' }
                    : { padding: isPhone ? '24px 18px' : '32px 48px', maxWidth:820 }}>
                    {lessonText ? (
                      contentHasPdf(lessonText) ? (
                        /* PDFs are drawn page by page with pdf.js (no browser PDF reader: no save, no print) */
                        <div className="sl-cw-text-content" style={{ color:'rgba(255,255,255,0.85)', lineHeight:1.8, fontSize:15 }}>
                          {splitLessonHtml(lessonText).map((part, i) => part.pdfRaw ? (
                            <div key={`pdf-${i}`} style={{ maxWidth: isPhone ? undefined : 920, margin: '0 auto' }}>
                            <PdfCanvasViewer
                              url={getFileUrl(part.pdfRaw) ?? part.pdfRaw}
                              title={selectedLesson.titleTr || selectedLesson.title}
                              fallback={<div dangerouslySetInnerHTML={{ __html: renderLessonHtml(`<div class="sl-pdf-embed" data-pdf-url="${part.pdfRaw}"></div>`) }} />}
                            />
                            </div>
                          ) : (
                            <div key={`html-${i}`} dangerouslySetInnerHTML={{ __html: part.html ?? '' }} />
                          ))}
                        </div>
                      ) : (
                        <div className="sl-cw-text-content" style={{ color:'rgba(255,255,255,0.85)', lineHeight:1.85, fontSize:15 }}
                          dangerouslySetInnerHTML={{ __html: renderLessonHtml(lessonText) }}
                        />
                      )
                    ) : (
                      <p style={{ color:'rgba(255,255,255,0.3)', fontSize:14 }}>No content available.</p>
                    )}
                  </div>
                )}

                {/* QUIZ */}
                {selectedLesson.contentType === 'QUIZ' && (
                  <div style={{ padding: isPhone ? '30px 18px' : '44px 52px', textAlign:'center', background: quizPassed ? 'linear-gradient(135deg,rgba(45,95,63,0.12),rgba(45,95,63,0.04))' : 'linear-gradient(135deg,rgba(197,151,62,0.07),rgba(101,28,50,0.07))' }}>
                    <div style={{ width:80, height:80, borderRadius:'50%', margin:'0 auto 18px', background: quizPassed ? 'rgba(74,222,128,0.1)' : 'rgba(197,151,62,0.1)', border:`2px solid ${quizPassed?'rgba(74,222,128,0.25)':'rgba(197,151,62,0.25)'}`, display:'flex', alignItems:'center', justifyContent:'center' }}>
                      <i className={`fa-solid ${quizPassed?'fa-trophy':'fa-circle-question'}`} style={{ fontSize:34, color:quizPassed?'#4ADE80':GOLD }} />
                    </div>
                    <h5 style={{ color:WHITE, fontWeight:800, fontSize:18, marginBottom:8 }}>{selectedLesson.titleTr || selectedLesson.title}</h5>

                    {quizLoading ? (
                      <div><div style={{ width:26, height:26, borderRadius:'50%', border:`3px solid rgba(197,151,62,0.25)`, borderTopColor:GOLD, animation:'spin 1s linear infinite', margin:'16px auto 10px' }} /></div>
                    ) : lessonQuiz ? (
                      <>
                        <p style={{ color:'rgba(255,255,255,0.45)', fontSize:13, marginBottom:16 }}>
                          <i className="fa-solid fa-list-check" style={{ marginRight:5, color:GOLD }} />{t('quiz.questions', { n: lessonQuiz.questionCount??0, defaultValue: '{{n}} questions' })}
                          <span style={{ margin:'0 8px', opacity:0.3 }}>·</span>
                          <i className="fa-solid fa-clock" style={{ marginRight:5, color:GOLD }} />{t('quiz.minutes', { n: lessonQuiz.duration??0, defaultValue: '{{n}} min' })}
                          <span style={{ margin:'0 8px', opacity:0.3 }}>·</span>
                          {t('quiz.passLabel', { n: lessonQuiz.passingScore??70, defaultValue: 'Pass: {{n}}%' })}
                        </p>

                        {quizPassed && (
                          <div style={{ display:'inline-block', margin:'0 auto 16px', padding:'10px 22px', borderRadius:10, background:'rgba(74,222,128,0.09)', border:'1px solid rgba(74,222,128,0.22)' }}>
                            <p style={{ margin:0, fontWeight:800, color:'#4ADE80', fontSize:15 }}><i className="fa-solid fa-circle-check" style={{ marginRight:6 }} />{t('quiz.quizPassed', 'Quiz Passed! 🎉')}</p>
                            <p style={{ margin:'3px 0 0', fontSize:12, color:'rgba(74,222,128,0.65)' }}>{t('quiz.bestScore', { n: quizBest, defaultValue: 'Best score: {{n}}%' })}</p>
                          </div>
                        )}

                        {quizAttempts.length > 0 && (
                          <div style={{ margin:'0 auto 18px', maxWidth:300, textAlign:'left' }}>
                            <p style={{ fontSize:10, fontWeight:800, color:'rgba(255,255,255,0.25)', marginBottom:6, textTransform:'uppercase', letterSpacing:'0.5px' }}>
                              {t('quiz.history', 'History')} ({quizAttempts.length}/{lessonQuiz.allowRetake?lessonQuiz.maxAttempts??'∞':1})
                            </p>
                            {quizAttempts.slice(0,4).map((a, i) => (
                              <div key={a.id} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'6px 10px', borderRadius:6, marginBottom:4, background:a.passed?'rgba(74,222,128,0.06)':'rgba(139,35,53,0.08)', border:`1px solid ${a.passed?'rgba(74,222,128,0.14)':'rgba(139,35,53,0.18)'}` }}>
                                <span style={{ fontSize:12, color:'rgba(255,255,255,0.4)' }}>{t('quiz.attempt', { n: quizAttempts.length-i, defaultValue: 'Attempt {{n}}' })}</span>
                                <span style={{ fontSize:13, fontWeight:700, color:a.passed?'#4ADE80':'#F87171' }}>{Math.round(a.percentage??0)}% <i className={`fa-solid ${a.passed?'fa-circle-check':'fa-circle-xmark'}`} style={{ fontSize:11 }} /></span>
                              </div>
                            ))}
                          </div>
                        )}

                        {lessonQuiz.status === 'PUBLISHED' ? (
                          canStart ? (
                            <button onClick={() => { setQuizAck(false); setQuizIntro({ id: lessonQuiz.id, minutes: lessonQuiz.duration ?? 0 }); }} style={{ display:'inline-flex', alignItems:'center', gap:8, padding:'12px 32px', borderRadius:12, border:'none', cursor:'pointer', background:`linear-gradient(135deg,${GOLD},#A67825)`, color:WHITE, fontWeight:800, fontSize:15, boxShadow:'0 6px 20px rgba(197,151,62,0.3)' }}>
                              <i className="fa-solid fa-play" />{quizAttempts.length===0?t('quiz.startQuiz','Start Quiz'):t('quiz.retakeQuiz','Retake Quiz')}
                            </button>
                          ) : quizPassed ? (
                            <button onClick={() => quizAttempts[0] && openReview(quizAttempts[0])} style={{ display:'inline-flex', alignItems:'center', gap:8, padding:'10px 24px', borderRadius:10, border:'1px solid rgba(255,255,255,0.12)', background:'rgba(255,255,255,0.05)', color:'rgba(255,255,255,0.65)', cursor:'pointer', fontWeight:600, fontSize:14 }}>
                              <i className="fa-solid fa-eye" />{t('quiz.reviewResults','Review Results')}
                            </button>
                          ) : (
                            <p style={{ color:'#F87171', fontSize:13, display:'flex', alignItems:'center', gap:6, justifyContent:'center' }}>
                              <i className="fa-solid fa-ban" />{t('quiz.noAttempts','No more attempts available')}
                            </p>
                          )
                        ) : (
                          <p style={{ color:GOLD, fontSize:13, display:'flex', alignItems:'center', gap:6, justifyContent:'center' }}>
                            <i className="fa-solid fa-circle-info" />{t('quiz.notPublished','Quiz not yet published')}
                          </p>
                        )}
                      </>
                    ) : (
                      <>
                        <p style={{ color:'rgba(255,255,255,0.35)', fontSize:13, marginBottom:4 }}>{t('quiz.noQuizLinked', "The instructor hasn't linked a quiz to this lesson yet.")}</p>
                        <p style={{ color:'rgba(255,255,255,0.2)', fontSize:12, marginBottom:20 }}>{t('quiz.checkBack', 'Check back soon or browse available quizzes.')}</p>
                        <Link to={routes.studentQuiz} style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'10px 22px', borderRadius:10, border:`1px solid rgba(197,151,62,0.3)`, background:'rgba(197,151,62,0.07)', color:GOLD, textDecoration:'none', fontWeight:700, fontSize:14 }}>
                          <i className="fa-solid fa-list" />{t('quiz.browseAll','Browse All Quizzes')}
                        </Link>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* ── Lesson info bar ── */}
              <div style={{
                background:WHITE, padding: isPhone ? '14px 16px' : '14px 28px', flexShrink:0,
                borderBottom:`1px solid rgba(197,151,62,0.1)`,
                display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:12,
                boxShadow:'0 2px 12px rgba(78,20,32,0.05)',
              }}>
                <div style={{ minWidth:0, width: isPhone ? '100%' : undefined }}>
                  <h5 style={{ fontFamily:"'Playfair Display',serif", fontSize: isPhone ? 16 : 17, fontWeight:800, color:'#2C1810', margin:'0 0 3px', overflow:'hidden', textOverflow:'ellipsis', whiteSpace: isPhone ? 'normal' : 'nowrap', lineHeight: isPhone ? 1.35 : undefined }}>
                    {selectedLesson.titleTr || selectedLesson.title}
                  </h5>
                  <span style={{ fontSize:12, color:'#9A8080', fontWeight:600 }}>
                    {t('courseWatch.lessonProgress', { current: lessonIdx+1, total: totalLessons, defaultValue: 'Lesson {{current}} of {{total}}' })}
                  </span>
                </div>
                <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap', width: isPhone ? '100%' : undefined }}>
                  {!isPhone && (<>
                  <button onClick={() => goTo(-1)} disabled={!hasPrev} style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'8px 16px', borderRadius:8, border:`1.5px solid rgba(197,151,62,0.2)`, background:'transparent', color:hasPrev?BURG:'#c4b5b5', fontWeight:700, fontSize:13, cursor:hasPrev?'pointer':'not-allowed', transition:'all 0.2s' }}>
                    <i className="fa-solid fa-chevron-left" style={{ fontSize:10 }} />{t('courseWatch.prev', 'Prev')}
                  </button>
                  <button onClick={() => goTo(1)} disabled={!hasNext} style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'8px 16px', borderRadius:8, border:`1.5px solid rgba(197,151,62,0.2)`, background:'transparent', color:hasNext?BURG:'#c4b5b5', fontWeight:700, fontSize:13, cursor:hasNext?'pointer':'not-allowed', transition:'all 0.2s' }}>
                    {t('courseWatch.next', 'Next')} <i className="fa-solid fa-chevron-right" style={{ fontSize:10 }} />
                  </button>
                  </>)}
                  {!isDone && selectedLesson.contentType !== 'QUIZ' && (
                    <button onClick={markComplete} disabled={markingDone} style={{ display:'inline-flex', alignItems:'center', justifyContent:'center', flex: isPhone ? 1 : undefined, gap:6, padding: isPhone ? '12px 18px' : '8px 18px', borderRadius:8, border:'none', cursor:'pointer', background:`linear-gradient(135deg,${BURG_D} 0%,${BURG} 100%)`, color:'#FBEFD9', fontWeight:700, fontSize:13, boxShadow:'0 6px 16px rgba(101,28,50,0.28), inset 0 0 0 1px rgba(197,151,62,0.45)', opacity:markingDone?0.7:1, transition:'all 0.2s' }}>
                      {markingDone ? <div style={{ width:13, height:13, borderRadius:'50%', border:'2px solid rgba(255,255,255,0.4)', borderTopColor:WHITE, animation:'spin 0.8s linear infinite' }} /> : <i className="fa-solid fa-circle-check" />}
                      {t('courseWatch.markComplete', 'Mark Complete')}
                    </button>
                  )}
                  {isDone && (
                    <div style={{ display:'inline-flex', alignItems:'center', justifyContent:'center', flex: isPhone ? 1 : undefined, gap:6, padding: isPhone ? '12px 16px' : '8px 16px', borderRadius:8, background:'rgba(197,151,62,0.1)', border:'1px solid rgba(197,151,62,0.35)', color:'#8A6416', fontSize:13, fontWeight:700 }}>
                      <i className="fa-solid fa-circle-check" />{t('courseWatch.completed', 'Completed')}
                    </div>
                  )}
                </div>
              </div>

              {/* ── Tabs ── */}
              <div style={{ background:IVORY, padding: isPhone ? '14px 12px 0' : '18px 28px 0', flexShrink:0, borderBottom:`1px solid rgba(197,151,62,0.08)` }}>
                <div style={{ display: isPhone ? 'flex' : 'inline-flex', gap:3, background:WHITE, borderRadius:10, padding:4, boxShadow:'0 2px 14px rgba(78,20,32,0.06)', border:`1px solid rgba(197,151,62,0.1)` }}>
                  {(['overview','resources','assignments','questions'] as const).map(tab => (
                    <button key={tab} onClick={() => setActiveTab(tab)} style={{
                      padding: isPhone ? '10px 6px' : '8px 22px', flex: isPhone ? 1 : undefined, border:'none', borderRadius:7, cursor:'pointer',
                      fontWeight:700, fontSize: isPhone ? 12.5 : 13, textTransform:'capitalize',
                      background: activeTab===tab ? `linear-gradient(135deg,${BURG},${BURG_D})` : 'transparent',
                      color: activeTab===tab ? WHITE : '#7A6060',
                      boxShadow: activeTab===tab ? '0 4px 14px rgba(101,28,50,0.25)' : 'none',
                      transition:'all 0.2s', position:'relative',
                    }}>
                      {t('courseWatch.' + tab, tab)}
                      {tab==='resources' && (lessonDetail?.resources?.length??0)>0 && (
                        <span style={{ position:'absolute', top:-6, right:-4, background:GOLD, color:WHITE, fontSize:9, fontWeight:800, borderRadius:20, padding:'1px 5px', lineHeight:1.4 }}>
                          {lessonDetail!.resources.length}
                        </span>
                      )}
                      {tab==='questions' && commentCount>0 && (
                        <span style={{ position:'absolute', top:-6, insetInlineEnd:-4, background:GOLD, color:WHITE, fontSize:9, fontWeight:800, borderRadius:20, padding:'1px 5px', lineHeight:1.4 }}>
                          {commentCount}
                        </span>
                      )}
                      {tab==='assignments' && assignments.length>0 && (
                        <span style={{ position:'absolute', top:-6, right:-4, background:GOLD, color:WHITE, fontSize:9, fontWeight:800, borderRadius:20, padding:'1px 5px', lineHeight:1.4 }}>
                          {assignments.length}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* ── Tab content ── */}
              <div style={{ flex:1, padding: isPhone ? '16px 12px 28px' : '24px 28px 40px', background:IVORY }}>

                {/* OVERVIEW */}
                {activeTab === 'overview' && (
                  <div style={{ maxWidth:780, display:'flex', flexDirection:'column', gap:18 }}>
                    {lessonDetail?.description && (
                      <div style={panelStyle}>
                        <h6 style={panelTitle}>{t('courseWatch.aboutThisLesson', 'About this lesson')}</h6>
                        <p style={{ color:'#4b5563', lineHeight:1.8, margin:0, fontSize:14 }}>{lessonDetail.descriptionTr || lessonDetail.description}</p>
                      </div>
                    )}
                    {course?.shortDescription && (
                      <div style={panelStyle}>
                        <h6 style={panelTitle}>{t('courseWatch.aboutThisCourse', 'About this course')}</h6>
                        <p style={{ color:'#4b5563', lineHeight:1.8, margin:0, fontSize:14 }}>{localCourse?.shortDescription || course.shortDescription}</p>
                      </div>
                    )}
                    {(course?.whatYouWillLearnTr || course?.whatYouWillLearn) && (
                      <div style={{ ...panelStyle, background:`linear-gradient(135deg,rgba(197,151,62,0.03),${WHITE})`, border:`1px solid rgba(197,151,62,0.1)` }}>
                        <h6 style={panelTitle}>{t('courseWatch.whatYouWillLearn', "What You'll Learn")}</h6>
                        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(240px,1fr))', gap:'8px 16px' }}>
                          {(course.whatYouWillLearnTr || course.whatYouWillLearn)!.split('\n').filter(Boolean).map((item, i) => (
                            <div key={i} style={{ display:'flex', alignItems:'flex-start', gap:8 }}>
                              <div style={{ width:20, height:20, borderRadius:'50%', background:'rgba(16,185,129,0.1)', display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0, marginTop:1 }}>
                                <i className="fa-solid fa-check" style={{ color:'#10B981', fontSize:9 }} />
                              </div>
                              <span style={{ color:'#374151', fontSize:13, lineHeight:1.55 }}>{item.replace(/^[-•*]\s*/,'')}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {(course?.requirementsTr || course?.requirements) && (
                      <div style={panelStyle}>
                        <h6 style={panelTitle}>{t('courseWatch.requirements', 'Requirements')}</h6>
                        <ul style={{ listStyle:'none', padding:0, margin:0, display:'flex', flexDirection:'column', gap:8 }}>
                          {(course.requirementsTr || course.requirements)!.split('\n').filter(Boolean).map((item, i) => (
                            <li key={i} style={{ display:'flex', alignItems:'flex-start', gap:8, color:'#4b5563', fontSize:13 }}>
                              <div style={{ width:5, height:5, borderRadius:'50%', background:GOLD, flexShrink:0, marginTop:7 }} />
                              {item.replace(/^[-•*]\s*/,'')}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {!lessonDetail?.description && !course?.shortDescription && !course?.whatYouWillLearn && !course?.requirements && (
                      <div style={{ ...panelStyle, textAlign:'center', padding:'52px 24px', color:'#9A8080' }}>
                        <i className="fa-regular fa-file-lines" style={{ fontSize:44, display:'block', marginBottom:12, opacity:0.25 }} />
                        <p style={{ margin:0, fontWeight:600 }}>{t('courseWatch.noOverview', 'No overview content for this lesson.')}</p>
                      </div>
                    )}
                  </div>
                )}

                {/* ASSIGNMENTS — published assignments for this course */}
                {activeTab === 'assignments' && (
                  <div style={{ maxWidth:780 }}>
                    {assignments.length === 0 ? (
                      <div style={{ ...panelStyle, textAlign:'center', padding:'56px 24px', color:'#9A8080' }}>
                        <i className="fa-regular fa-clipboard" style={{ fontSize:52, display:'block', marginBottom:14, opacity:0.25 }} />
                        <p style={{ margin:0, fontWeight:700, fontSize:15 }}>{t('courseWatch.noAssignments', 'No assignments for this course yet')}</p>
                      </div>
                    ) : (
                      <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
                        {certPendingMark && (
                          <div style={{ ...panelStyle, padding:'12px 16px', display:'flex', alignItems:'center', gap:10, background:'rgba(197,151,62,0.08)', border:'1px solid rgba(197,151,62,0.25)', color:'#8a6516', fontSize:13, fontWeight:600 }}>
                            <i className="fa-solid fa-award" style={{ color:GOLD, fontSize:16 }} />
                            {t('courseWatch.certNeedsPass', 'Your certificate is issued once you have finished every lesson and passed each assignment with a mark of 70% or more.')}
                          </div>
                        )}
                        {assignments.map(a => {
                          const due = a.dueDate ? new Date(a.dueDate) : null;
                          const text = localizeAssignment(a, i18n.language);
                          const overdue = due ? new Date() > new Date(due.getFullYear(), due.getMonth(), due.getDate(), 23, 59, 59) : false;
                          return (
                            <div key={a.id} style={{ ...panelStyle, padding:18 }}>
                              <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between', gap:12, flexWrap:'wrap' }}>
                                <div style={{ flex:1, minWidth:200 }}>
                                  <h6 style={{ margin:'0 0 6px', fontFamily:"'Playfair Display',Georgia,serif", fontSize:15, fontWeight:800, color:'#2C1810' }} dir="auto">
                                    {text.title}
                                  </h6>
                                  {text.description && (
                                    <p dir="auto" style={{ margin:'0 0 8px', fontSize:13, color:'#4b5563', lineHeight:1.6, whiteSpace:'pre-wrap' }}>{text.description}</p>
                                  )}
                                  <div style={{ display:'flex', gap:14, flexWrap:'wrap', fontSize:12, color:'#7A6060' }}>
                                    <span>
                                      <i className="fa-regular fa-calendar" style={{ marginInlineEnd:5, color:GOLD }} />
                                      {due ? due.toLocaleDateString(i18n.language, { year:'numeric', month:'short', day:'numeric' }) : '—'}
                                    </span>
                                    <span>
                                      <i className="fa-solid fa-star" style={{ marginInlineEnd:5, color:GOLD }} />
                                      {a.totalMark} {t('courseWatch.marks', 'marks')}
                                    </span>
                                    {overdue && (a.mySubmissionStatus ?? 'NONE') === 'NONE' && (
                                      <span style={{ color:'#dc2626', fontWeight:700 }}>{t('courseWatch.overdue', 'Past due')}</span>
                                    )}
                                    {a.mySubmissionStatus === 'GRADED' && a.myPassed ? (
                                      <span style={{ color:'#16a34a', fontWeight:700 }}>
                                        <i className="fa-solid fa-circle-check" style={{ marginInlineEnd:5 }} />
                                        {t('courseWatch.statusPassed', 'Passed · {{grade}}/{{total}}', { grade: a.myGrade ?? 0, total: a.totalMark })}
                                      </span>
                                    ) : a.mySubmissionStatus === 'GRADED' ? (
                                      <span style={{ color:'#dc2626', fontWeight:700 }}>
                                        <i className="fa-solid fa-circle-xmark" style={{ marginInlineEnd:5 }} />
                                        {t('courseWatch.statusNotPassed', 'Not passed · {{grade}}/{{total}}', { grade: a.myGrade ?? 0, total: a.totalMark })}
                                        {' — '}
                                        {a.myCanResubmit
                                          ? t('courseWatch.canResubmitOnce', 'you can resubmit once')
                                          : t('courseWatch.noAttemptsLeft', 'no attempts left')}
                                      </span>
                                    ) : a.mySubmissionStatus === 'SUBMITTED' ? (
                                      <span style={{ color:'#d97706', fontWeight:700 }}>
                                        <i className="fa-regular fa-clock" style={{ marginInlineEnd:5 }} />
                                        {t('courseWatch.statusAwaitingGrade', 'Awaiting mark')}
                                      </span>
                                    ) : a.myUnlocked === false ? (
                                      <span style={{ color:'#8B2335', fontWeight:700 }}>
                                        <i className="fa-solid fa-lock" style={{ marginInlineEnd:5 }} />
                                        {t('assignmentLock.locked', 'Locked')}
                                      </span>
                                    ) : (
                                      <span style={{ color:'#7A6060', fontWeight:700 }}>
                                        <i className="fa-regular fa-circle" style={{ marginInlineEnd:5 }} />
                                        {t('courseWatch.statusNotSubmitted', 'Not submitted')}
                                      </span>
                                    )}
                                  </div>
                                  {a.courses && a.courses.length > 1 && (
                                    <div style={{ marginTop:6, fontSize:12, color:'#7A6060' }}>
                                      <i className="fa-solid fa-layer-group" style={{ marginInlineEnd:5, color:GOLD }} />
                                      {t('assignmentLock.sharedWith', 'Covers: {{courses}}', { courses: a.courses.map(c => (isRtl && c.titleAr) ? c.titleAr : c.title).join(', ') })}
                                    </div>
                                  )}
                                  {a.myUnlocked === false && (a.myMissing?.length ?? 0) > 0 && (
                                    <div style={{ marginTop:10 }}>
                                      <AssignmentLockedNotice missing={a.myMissing ?? []} compact />
                                    </div>
                                  )}
                                </div>
                                <Link
                                  to={`${routes.studentAssignments}?assignment=${a.id}&course=${encodeURIComponent(courseSlug ?? '')}`}
                                  style={{
                                    padding:'8px 18px', borderRadius:8, textDecoration:'none',
                                    background:`linear-gradient(135deg,${BURG},${BURG_D})`, color:WHITE,
                                    fontSize:12.5, fontWeight:700, whiteSpace:'nowrap',
                                  }}
                                >
                                  {(a.mySubmissionStatus ?? 'NONE') === 'NONE'
                                    ? t('courseWatch.openAssignment', 'Open & Submit')
                                    : a.myCanResubmit
                                      ? t('courseWatch.resubmit', 'Resubmit')
                                      : t('courseWatch.viewSubmission', 'View submission')}
                                </Link>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* QUESTIONS: the course's private discussion, new comments linked to this lesson */}
                {activeTab === 'questions' && course && (
                  <div style={{ maxWidth:780 }}>
                    <CourseComments
                      variant="player"
                      courseId={course.id}
                      lessonId={selectedLesson?.id ?? null}
                      lessonTitles={lessonTitles}
                      onCount={setCommentCount}
                    />
                  </div>
                )}

                {/* RESOURCES */}
                {activeTab === 'resources' && (
                  <div style={{ maxWidth:'100%' }}>
                    {(lessonDetail?.resources?.length??0) === 0 ? (
                      <div style={{ ...panelStyle, textAlign:'center', padding:'56px 24px', color:'#9A8080' }}>
                        <i className="fa-regular fa-folder-open" style={{ fontSize:52, display:'block', marginBottom:14, opacity:0.25 }} />
                        <p style={{ margin:0, fontWeight:700, fontSize:15 }}>{t('courseWatch.noResources', 'No resources for this lesson')}</p>
                        <p style={{ margin:'6px 0 0', fontSize:13, opacity:0.6 }}>{t('courseWatch.noResourcesSub', "The instructor hasn't uploaded any files yet")}</p>
                      </div>
                    ) : (
                      <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
                        {lessonDetail!.resources.map((res: LessonResource) => {
                          const ext = res.name.split('.').pop()?.toLowerCase() ?? '';
                          const isSel = activeRes?.id === res.id;
                          const fileMap: Record<string, { icon: string; color: string; bg: string }> = {
                            pdf:  { icon:'fa-file-pdf',       color:'#EF4444', bg:'rgba(239,68,68,0.08)' },
                            doc:  { icon:'fa-file-word',      color:'#2563EB', bg:'rgba(37,99,235,0.08)' },
                            docx: { icon:'fa-file-word',      color:'#2563EB', bg:'rgba(37,99,235,0.08)' },
                            ppt:  { icon:'fa-file-powerpoint',color:'#F97316', bg:'rgba(249,115,22,0.08)' },
                            pptx: { icon:'fa-file-powerpoint',color:'#F97316', bg:'rgba(249,115,22,0.08)' },
                            xls:  { icon:'fa-file-excel',     color:'#16A34A', bg:'rgba(22,163,74,0.08)' },
                            xlsx: { icon:'fa-file-excel',     color:'#16A34A', bg:'rgba(22,163,74,0.08)' },
                            txt:  { icon:'fa-file-lines',     color:'#6B7280', bg:'rgba(107,114,128,0.08)' },
                            md:   { icon:'fa-file-lines',     color:'#6B7280', bg:'rgba(107,114,128,0.08)' },
                            png:  { icon:'fa-file-image',     color:'#8B5CF6', bg:'rgba(139,92,246,0.08)' },
                            jpg:  { icon:'fa-file-image',     color:'#8B5CF6', bg:'rgba(139,92,246,0.08)' },
                            jpeg: { icon:'fa-file-image',     color:'#8B5CF6', bg:'rgba(139,92,246,0.08)' },
                            gif:  { icon:'fa-file-image',     color:'#8B5CF6', bg:'rgba(139,92,246,0.08)' },
                            mp4:  { icon:'fa-file-video',     color:'#0EA5E9', bg:'rgba(14,165,233,0.08)' },
                          };
                          const fc = fileMap[ext] ?? { icon:'fa-file', color:BURG, bg:'rgba(101,28,50,0.06)' };
                          const sz = res.size ? (res.size>1024*1024?`${(res.size/1024/1024).toFixed(1)} MB`:`${Math.round(res.size/1024)} KB`) : '';
                          const _fileUrl = getFileUrl(res.url) ?? res.url;

                          return (
                            <div key={res.id}>
                              {/* File card */}
                              <div
                                onClick={() => setActiveRes(isSel ? null : res)}
                                style={{
                                  display:'flex', alignItems:'center', gap:14, padding:'14px 18px',
                                  borderRadius:12, cursor:'pointer',
                                  background: isSel ? 'rgba(101,28,50,0.04)' : WHITE,
                                  border:`1.5px solid ${isSel?'rgba(101,28,50,0.2)':'rgba(197,151,62,0.12)'}`,
                                  boxShadow: isSel ? '0 4px 20px rgba(101,28,50,0.1)' : '0 1px 6px rgba(78,20,32,0.05)',
                                  transition:'all 0.2s',
                                }}
                              >
                                <div style={{ width:50, height:50, borderRadius:12, flexShrink:0, background:fc.bg, display:'flex', alignItems:'center', justifyContent:'center' }}>
                                  <i className={`fa-solid ${fc.icon}`} style={{ fontSize:22, color:fc.color }} />
                                </div>
                                <div style={{ flex:1, minWidth:0 }}>
                                  <p style={{ margin:0, fontWeight:700, fontSize:14, color:'#2C1810', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{res.name}</p>
                                  <div style={{ display:'flex', alignItems:'center', gap:8, marginTop:4 }}>
                                    <span style={{ fontSize:10, fontWeight:800, padding:'2px 8px', borderRadius:4, background:fc.bg, color:fc.color, textTransform:'uppercase', letterSpacing:'0.3px' }}>{ext||res.type}</span>
                                    {sz && <span style={{ fontSize:11, color:'#9A8080' }}>{sz}</span>}
                                  </div>
                                </div>
                                <div style={{ display:'flex', gap:8, flexShrink:0 }}>
                                  <button onClick={e => { e.stopPropagation(); setActiveRes(isSel?null:res); }} style={{ width:36, height:36, borderRadius:8, border:`1px solid ${isSel?'rgba(101,28,50,0.2)':'rgba(197,151,62,0.2)'}`, background:isSel?'rgba(101,28,50,0.06)':'rgba(197,151,62,0.06)', color:isSel?BURG:GOLD, display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', fontSize:14 }} title={isSel?t('courseWatch.closePreview','Close preview'):t('courseWatch.preview','Preview')}>
                                    <i className={`fa-solid ${isSel?'fa-chevron-up':'fa-eye'}`} />
                                  </button>
                                </div>
                              </div>

                              {/* Inline viewer */}
                              {isSel && (() => {
                                const v = getViewer(res);
                                return (
                                  <div style={{ marginTop:12, width: isPhone ? '100%' : '80%', marginLeft:'auto', marginRight:'auto', borderRadius:12, overflow:'hidden', border:`1.5px solid rgba(101,28,50,0.15)`, boxShadow:'0 8px 30px rgba(78,20,32,0.1)', background:WHITE }}>
                                    {/* Toolbar */}
                                    <div style={{ padding:'10px 16px', background:'rgba(101,28,50,0.03)', borderBottom:'1px solid rgba(197,151,62,0.1)', display:'flex', alignItems:'center', gap:10 }}>
                                      <i className={`fa-solid ${fc.icon}`} style={{ color:fc.color, fontSize:14 }} />
                                      <span style={{ fontWeight:700, fontSize:13, color:'#2C1810' }}>{res.name}</span>
                                      <span style={{ marginLeft:'auto', fontSize:11, color:'#9A8080', display:'flex', alignItems:'center', gap:4 }}>
                                        <i className="fa-solid fa-lock" style={{ fontSize:10, color:GOLD }} />
                                        Read only
                                      </span>
                                    </div>
                                    {/* Content */}
                                    {v.type==='image' && (
                                      <div style={{ background:'#0a0a0a', display:'flex', alignItems:'center', justifyContent:'center', minHeight:280, padding:16 }}>
                                        <img src={v.url} alt={res.name} onError={hideOnError} style={{ maxWidth:'100%', maxHeight:520, borderRadius:8, objectFit:'contain' }} />
                                      </div>
                                    )}
                                    {v.type==='pdf' && isPhone && (
                                      <div style={{ background:'#2a1a20', padding:10, minHeight:220 }}>
                                        {pdfBlobLoading && (
                                          <div style={{ display:'flex', justifyContent:'center', padding:'48px 0' }}>
                                            <div style={{ width:40, height:40, borderRadius:'50%', border:'4px solid rgba(197,151,62,0.2)', borderTopColor:'#C5973E', animation:'spin 0.9s linear infinite' }} />
                                          </div>
                                        )}
                                        {!pdfBlobLoading && pdfBlobError && (
<div style={{ textAlign:'center', color:'rgba(255,255,255,0.75)', padding:'32px 8px' }}>
                                            <i className="fa-solid fa-circle-exclamation" style={{ fontSize:40, display:'block', marginBottom:12, color:'#F87171' }} />
                                            <p style={{ margin:0, fontWeight:700, fontSize:14 }}>{t('courseWatch.pdfError', 'We could not open this PDF.')}</p>
                                            <p style={{ margin:'6px 0 14px', fontSize:13, opacity:0.8 }}>{t('courseWatch.pdfErrorHint', 'Check your connection and try again.')}</p>
                                            <div style={{ display:'flex', gap:10, justifyContent:'center', flexWrap:'wrap' }}>
                                              <button type="button" onClick={() => setPdfRetry(n => n + 1)} style={{ display:'inline-flex', alignItems:'center', gap:8, minHeight:40, padding:'0 18px', borderRadius:10, border:'none', background:`linear-gradient(135deg,${GOLD},#A67825)`, color:WHITE, fontWeight:800, fontSize:14, cursor:'pointer' }}>
                                                <i className="fa-solid fa-rotate-right" />{t('courseWatch.tryAgain', 'Try again')}
                                              </button>
                                              <Link to={routes.contactUs} style={{ display:'inline-flex', alignItems:'center', gap:8, minHeight:40, padding:'0 18px', borderRadius:10, border:'1px solid rgba(255,255,255,0.3)', color:WHITE, fontWeight:700, fontSize:14, textDecoration:'none' }}>
                                                <i className="fa-regular fa-envelope" />{t('courseWatch.contactUs', 'Contact us')}
                                              </Link>
                                            </div>
                                          </div>
                                        )}
                                        {!pdfBlobLoading && !pdfBlobError && pdfBlobUrl && (
                                          <PdfCanvasViewer url={pdfBlobUrl} title={res.name} />
                                        )}
                                      </div>
                                    )}
                                    {v.type==='pdf' && !isPhone && (
                                      <div style={{ width:'100%', height:780, background:'#525659', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center' }}>
                                        {pdfBlobLoading && (
                                          <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:14 }}>
                                            <div style={{ width:44, height:44, borderRadius:'50%', border:'4px solid rgba(197,151,62,0.2)', borderTopColor:'#C5973E', animation:'spin 0.9s linear infinite' }} />
                                            <span style={{ color:'rgba(255,255,255,0.5)', fontSize:13, fontWeight:600 }}>{t('courseWatch.loadingPdf', 'Loading PDF…')}</span>
                                          </div>
                                        )}
                                        {!pdfBlobLoading && pdfBlobError && (
<div style={{ textAlign:'center', color:'rgba(255,255,255,0.75)', padding:32 }}>
                                            <i className="fa-solid fa-circle-exclamation" style={{ fontSize:40, display:'block', marginBottom:12, color:'#F87171' }} />
                                            <p style={{ margin:0, fontWeight:700, fontSize:14 }}>{t('courseWatch.pdfError', 'We could not open this PDF.')}</p>
                                            <p style={{ margin:'6px 0 14px', fontSize:13, opacity:0.8 }}>{t('courseWatch.pdfErrorHint', 'Check your connection and try again.')}</p>
                                            <div style={{ display:'flex', gap:10, justifyContent:'center', flexWrap:'wrap' }}>
                                              <button type="button" onClick={() => setPdfRetry(n => n + 1)} style={{ display:'inline-flex', alignItems:'center', gap:8, minHeight:40, padding:'0 18px', borderRadius:10, border:'none', background:`linear-gradient(135deg,${GOLD},#A67825)`, color:WHITE, fontWeight:800, fontSize:14, cursor:'pointer' }}>
                                                <i className="fa-solid fa-rotate-right" />{t('courseWatch.tryAgain', 'Try again')}
                                              </button>
                                              <Link to={routes.contactUs} style={{ display:'inline-flex', alignItems:'center', gap:8, minHeight:40, padding:'0 18px', borderRadius:10, border:'1px solid rgba(255,255,255,0.3)', color:WHITE, fontWeight:700, fontSize:14, textDecoration:'none' }}>
                                                <i className="fa-regular fa-envelope" />{t('courseWatch.contactUs', 'Contact us')}
                                              </Link>
                                            </div>
                                          </div>
                                        )}
                                        {!pdfBlobLoading && !pdfBlobError && pdfBlobUrl && (
                                          /* Drawn page by page with pdf.js: no browser PDF reader, so no save or print */
                                          <div style={{ alignSelf:'stretch', flex:1, minHeight:0, overflowY:'auto', padding:'18px 0' }}>
                                            <div style={{ maxWidth:920, margin:'0 auto', padding:'0 18px' }}>
                                              <PdfCanvasViewer url={pdfBlobUrl} title={res.name} />
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                    {v.type==='gdocs' && (
                                      <iframe src={v.url} title={res.name} style={{ width:'100%', height:560, border:'none', display:'block' }} />
                                    )}
                                    {v.type==='video' && (
                                      <div
                                        onContextMenu={e => e.preventDefault()}
                                        onDragStart={e => e.preventDefault()}
                                        style={{
                                          background:'#000',
                                          userSelect:'none',
                                          WebkitUserSelect:'none',
                                          WebkitTouchCallout:'none',
                                        } as React.CSSProperties}
                                      >
                                        <video
                                          src={v.url}
                                          controls
                                          controlsList="nodownload"
                                          disablePictureInPicture
                                          disableRemotePlayback
                                          draggable={false}
                                          onContextMenu={e => e.preventDefault()}
                                          style={{ width:'100%', maxHeight:420, display:'block' }}
                                        />
                                      </div>
                                    )}
                                    {v.type==='none' && (
                                      <div style={{ padding:'48px 24px', textAlign:'center', color:'#9A8080' }}>
                                        <i className={`fa-solid ${fc.icon}`} style={{ fontSize:52, color:fc.color, display:'block', marginBottom:16, opacity:0.5 }} />
                                        <p style={{ fontWeight:700, fontSize:15, color:'#2C1810', marginBottom:8 }}>{t('courseWatch.previewNotAvailable', 'Preview not available for this file type')}</p>
                                        <p style={{ fontSize:13, display:'flex', alignItems:'center', justifyContent:'center', gap:6 }}>
                                          <i className="fa-solid fa-lock" style={{ color:GOLD }} />
                                          This resource is available for reading on the platform only
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', color:'#9A8080', gap:12, minHeight:400 }}>
              <div style={{ width:72, height:72, borderRadius:'50%', background:'rgba(197,151,62,0.06)', border:`2px solid rgba(197,151,62,0.12)`, display:'flex', alignItems:'center', justifyContent:'center' }}>
                <i className="fa-solid fa-circle-play" style={{ fontSize:30, color:'rgba(197,151,62,0.4)' }} />
              </div>
              <p style={{ margin:0, fontSize:14, fontWeight:600 }}>{t('courseWatch.selectLessonToBegin', 'Select a lesson to begin')}</p>
            </div>
          )}
        </div>
      </main>

      {/* ══════════ PHONE BOTTOM BAR ══════════ */}
      {isPhone && selectedLesson && (
        <nav style={{
          position:'fixed', left:0, right:0, bottom:0, zIndex:1100,
          display:'grid', gridTemplateColumns:'1fr auto 1fr', alignItems:'center', gap:8,
          padding:'10px 12px calc(10px + env(safe-area-inset-bottom))',
          background:'linear-gradient(180deg,rgba(19,7,16,0.94),rgba(30,12,19,0.98))',
          backdropFilter:'blur(14px)', WebkitBackdropFilter:'blur(14px)',
          borderTop:'1px solid rgba(197,151,62,0.22)',
          boxShadow:'0 -10px 30px rgba(0,0,0,0.35)',
        }}>
          <button type="button" onClick={() => goTo(-1)} disabled={!hasPrev} style={{ ...phoneNavBtn, justifySelf:'start', opacity: hasPrev ? 1 : 0.35 }}>
            <i className="fa-solid fa-chevron-left" style={{ fontSize:11 }} />{t('courseWatch.prev', 'Prev')}
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label={t('courseWatch.lessons', 'Lessons')}
            style={{ display:'inline-flex', alignItems:'center', gap:9, height:48, padding:'0 14px 0 6px', borderRadius:24, cursor:'pointer', border:'1px solid rgba(197,151,62,0.4)', background:'linear-gradient(135deg,rgba(197,151,62,0.22),rgba(101,28,50,0.35))', color:WHITE }}
          >
            <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
              <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="3" />
              <circle cx="18" cy="18" r="15" fill="none" stroke={pct === 100 ? '#4ADE80' : GOLD} strokeWidth="3" strokeLinecap="round"
                strokeDasharray={`${(pct / 100) * 94.25} 94.25`} transform="rotate(-90 18 18)" />
              <text x="18" y="21.5" textAnchor="middle" fontSize="9.5" fontWeight="800" fill={GOLD_L}>{pct}%</text>
            </svg>
            <span style={{ display:'flex', flexDirection:'column', alignItems:'flex-start', lineHeight:1.15 }}>
              <span style={{ fontSize:12, fontWeight:800, letterSpacing:'0.06em', textTransform:'uppercase', color:GOLD }}>{t('courseWatch.lessons', 'Lessons')}</span>
              <span style={{ fontSize:13, fontWeight:800 }}>{lessonIdx + 1} / {totalLessons}</span>
            </span>
          </button>
          <button type="button" onClick={() => goTo(1)} disabled={!hasNext} style={{ ...phoneNavBtn, justifySelf:'end', opacity: hasNext ? 1 : 0.35 }}>
            {t('courseWatch.next', 'Next')}<i className="fa-solid fa-chevron-right" style={{ fontSize:11 }} />
          </button>
        </nav>
      )}

      {/* ══════════ PRE-QUIZ WARNING ══════════ */}
      {quizIntro && (
        <div onClick={() => setQuizIntro(null)} style={{ position:'fixed', inset:0, zIndex:10000, background:'rgba(8,3,12,0.8)', backdropFilter:'blur(6px)', display:'flex', alignItems:'center', justifyContent:'center', padding:16 }}>
          <div role="dialog" aria-modal="true" aria-labelledby="sl-quiz-intro-title" onClick={e => e.stopPropagation()} style={{ width:'min(480px,100%)', background:WHITE, borderRadius:20, padding: isPhone ? '24px 18px 18px' : '30px 28px 22px', boxShadow:'0 30px 80px rgba(0,0,0,0.45)', position:'relative' }}>
            <button type="button" onClick={() => setQuizIntro(null)} aria-label={t('common.close', 'Close')} style={{ position:'absolute', top:12, insetInlineEnd:12, width:40, height:40, borderRadius:10, border:'none', background:'rgba(107,29,42,0.06)', color:BURG, cursor:'pointer' }}>
              <i className="fa-solid fa-xmark" style={{ fontSize:18 }} aria-hidden="true" />
            </button>
            <div style={{ width:64, height:64, borderRadius:'50%', margin:'0 auto 14px', display:'flex', alignItems:'center', justifyContent:'center', background:'rgba(197,151,62,0.12)', border:'2px solid rgba(197,151,62,0.3)' }}>
              <i className="fa-solid fa-triangle-exclamation" style={{ fontSize:28, color:GOLD }} aria-hidden="true" />
            </div>
            <h3 id="sl-quiz-intro-title" style={{ textAlign:'center', fontFamily:"'Playfair Display',serif", fontSize:22, fontWeight:800, color:BURG_D, margin:'0 0 12px' }}>
              {t('quizWarn.title', 'Before you start')}
            </h3>
            <p style={{ fontSize:15, color:'#3d2b2b', lineHeight:1.65, margin:'0 0 16px' }}>
              {quizIntro.minutes > 0
                ? t('quizWarn.body', "Stay on this page until you submit. If you leave this page, switch apps, take a call or lock your screen, your quiz is submitted automatically and can't be retaken. Make sure you have {{minutes}} minutes and turn on Do Not Disturb.", { minutes: quizIntro.minutes })
                : t('quizWarn.bodyNoTime', "Stay on this page until you submit. If you leave this page, switch apps, take a call or lock your screen, your quiz is submitted automatically and can't be retaken. Make sure you have enough time and turn on Do Not Disturb.")}
            </p>
            <label style={{ display:'flex', alignItems:'center', gap:10, padding:'12px 14px', borderRadius:12, background:'rgba(101,28,50,0.04)', border:'1px solid rgba(101,28,50,0.12)', cursor:'pointer', fontSize:15, fontWeight:700, color:'#2C1810', marginBottom:16 }}>
              <input type="checkbox" checked={quizAck} onChange={e => setQuizAck(e.target.checked)} style={{ width:20, height:20, accentColor:BURG, flexShrink:0 }} />
              {t('quizWarn.ack', 'I understand')}
            </label>
            <button type="button" disabled={!quizAck}
              onClick={() => { const id = quizIntro.id; setQuizIntro(null); openQuiz(id); }}
              style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:8, width:'100%', minHeight:48, borderRadius:12, border:'none', cursor: quizAck ? 'pointer' : 'not-allowed', background: quizAck ? `linear-gradient(135deg,${GOLD},#A67825)` : 'rgba(0,0,0,0.08)', color: quizAck ? WHITE : '#9A8080', fontWeight:800, fontSize:15 }}>
              <i className="fa-solid fa-play" aria-hidden="true" />{t('quiz.startQuiz', 'Start Quiz')}
            </button>
            <button type="button" onClick={() => setQuizIntro(null)} style={{ marginTop:8, width:'100%', minHeight:40, borderRadius:10, border:'none', background:'transparent', color:'#7A6060', fontWeight:600, fontSize:14, cursor:'pointer' }}>
              {t('quizWarn.notNow', 'Not now')}
            </button>
          </div>
        </div>
      )}

      {/* ══════════ QUIZ OVERLAY ══════════ */}
      {quizOpen && (
        <div style={{ position:'fixed', inset:0, zIndex:9999, background:'rgba(8,3,12,0.92)', backdropFilter:'blur(10px)', display:'flex', alignItems:'flex-start', justifyContent:'center', overflowY:'auto', padding: isPhone ? '10px 8px' : '28px 16px' }}>
          <div style={{ width:'100%', maxWidth:720, background:WHITE, borderRadius:20, boxShadow:'0 24px 80px rgba(0,0,0,0.5)', border:`1px solid rgba(197,151,62,0.15)`, overflow:'hidden', position:'relative' }}>
            <button type="button"
              onClick={() => { if (quizPhase === 'quiz') setExitAsk(true); else closeQuiz(); }}
              aria-label={quizPhase === 'quiz' ? t('quizWarn.exitAria', 'Exit quiz') : t('common.close', 'Close')}
              title={quizPhase === 'quiz' ? t('quizWarn.exitAria', 'Exit quiz') : t('common.close', 'Close')}
              style={{ position:'absolute', top:12, insetInlineEnd:12, zIndex:3, background:'rgba(107,29,42,0.06)', border:'1px solid rgba(107,29,42,0.12)', borderRadius:10, width:40, height:40, cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center', color:BURG }}>
              <i className="fa-solid fa-xmark" style={{ fontSize:18 }} aria-hidden="true" />
            </button>
            {quizPhase === 'quiz' && exitAsk && (
              <div role="alertdialog" aria-modal="true" aria-labelledby="sl-quiz-exit-title" style={{ position:'absolute', inset:0, zIndex:4, background:'rgba(255,255,255,0.97)', display:'flex', alignItems:'center', justifyContent:'center', padding:24 }}>
                <div style={{ maxWidth:420, textAlign:'center' }}>
                  <i className="fa-solid fa-paper-plane" style={{ fontSize:34, color:GOLD, display:'block', marginBottom:14 }} />
                  <h4 id="sl-quiz-exit-title" style={{ fontWeight:800, color:BURG_D, fontSize:20, margin:'0 0 10px' }}>{t('quizWarn.exitTitle', 'Exit and submit your quiz?')}</h4>
                  <p style={{ color:'#5b4a4a', fontSize:14, lineHeight:1.6, margin:'0 0 22px' }}>
                    {t('quizWarn.exitBody', "Exiting submits your quiz now with the answers you have given so far. Unanswered questions score 0 and you can't retake it.")}
                  </p>
                  <div style={{ display:'flex', gap:10, justifyContent:'center', flexWrap:'wrap' }}>
                    <button type="button" autoFocus onClick={() => setExitAsk(false)} style={{ minHeight:44, padding:'0 22px', borderRadius:10, border:'none', background:`linear-gradient(135deg,${GOLD},#A67825)`, color:WHITE, fontWeight:800, fontSize:14, cursor:'pointer' }}>
                      {t('quizWarn.keepGoing', 'Keep answering')}
                    </button>
                    <button type="button" onClick={closeQuiz} style={{ minHeight:44, padding:'0 22px', borderRadius:10, border:`1.5px solid rgba(101,28,50,0.25)`, background:'transparent', color:BURG, fontWeight:700, fontSize:14, cursor:'pointer' }}>
                      {t('quizWarn.submitExit', 'Submit and exit')}
                    </button>
                  </div>
                </div>
              </div>
            )}
            <div style={{ padding: isPhone ? '22px 16px' : '30px 34px' }}>

              {quizPhase === 'loading' && (
                <div style={{ textAlign:'center', padding:'56px 0' }}>
                  <div style={{ width:52, height:52, borderRadius:'50%', border:`4px solid rgba(197,151,62,0.15)`, borderTopColor:GOLD, animation:'spin 0.9s linear infinite', margin:'0 auto 16px' }} />
                  <p style={{ color:'#9A8080', fontSize:15 }}>{t('quiz.preparing', 'Preparing your quiz…')}</p>
                </div>
              )}

              {quizPhase === 'error' && (
                <div style={{ textAlign:'center', padding:'48px 0' }}>
                  <i className="fa-solid fa-circle-xmark" style={{ fontSize:54, color:BURG_D, display:'block', marginBottom:16 }} />
                  <h5 style={{ color:BURG_D, marginBottom:8 }}>{t('quiz.unableToLoad', 'Unable to Load Quiz')}</h5>
                  <p style={{ color:'#9A8080', marginBottom:28, fontSize:14 }}>{quizErr}</p>
                  <button onClick={closeQuiz} style={{ padding:'10px 28px', borderRadius:10, border:`1.5px solid rgba(101,28,50,0.2)`, background:'transparent', color:BURG, fontWeight:700, cursor:'pointer', fontSize:14 }}>{t('quiz.close', 'Close')}</button>
                </div>
              )}

              {quizPhase === 'violation' && (
                <div style={{ textAlign:'center', padding:'48px 0' }}>
                  <div style={{ width:84, height:84, borderRadius:'50%', margin:'0 auto 20px', display:'flex', alignItems:'center', justifyContent:'center', background:`rgba(197,151,62,0.09)`, border:`3px solid rgba(197,151,62,0.22)` }}>
                    <i className="fa-solid fa-triangle-exclamation" style={{ fontSize:40, color:GOLD }} />
                  </div>
                  <h3 style={{ fontSize:22, fontWeight:800, color:BURG_D, marginBottom:12 }}>{t('quiz.terminated', 'Quiz Terminated')}</h3>
                  <p style={{ color:'#9A8080', fontSize:14, marginBottom:6 }}>{t('quiz.switchedTabs', 'You switched tabs. Your score was submitted as 0.')}</p>
                  <p style={{ color:'#9A8080', fontSize:12, marginBottom:28 }}>{t('quiz.actionLogged', 'This action is logged and cannot be reversed.')}</p>
                  <button onClick={closeQuiz} style={{ padding:'10px 28px', borderRadius:10, border:`1.5px solid rgba(101,28,50,0.2)`, background:'transparent', color:BURG, fontWeight:700, cursor:'pointer' }}>{t('quiz.backToCourse', 'Back to Course')}</button>
                </div>
              )}

              {quizPhase === 'result' && qResult && (
                <div style={{ maxWidth:540, margin:'0 auto' }}>
                  <div style={{ textAlign:'center', marginBottom:26 }}>
                    <div style={{ width:90, height:90, borderRadius:'50%', margin:'0 auto 18px', display:'flex', alignItems:'center', justifyContent:'center', background:qResult.passed?'rgba(45,95,63,0.09)':'rgba(139,35,53,0.07)', border:`3px solid ${qResult.passed?'rgba(45,95,63,0.22)':'rgba(139,35,53,0.18)'}` }}>
                      <i className={`fa-solid ${qResult.passed?'fa-circle-check':'fa-circle-xmark'}`} style={{ fontSize:46, color:qResult.passed?'#2D5F3F':BURG_D }} />
                    </div>
                    <h3 style={{ fontSize:26, fontWeight:800, margin:'0 0 8px', color:qResult.passed?'#2D5F3F':BURG_D }}>
                      {qResult.passed?t('quiz.youPassed','🎉 You Passed!'):t('quiz.notPassed','Not Passed')}
                    </h3>
                    <p style={{ color:'#9A8080', fontSize:14, margin:0 }}>
                      {qResult.passed?t('quiz.congrats',"Congratulations! You've completed this quiz."):t('quiz.needToPass', { n: quizData?.passingScore??70, defaultValue: 'You need {{n}}% to pass.' })}
                    </p>
                  </div>
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:10, marginBottom:22 }}>
                    {[
                      { label:t('quiz.pointsEarned','Points Earned'), value:qResult.score,                   color:qResult.passed?'#2D5F3F':BURG_D },
                      { label:t('quiz.totalPoints','Total Points'),   value:qResult.totalPoints,             color:GOLD },
                      { label:t('quiz.yourScore','Your Score'),       value:`${Math.round((qResult.percentage??0)*10)/10}%`, color:qResult.passed?'#2D5F3F':BURG_D },
                    ].map(c => (
                      <div key={c.label} style={{ padding:'16px 10px', borderRadius:12, textAlign:'center', background:`${c.color}10`, border:`1px solid ${c.color}22` }}>
                        <div style={{ fontSize:28, fontWeight:800, color:c.color, lineHeight:1.1, marginBottom:4 }}>{c.value}</div>
                        <div style={{ fontSize:11, color:'#9A8080', fontWeight:600 }}>{c.label}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ height:10, borderRadius:5, background:'rgba(107,29,42,0.06)', overflow:'hidden', marginBottom:22, position:'relative' }}>
                    <div style={{ position:'absolute', left:`${quizData?.passingScore??70}%`, top:0, bottom:0, width:2, background:'rgba(107,29,42,0.22)', zIndex:2 }} />
                    <div style={{ height:'100%', borderRadius:5, width:`${Math.min(Math.round((qResult.percentage??0)*10)/10,100)}%`, background:qResult.passed?'linear-gradient(90deg,#2D5F3F,#4ADE80)':`linear-gradient(90deg,${BURG_D},${GOLD})`, transition:'width 0.6s' }} />
                  </div>
                  <div style={{ display:'flex', justifyContent:'center' }}>
                    <button onClick={closeQuiz} style={{ display:'inline-flex', alignItems:'center', gap:8, padding:'11px 28px', borderRadius:10, border:`1.5px solid rgba(101,28,50,0.2)`, background:'transparent', color:BURG, fontWeight:700, cursor:'pointer', fontSize:14 }}>
                      <i className="fa-solid fa-arrow-left" />{t('quiz.backToCourse','Back to Course')}
                    </button>
                  </div>
                </div>
              )}

              {quizPhase === 'quiz' && quizData && (() => {
                const Q         = quizData.questions[qIdx];
                if (!Q) return null;
                const totalQ    = quizData.questions.length;
                const answered  = answers.length;
                const warn      = timeLeft < 60 && timeLeft > 0;
                const isMulti   = Q.type?.toUpperCase().includes('MULTIPLE');
                const isFirst   = qIdx === 0;
                const isLast    = qIdx === totalQ - 1;
                const curAns    = curAnswers();
                const allAns    = answered === totalQ;

                return (
                  <>
                    {/* Persistent reminder: leaving the page auto-submits */}
                    <div role="note" style={{ display:'flex', alignItems:'center', gap:8, padding:'8px 12px', marginBottom:14, marginInlineEnd:44, borderRadius:10, background:'rgba(197,151,62,0.12)', border:'1px solid rgba(197,151,62,0.35)', color:'#7A5200', fontSize:13, fontWeight:700 }}>
                      <i className="fa-solid fa-triangle-exclamation" style={{ color:GOLD }} aria-hidden="true" />
                      {t('quizWarn.banner', 'Stay on this page until you submit')}
                    </div>
                    {/* Header */}
                    <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:14, flexWrap:'wrap', gap:8 }}>
                      <div>
                        <h5 style={{ margin:0, fontWeight:800, fontSize:17, fontFamily:"'Playfair Display',serif", color:'#2C1810' }}>{quizData.title}</h5>
                        <span style={{ color:'#9A8080', fontSize:12 }}>{t('quiz.qShort','Q')} {qIdx+1}/{totalQ} · <span style={{ color:answered===totalQ?'#2D5F3F':'#9A8080' }}>{answered}/{totalQ} {t('quiz.answered','answered')}</span></span>
                      </div>
                      <div style={{ display:'flex', alignItems:'center', gap:8, padding:'8px 14px', borderRadius:10, border:`1.5px solid ${warn?BURG_D:'rgba(197,151,62,0.2)'}`, background:warn?'rgba(139,35,53,0.05)':'rgba(197,151,62,0.04)', fontWeight:800, fontSize:16, color:warn?BURG_D:'#2C1810' }}>
                        <i className="fa-solid fa-stopwatch" style={{ fontSize:14, color:warn?BURG_D:GOLD }} />
                        {fmtTime(timeLeft)}
                      </div>
                    </div>

                    {/* Question dots */}
                    <div style={{ display:'flex', gap:5, flexWrap:'wrap', marginBottom:16 }}>
                      {quizData.questions.map((_: any, i: number) => {
                        const isAns = answers.some(a => a.questionId === quizData.questions[i].id);
                        const isCur = i === qIdx;
                        return (
                          <button key={i} onClick={() => setQIdx(i)} style={{ width:32, height:32, borderRadius:7, border:'none', cursor:'pointer', fontSize:11, fontWeight:800, background:isCur?BURG:isAns?'rgba(45,95,63,0.1)':'rgba(0,0,0,0.05)', color:isCur?WHITE:isAns?'#2D5F3F':'#9A8080', outline:isCur?`2px solid ${BURG}`:'none', outlineOffset:2, transition:'all 0.15s' }}>{i+1}</button>
                        );
                      })}
                    </div>

                    {/* Question */}
                    <div style={{ background:'rgba(101,28,50,0.02)', borderRadius:12, padding:'18px 22px', border:'1px solid rgba(197,151,62,0.1)', marginBottom:18 }}>
                      <div style={{ display:'flex', justifyContent:'space-between', gap:12, marginBottom:14 }}>
                        <h6 style={{ margin:0, lineHeight:1.55, fontWeight:700, fontSize:15, color:'#2C1810' }}>{Q.text}</h6>
                        <span style={{ flexShrink:0, padding:'3px 10px', borderRadius:6, fontSize:11, fontWeight:800, background:`rgba(197,151,62,0.1)`, color:GOLD }}>{t('quiz.points', { n: Q.points, defaultValue: '{{n}} pts' })}</span>
                      </div>
                      {isMulti && <p style={{ color:'#9A8080', fontSize:12, margin:'0 0 12px', display:'flex', alignItems:'center', gap:5 }}><i className="fa-solid fa-circle-info" /> {t('quiz.selectAll','Select all that apply')}</p>}
                      {Q.options.slice().sort((a:any,b:any)=>a.orderIndex-b.orderIndex).map((opt:any) => {
                        const isSel = curAns.includes(opt.id);
                        return (
                          <div key={opt.id} onClick={() => toggleOpt(opt.id)} style={{ display:'flex', alignItems:'center', gap:12, padding:'11px 16px', marginBottom:7, borderRadius:10, border:`2px solid ${isSel?BURG:'rgba(0,0,0,0.08)'}`, background:isSel?'rgba(101,28,50,0.04)':'rgba(255,255,255,0.7)', cursor:'pointer', transition:'all 0.15s', userSelect:'none' }}>
                            <div style={{ width:20, height:20, borderRadius:isMulti?5:'50%', border:`2px solid ${isSel?BURG:'rgba(0,0,0,0.2)'}`, background:isSel?BURG:'transparent', flexShrink:0, display:'flex', alignItems:'center', justifyContent:'center' }}>
                              {isSel && <i className="fa-solid fa-check" style={{ fontSize:10, color:WHITE }} />}
                            </div>
                            <span style={{ fontSize:14, color:'#374151' }}>{opt.text}</span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Nav */}
                    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                      <button onClick={() => setQIdx(p => Math.max(0,p-1))} disabled={isFirst} style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'10px 20px', borderRadius:10, border:`1.5px solid rgba(101,28,50,0.18)`, background:'transparent', color:isFirst?'#c4b5b5':BURG, fontWeight:700, cursor:isFirst?'not-allowed':'pointer', fontSize:14 }}>
                        <i className="fa-solid fa-arrow-left" />{t('quiz.prev','Prev')}
                      </button>
                      {!isLast ? (
                        <button onClick={() => setQIdx(p=>p+1)} style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'10px 24px', borderRadius:10, border:'none', background:`linear-gradient(135deg,${GOLD},#A67825)`, color:WHITE, fontWeight:800, cursor:'pointer', fontSize:14, boxShadow:`0 4px 14px rgba(197,151,62,0.28)` }}>
                          {t('quiz.next','Next')} <i className="fa-solid fa-arrow-right" />
                        </button>
                      ) : (
                        <button onClick={finalSubmit} disabled={!allAns||submitting} style={{ display:'inline-flex', alignItems:'center', gap:6, padding:'10px 28px', borderRadius:10, border:'none', background:!allAns?'rgba(0,0,0,0.08)':`linear-gradient(135deg,${GOLD},#A67825)`, color:!allAns?'#9A8080':WHITE, fontWeight:800, cursor:!allAns?'not-allowed':'pointer', fontSize:14, boxShadow:allAns?`0 4px 14px rgba(197,151,62,0.28)`:'none', opacity:submitting?0.7:1 }} title={!allAns?t('quiz.answerAllTitle', { a: answered, t: totalQ, defaultValue: 'Answer all ({{a}}/{{t}})' }):t('quiz.submitTitle','Submit quiz')}>
                          {submitting?<div style={{ width:13,height:13,borderRadius:'50%',border:'2px solid rgba(255,255,255,0.4)',borderTopColor:WHITE,animation:'spin 0.8s linear infinite' }} />:<i className="fa-solid fa-paper-plane" />}
                          {t('quiz.submitQuiz','Submit Quiz')}
                        </button>
                      )}
                    </div>
                    {isLast && !allAns && (
                      <p style={{ textAlign:'end', fontSize:13, color:'#7A5200', fontWeight:600, marginTop:8, display:'flex', alignItems:'center', justifyContent:'flex-end', gap:6 }}>
                        <i className="fa-solid fa-circle-info" style={{ color:GOLD }} />{t('quizWarn.answerAllLeft', 'Answer all questions to submit ({{n}} left)', { n: totalQ-answered })}
                      </p>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ── Course finished → "get your certificate" popup ── */}
      {showCertModal && (
        <div onClick={() => setShowCertModal(false)} style={{ position:'fixed', inset:0, zIndex:99990, background:'rgba(20,7,14,0.72)', backdropFilter:'blur(6px)', WebkitBackdropFilter:'blur(6px)', display:'flex', alignItems:'center', justifyContent:'center', padding:'5vh 4vw' }}>
          <div onClick={e => e.stopPropagation()} style={{ width:'min(440px,94vw)', background:WHITE, borderRadius:20, padding:'34px 28px 24px', textAlign:'center', boxShadow:'0 30px 80px rgba(0,0,0,0.45)', position:'relative' }}>
            <button onClick={() => setShowCertModal(false)} aria-label={t('common.close', 'Close')} style={{ position:'absolute', top:14, insetInlineEnd:14, width:32, height:32, borderRadius:8, border:'none', background:'rgba(107,29,42,0.06)', color:BURG, cursor:'pointer' }}><i className="fa-solid fa-xmark" /></button>
            <div style={{ width:84, height:84, borderRadius:'50%', margin:'0 auto 18px', display:'flex', alignItems:'center', justifyContent:'center', background:'linear-gradient(135deg,#2D5F3F,#22C55E)', boxShadow:'0 12px 30px rgba(45,95,63,0.32)' }}>
              <i className="fa-solid fa-trophy" style={{ fontSize:38, color:WHITE }} />
            </div>
            <h3 style={{ fontFamily:"'Playfair Display',serif", fontSize:24, fontWeight:800, color:BURG_D, margin:'0 0 8px' }}>{certState === 'ready' ? t('courseWatch.certReadyTitle', 'Congratulations! 🎉') : t('courseWatch.lessonsCompleteTitle', 'Lessons complete! 🎉')}</h3>
            <p style={{ color:'#7A6060', fontSize:14, lineHeight:1.7, margin:'0 0 24px' }}>{certState === 'ready'
              ? t('courseWatch.certReadyText', "You've completed the course — your certificate is ready.")
              : certState === 'pending'
                ? t('courseWatch.certPendingPassText', 'You finished all the lessons. Now submit your assignment — your certificate is issued once the instructor gives it a mark of 70% or more.')
                : t('courseWatch.noCertificateText', 'You finished all the lessons of this course. This course does not include a certificate.')}</p>
            <button onClick={() => {
              setShowCertModal(false);
              if (certState === 'pending') setActiveTab('assignments');
              else if (certState === 'ready') navigate(routes.studentCertificates);
              else navigate(routes.studentCourses);
            }} style={{ display:'inline-flex', alignItems:'center', justifyContent:'center', gap:8, width:'100%', padding:'13px 30px', borderRadius:12, border:'none', cursor:'pointer', background:`linear-gradient(135deg,${GOLD},#A67825)`, color:WHITE, fontWeight:800, fontSize:15, boxShadow:'0 6px 20px rgba(197,151,62,0.3)' }}>
              <i className={certState === 'none' ? 'fa-solid fa-book-open' : 'fa-solid fa-award'} />
              {certState === 'pending' ? t('courseWatch.goToAssignments', 'Go to assignments')
                : certState === 'ready' ? t('courseWatch.getCertificate', 'Get Your Certificate')
                : t('courseWatch.backToMyCourses', 'Back to my courses')}
            </button>
            <button onClick={() => setShowCertModal(false)} style={{ marginTop:8, width:'100%', padding:'10px', borderRadius:10, border:'none', background:'transparent', color:'#9A8080', fontWeight:600, fontSize:13, cursor:'pointer' }}>{t('courseWatch.maybeLater', 'Maybe later')}</button>
          </div>
        </div>
      )}
    </div>
    </ContentShield>
  );
};

export default CourseWatch;
