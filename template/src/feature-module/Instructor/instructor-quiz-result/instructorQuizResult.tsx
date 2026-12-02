import React, { useEffect, useState } from 'react';
import LuxuryDashboardLayout from '../../../components/LuxuryDashboardLayout';
import { Select, Modal, InputNumber, Input, App } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { quizService } from '../../../services/api/quiz.service';
import { Quiz, QuizAttempt, QuizExtraAttempt } from '../../../services/api/types';

const InstructorQuizResult: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const urlQuizId = searchParams.get('quizId');

  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loadingQuizzes, setLoadingQuizzes] = useState(true);
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(urlQuizId);
  const [selectedQuiz, setSelectedQuiz] = useState<Quiz | null>(null);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [loadingAttempts, setLoadingAttempts] = useState(false);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const { message } = App.useApp();
  // Extra attempts for a student whose attempts are used up
  const [extras, setExtras] = useState<QuizExtraAttempt[]>([]);
  const [grantFor, setGrantFor] = useState<QuizAttempt | null>(null);
  const [grantCount, setGrantCount] = useState(1);
  const [grantReason, setGrantReason] = useState('');
  const [granting, setGranting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const fetchQuizzes = async () => {
      try {
        const response = await quizService.getMyQuizzes(0, 100);
        const list = response.content || [];
        setQuizzes(list);
        // Auto-select from URL param
        if (urlQuizId && list.some((q: Quiz) => q.id === urlQuizId)) {
          setSelectedQuizId(urlQuizId);
        }
      } catch {
        setQuizzes([]);
      } finally {
        setLoadingQuizzes(false);
      }
    };
    fetchQuizzes();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedQuizId) return;
    const quiz = quizzes.find((q) => q.id === selectedQuizId) || null;
    setSelectedQuiz(quiz);

    const fetchAttempts = async () => {
      setLoadingAttempts(true);
      try {
        const response = await quizService.getQuizAttempts(selectedQuizId, 0, 50);
        setAttempts(response.content || []);
        setTotalAttempts(response.totalElements || 0);
        quizService.listExtraAttempts(selectedQuizId).then(setExtras).catch(() => setExtras([]));
      } catch {
        setAttempts([]);
        setTotalAttempts(0);
      } finally {
        setLoadingAttempts(false);
      }
    };
    fetchAttempts();
  }, [selectedQuizId, quizzes, reloadKey]);

  // The newest row of each student carries their attempt count and the "give another attempt" button.
  const newestRowOf = new Set<string>();
  const seenStudents = new Set<string>();
  attempts.forEach((a) => {
    const key = a.studentId || a.studentEmail || a.id;
    if (!seenStudents.has(key)) { seenStudents.add(key); newestRowOf.add(a.id); }
  });

  const openGrant = (a: QuizAttempt) => { setGrantFor(a); setGrantCount(1); setGrantReason(''); };
  const submitGrant = async () => {
    if (!grantFor?.studentId || !selectedQuizId) return;
    if (grantReason.trim().length < 5) { message.warning(t('instructor.quiz.extra.reasonNeeded', 'Please write the reason (at least 5 characters).')); return; }
    setGranting(true);
    try {
      await quizService.grantExtraAttempts(selectedQuizId, grantFor.studentId, grantCount, grantReason.trim());
      message.success(t('instructor.quiz.extra.done', '{{name}} can take the quiz again. They have been notified.', { name: grantFor.studentName ?? '' }));
      setGrantFor(null);
      setReloadKey((k) => k + 1);
    } catch (e: any) {
      message.error(e?.response?.data?.message || e?.message || t('common.error', 'Something went wrong'));
    } finally {
      setGranting(false);
    }
  };

  const avgScore = attempts.length > 0
    ? Math.round(attempts.reduce((sum, a) => sum + (a.percentage || 0), 0) / attempts.length)
    : 0;
  const passCount = attempts.filter((a) => a.passed).length;
  const passRate = attempts.length > 0 ? Math.round((passCount / attempts.length) * 100) : 0;

  const statCards = [
    { label: t('instructor.quiz.totalAttempts', 'Total Attempts'), value: totalAttempts, icon: 'isax-people', color: 'var(--lx-primary)', bg: 'rgba(101, 28, 50, 0.06)' },
    { label: t('instructor.quiz.averageScore', 'Average Score'), value: `${avgScore}%`, icon: 'isax-chart', color: '#C5912C', bg: 'rgba(197, 145, 44, 0.08)' },
    { label: t('instructor.quiz.passRate', 'Pass Rate'), value: `${passRate}%`, icon: 'isax-tick-circle', color: '#855A0E', bg: 'rgba(197, 145, 44, 0.08)' },
  ];

  return (
    <LuxuryDashboardLayout>
      {/* Header */}
      <div className="lx-section-header" style={{ marginBottom: 24 }}>
        <h5 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: 'var(--lx-text)' }}>{t('instructor.quiz.quizResults', 'Quiz Results')}</h5>
      </div>

      {/* Quiz Selector */}
      <div className="lx-card" style={{ marginBottom: 20 }}>
        <div className="lx-card-body">
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--lx-text-mid)', marginBottom: 8 }}>
            {t('instructor.quiz.selectQuiz', 'Select Quiz')} <span style={{ color: '#651C32' }}>*</span>
          </label>
          {loadingQuizzes ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--lx-text-muted)', fontSize: 14 }}>
              <div style={{ width: 16, height: 16, borderRadius: '50%', border: '2px solid var(--lx-primary)', borderTopColor: 'transparent', animation: 'spin 1s linear infinite' }} />
              {t('instructor.quiz.loadingQuizzes', 'Loading quizzes...')}
            </div>
          ) : (
            <Select
              showSearch
              allowClear
              style={{ width: '100%' }}
              placeholder={t('instructor.quiz.searchSelectQuiz', 'Search and select a quiz to view results...')}
              value={selectedQuizId ?? undefined}
              onChange={(value) => {
                setSelectedQuizId(value ?? null);
                if (!value) { setSelectedQuiz(null); setAttempts([]); setTotalAttempts(0); }
              }}
              filterOption={(input, option) =>
                ((option?.label as string) || '').toLowerCase().includes(input.toLowerCase())
              }
              options={quizzes.map((q) => ({ label: q.title, value: q.id }))}
              optionFilterProp="label"
              notFoundContent={t('instructor.quiz.noQuizzesFound', 'No quizzes found')}
            />
          )}
          {quizzes.length === 0 && !loadingQuizzes && (
            <p style={{ margin: '8px 0 0', fontSize: 13, color: '#C5912C', display: 'flex', alignItems: 'center', gap: 4 }}>
              <i className="isax isax-info-circle" /> {t('instructor.quiz.noQuizzesYetCreate', 'You have no quizzes yet. Create a quiz first.')}
            </p>
          )}
        </div>
      </div>

      {/* Selected Quiz Info */}
      {selectedQuiz && (
        <>
          <div style={{
            padding: '18px 24px', marginBottom: 20, borderRadius: 'var(--lx-radius)',
            background: 'rgba(255,255,255,0.55)', backdropFilter: 'blur(16px)',
            border: '1px solid rgba(101, 28, 50, 0.06)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{
                width: 48, height: 48, borderRadius: 'var(--lx-radius-sm)',
                background: 'rgba(101, 28, 50, 0.06)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <i className="isax isax-message-question" style={{ fontSize: 24, color: 'var(--lx-primary)' }} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                  <h5 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--lx-text)' }}>{selectedQuiz.title}</h5>
                  <span className={`lx-badge ${selectedQuiz.status === 'PUBLISHED' ? 'badge-success' : 'badge-warning'}`}>
                    {selectedQuiz.status === 'PUBLISHED' ? t('enums.quizStatus.PUBLISHED', 'Published')
                      : selectedQuiz.status === 'DRAFT' ? t('enums.quizStatus.DRAFT', 'Draft')
                      : selectedQuiz.status}
                  </span>
                </div>
                {selectedQuiz.description && (
                  <p style={{ margin: '0 0 6px', fontSize: 13, color: 'var(--lx-text-muted)' }}>{selectedQuiz.description}</p>
                )}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
                  <span style={{ fontSize: 13, color: 'var(--lx-text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <i className="isax isax-message-question" style={{ color: 'var(--lx-primary)' }} /> {selectedQuiz.questionCount} {t('instructor.quiz.questions', 'Questions')}
                  </span>
                  <span style={{ fontSize: 13, color: 'var(--lx-text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <i className="isax isax-clock" style={{ color: '#C5912C' }} /> {selectedQuiz.duration} {t('instructor.quiz.minutes', 'Minutes')}
                  </span>
                  <span style={{ fontSize: 13, color: 'var(--lx-text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <i className="isax isax-star" style={{ color: '#C5912C' }} /> {selectedQuiz.totalPoints} {t('instructor.quiz.pts', 'Points')}
                  </span>
                  <span style={{ fontSize: 13, color: 'var(--lx-text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <i className="isax isax-chart" style={{ color: '#855A0E' }} /> {t('instructor.quiz.pass', 'Pass')}: {selectedQuiz.passingScore}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Stats */}
          {!loadingAttempts && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 20 }}>
              {statCards.map((card) => (
                <div key={card.label} className="lx-stat-card" style={{ background: card.bg }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div>
                      <p style={{ margin: 0, fontSize: 12, color: 'var(--lx-text-muted)', fontWeight: 500 }}>{card.label}</p>
                      <h4 style={{ margin: '4px 0 0', fontSize: 24, fontWeight: 700, color: card.color }}>{card.value}</h4>
                    </div>
                    <div style={{
                      width: 44, height: 44, borderRadius: 'var(--lx-radius-sm)',
                      background: `${card.color}12`, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <i className={`isax ${card.icon}`} style={{ fontSize: 22, color: card.color }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Attempts Table */}
          <div className="lx-card">
            <div className="lx-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h6 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--lx-text)' }}>{t('instructor.quiz.studentAttempts', 'Student Attempts')}</h6>
              {!loadingAttempts && (
                <span style={{ fontSize: 13, color: 'var(--lx-text-muted)' }}>{attempts.length} {t('instructor.quiz.records', 'records')}</span>
              )}
            </div>
            <div className="lx-card-body" style={{ padding: 0 }}>
              {loadingAttempts ? (
                <div style={{ textAlign: 'center', padding: '48px 0' }}>
                  <div style={{ width: 32, height: 32, borderRadius: '50%', border: '3px solid var(--lx-primary)', borderTopColor: 'transparent', animation: 'spin 1s linear infinite', margin: '0 auto 12px' }} />
                  <p style={{ margin: 0, fontSize: 14, color: 'var(--lx-text-muted)' }}>{t('instructor.quiz.loadingResults', 'Loading results...')}</p>
                </div>
              ) : attempts.length === 0 ? (
                <div className="lx-empty-state">
                  <span className="empty-icon" style={{ background: 'rgba(101, 28, 50, 0.06)' }}>
                    <i className="isax isax-message-question" style={{ fontSize: 28, color: 'var(--lx-primary)' }} />
                  </span>
                  <h6 style={{ fontWeight: 600, color: 'var(--lx-text)' }}>{t('instructor.quiz.noAttempts', 'No attempts yet')}</h6>
                  <p>{t('instructor.quiz.noAttemptsSubtitle', 'No students have attempted this quiz yet.')}</p>
                </div>
              ) : (
                <div className="lx-table-scroll">
                  <table className="lx-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>{t('instructor.students.student', 'Student')}</th>
                        <th>{t('instructor.quiz.score', 'Score')}</th>
                        <th>{t('instructor.quiz.percentage', 'Percentage')}</th>
                        <th>{t('common.result', 'Result')}</th>
                        <th>{t('instructor.quiz.submittedAt', 'Submitted At')}</th>
                        <th>{t('instructor.quiz.extra.attemptsCol', 'Attempts')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attempts.map((attempt, index) => (
                        <tr key={attempt.id}>
                          <td style={{ color: 'var(--lx-text-muted)', fontSize: 13 }}>{index + 1}</td>
                          <td>
                            <div>
                              <span style={{ fontWeight: 500, fontSize: 13, display: 'block' }}>
                                {attempt.studentName ?? '—'}
                              </span>
                              {attempt.studentEmail && (
                                <span style={{ fontSize: 12, color: 'var(--lx-text-muted)' }}>{attempt.studentEmail}</span>
                              )}
                            </div>
                          </td>
                          <td>
                            <span style={{ fontWeight: 600, fontSize: 13 }}>
                              {attempt.score} / {attempt.totalPoints}
                            </span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <div style={{
                                flex: 1, minWidth: 60, height: 6, borderRadius: 3,
                                background: 'rgba(101, 28, 50, 0.06)', overflow: 'hidden',
                              }}>
                                <div style={{
                                  height: '100%', borderRadius: 3,
                                  width: `${attempt.percentage}%`,
                                  background: attempt.percentage >= selectedQuiz.passingScore ? '#855A0E' : '#651C32',
                                  transition: 'width 0.3s ease',
                                }} />
                              </div>
                              <span style={{ fontSize: 13, fontWeight: 500, minWidth: 36 }}>{attempt.percentage}%</span>
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                              <span className={`lx-badge ${attempt.passed ? 'badge-success' : 'badge-danger'}`}>
                                {attempt.passed ? t('instructor.quiz.passed', 'Passed') : t('instructor.quiz.failed', 'Failed')}
                              </span>
                              {attempt.violated && (
                                <span className="lx-badge badge-warning" style={{ fontSize: 12 }}>{t('instructor.quiz.violated', 'Violated')}</span>
                              )}
                            </div>
                          </td>
                          <td style={{ color: 'var(--lx-text-muted)', fontSize: 13 }}>
                            {(attempt.submittedAt ?? attempt.completedAt)
                              ? new Date((attempt.submittedAt ?? attempt.completedAt)!).toLocaleString()
                              : '—'}
                          </td>
                          <td>
                            {newestRowOf.has(attempt.id) && attempt.allowedAttempts != null && (
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                                <span style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap' }}>
                                  {t('instructor.quiz.extra.usedOf', '{{used}} of {{allowed}} used', { used: attempt.usedAttempts ?? 0, allowed: attempt.allowedAttempts })}
                                </span>
                                {(attempt.usedAttempts ?? 0) >= attempt.allowedAttempts && attempt.studentId && (
                                  <button type="button" onClick={() => openGrant(attempt)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 999, border: '1px solid rgba(101, 28, 50, 0.3)', background: '#fff', color: '#651C32', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap', cursor: 'pointer' }}>
                                    <i className="isax isax-refresh" />
                                    {t('instructor.quiz.extra.give', 'Give another attempt')}
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Extra attempts already given, with the reasons */}
          {extras.length > 0 && (
            <div className="lx-card" style={{ marginTop: 20 }}>
              <div className="lx-card-header">
                <h6 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--lx-text)' }}>{t('instructor.quiz.extra.historyTitle', 'Extra attempts given')}</h6>
              </div>
              <div className="lx-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {extras.map((e) => (
                  <div key={e.id} style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(101, 28, 50, 0.04)', border: '1px solid rgba(101, 28, 50, 0.08)' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'baseline', fontSize: 13 }}>
                      <b>{e.studentName}</b>
                      <span className="lx-badge badge-warning" dir="ltr">+{e.attempts}</span>
                      <span style={{ color: 'var(--lx-text-muted)', fontSize: 12 }}>
                        {e.grantedBy ? t('instructor.quiz.extra.by', 'by {{name}}', { name: e.grantedBy }) + ' · ' : ''}{new Date(e.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p dir="auto" style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--lx-text-mid)', whiteSpace: 'pre-wrap' }}>{e.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <Modal
        open={!!grantFor}
        title={t('instructor.quiz.extra.modalTitle', 'Give {{name}} another attempt', { name: grantFor?.studentName ?? '' })}
        onCancel={() => setGrantFor(null)}
        onOk={submitGrant}
        okText={t('instructor.quiz.extra.confirm', 'Give the attempt')}
        cancelText={t('common.cancel', 'Cancel')}
        confirmLoading={granting}
        okButtonProps={{ disabled: grantReason.trim().length < 5 }}
        destroyOnClose
      >
        <p style={{ fontSize: 13, color: 'var(--lx-text-muted)', marginTop: 0 }}>
          {t('instructor.quiz.extra.explain', 'They have used all their attempts. The new attempt is only for them, and they will get a notification.')}
        </p>
        <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{t('instructor.quiz.extra.howMany', 'How many attempts?')}</label>
        <InputNumber min={1} max={5} value={grantCount} onChange={(v) => setGrantCount(Math.min(5, Math.max(1, Number(v) || 1)))} style={{ marginBottom: 14 }} />
        <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>
          {t('instructor.quiz.extra.reason', 'Reason')} <span style={{ color: '#651C32' }}>*</span>
        </label>
        <Input.TextArea
          rows={3}
          maxLength={500}
          showCount
          dir="auto"
          value={grantReason}
          onChange={(e) => setGrantReason(e.target.value)}
          placeholder={t('instructor.quiz.extra.reasonPlaceholder', 'For example: the connection cut during the quiz')}
        />
      </Modal>

      {/* Placeholder */}
      {!selectedQuiz && !loadingQuizzes && quizzes.length > 0 && (
        <div className="lx-card">
          <div className="lx-empty-state">
            <span className="empty-icon" style={{ background: 'rgba(101, 28, 50, 0.06)' }}>
              <i className="isax isax-message-question" style={{ fontSize: 28, color: 'var(--lx-primary)' }} />
            </span>
            <h6 style={{ fontWeight: 600, color: 'var(--lx-text)' }}>{t('instructor.quiz.selectQuizToView', 'Select a quiz above to view its results')}</h6>
            <p>{t('instructor.quiz.chooseFromQuizzes', 'Choose from your {{count}} available quiz(zes)', { count: quizzes.length })}</p>
          </div>
        </div>
      )}
    </LuxuryDashboardLayout>
  );
};

export default InstructorQuizResult;
