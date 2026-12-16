/**
 * Questions for the chef. As soon as a live is announced, anyone who may watch it sends up to
 * three questions; the host (and staff) read them all beforehand to prepare the answers, then
 * tick each one off during the live. The server decides who sees and does what.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { extractApiError } from '../../services/api/error.utils';
import { LiveQuestion, liveService, QuestionsView } from '../../services/api/live.service';
import { serverNowMs } from './LiveParts';

interface Props {
  liveId: string;
  startAt: string;
  /** Inside the live room: tighter, and the host sees the questions still to answer first. */
  compact?: boolean;
  onCount?: (n: number) => void;
}

const LiveQuestions: React.FC<Props> = ({ liveId, startAt, compact = false, onCount }) => {
  const { t } = useTranslation();
  const [view, setView] = useState<QuestionsView | null>(null);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: number; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [toAnswer, setToAnswer] = useState(true);
  const [copied, setCopied] = useState(false);
  const started = serverNowMs() >= new Date(startAt).getTime();

  // The parent passes a new onCount on every render: keep it in a ref so loading does not
  // restart each time the count is reported (that looped requests without end).
  const onCountRef = useRef(onCount);
  onCountRef.current = onCount;
  const apply = useCallback((v: QuestionsView) => { setView(v); onCountRef.current?.(v.total); }, []);

  const load = useCallback(() => {
    liveService.questions(liveId).then(apply).catch((e) => setErr(extractApiError(e)));
  }, [liveId, apply]);
  useEffect(() => { load(); }, [load]);
  // The host's list fills up while the page is open.
  useEffect(() => {
    if (!view?.canSeeAll) return undefined;
    const tmr = window.setInterval(load, 30000);
    return () => window.clearInterval(tmr);
  }, [view?.canSeeAll, load]);

  const run = async (fn: () => Promise<QuestionsView>) => {
    setBusy(true); setErr('');
    try { apply(await fn()); return true; }
    catch (e) { setErr(extractApiError(e)); return false; }
    finally { setBusy(false); }
  };

  if (!view) return err ? <p className="lv-q__err" role="alert">{err}</p> : null;

  const mine = view.questions.filter((q) => q.isMine);
  const left = view.maxPerPerson - mine.length;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    if (await run(() => liveService.ask(liveId, text))) setDraft('');
  };

  const copyAll = async () => {
    const lines = view.questions.map((q, i) => `${i + 1}. ${q.text} (${q.name})${q.answered ? ' ✓' : ''}`).join('\n');
    try { await navigator.clipboard.writeText(lines); setCopied(true); window.setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  };

  // ── host and staff: every question, to prepare and tick off ─────────────────
  if (view.canSeeAll) {
    const open = view.questions.filter((q) => !q.answered).length;
    const shown = toAnswer ? view.questions.filter((q) => !q.answered) : view.questions;
    return (
      <section className={`lv-q${compact ? ' lv-q--compact' : ''}`}>
        <div className="lv-q__head">
          <h4>{t('lives.q.hostTitle', 'Questions sent before the live')}</h4>
          <span className="lv-q__count">
            {t('lives.q.counts', { open, total: view.total, defaultValue: '{{open}} to answer · {{total}} in all' })}
          </span>
        </div>
        {view.total > 0 && (
          <div className="lv-q__tools">
            <button type="button" className={`lv-q__chip${toAnswer ? ' is-on' : ''}`} onClick={() => setToAnswer(true)}>{t('lives.q.toAnswer', 'To answer')}</button>
            <button type="button" className={`lv-q__chip${!toAnswer ? ' is-on' : ''}`} onClick={() => setToAnswer(false)}>{t('lives.q.all', 'All')}</button>
            <button type="button" className="lv-q__chip" onClick={copyAll}>{copied ? t('lives.q.copied', 'Copied') : t('lives.q.copy', 'Copy the list')}</button>
          </div>
        )}
        {err && <p className="lv-q__err" role="alert">{err}</p>}
        {view.total === 0 ? (
          <p className="lv-q__empty">{t('lives.q.noneYet', 'No question yet. Members can send theirs from the lives page as soon as the live is announced.')}</p>
        ) : shown.length === 0 ? (
          <p className="lv-q__empty">{t('lives.q.allAnswered', 'Every question is answered.')}</p>
        ) : (
          <ol className="lv-q__list">
            {shown.map((q: LiveQuestion) => (
              <li key={q.id} className={q.answered ? 'is-done' : ''}>
                <div className="lv-q__text">
                  <b>{q.name}</b>
                  <p>{q.text}</p>
                </div>
                <div className="lv-q__acts">
                  <label className="lv-q__done">
                    <input type="checkbox" checked={q.answered} disabled={busy}
                           onChange={(e) => run(() => liveService.markAnswered(liveId, q.id, e.target.checked))} />
                    {t('lives.q.answered', 'Answered')}
                  </label>
                  <button type="button" className="lv-q__del" disabled={busy}
                          onClick={() => { if (window.confirm(t('lives.q.deleteConfirm', 'Delete this question?'))) run(() => liveService.deleteQuestion(liveId, q.id)); }}>
                    {t('lives.q.delete', 'Delete')}
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    );
  }

  // ── members: send up to three questions, edit them until the start ─────────
  if (!view.canAsk && mine.length === 0) return null;
  return (
    <section className={`lv-q${compact ? ' lv-q--compact' : ''}`}>
      <div className="lv-q__head">
        <h4>{t('lives.q.askTitle', 'Ask the chef before the live')}</h4>
      </div>
      <p className="lv-q__hint">{t('lives.q.askHint', 'The chef reads every question before the live to prepare the answers. Be precise: your recipe, what went wrong, a photo description…')}</p>
      {err && <p className="lv-q__err" role="alert">{err}</p>}
      {mine.length > 0 && (
        <ol className="lv-q__list">
          {mine.map((q) => (
            <li key={q.id} className={q.answered ? 'is-done' : ''}>
              {editing?.id === q.id ? (
                <form className="lv-q__form" onSubmit={async (e) => {
                  e.preventDefault();
                  if (await run(() => liveService.editQuestion(liveId, q.id, editing.text))) setEditing(null);
                }}>
                  <textarea value={editing.text} maxLength={view.maxLength} rows={3}
                            onChange={(e) => setEditing({ id: q.id, text: e.target.value })} aria-label={t('lives.q.yourQuestion', 'Your question')} />
                  <div className="lv-q__row">
                    <button type="submit" className="lv-btn lv-btn--gold" disabled={busy || !editing.text.trim()}>{t('lives.q.save', 'Save')}</button>
                    <button type="button" className="lv-btn lv-btn--line" onClick={() => setEditing(null)}>{t('lives.q.cancel', 'Cancel')}</button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="lv-q__text">
                    <p>{q.text}</p>
                    {q.answered && <span className="lv-q__tag">{t('lives.q.answeredTag', 'Answered by the chef')}</span>}
                  </div>
                  {!started && (
                    <div className="lv-q__acts">
                      <button type="button" className="lv-q__del" onClick={() => setEditing({ id: q.id, text: q.text })}>{t('lives.q.edit', 'Edit')}</button>
                      <button type="button" className="lv-q__del" disabled={busy}
                              onClick={() => { if (window.confirm(t('lives.q.deleteConfirm', 'Delete this question?'))) run(() => liveService.deleteQuestion(liveId, q.id)); }}>
                        {t('lives.q.delete', 'Delete')}
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ol>
      )}
      {view.canAsk && left > 0 && (
        <form className="lv-q__form" onSubmit={send}>
          <textarea value={draft} maxLength={view.maxLength} rows={compact ? 2 : 3} onChange={(e) => setDraft(e.target.value)}
                    placeholder={t('lives.q.placeholder', 'Your question for the chef…')} aria-label={t('lives.q.yourQuestion', 'Your question')} />
          <div className="lv-q__row">
            <span className="lv-q__left">{t('lives.q.left', { count: left, defaultValue: '{{count}} question(s) left' })}</span>
            <button type="submit" className="lv-btn lv-btn--gold" disabled={busy || !draft.trim()}>{t('lives.q.send', 'Send my question')}</button>
          </div>
        </form>
      )}
      {view.canAsk && left <= 0 && <p className="lv-q__hint">{t('lives.q.max', 'You sent your three questions. You can still edit them until the live starts.')}</p>}
    </section>
  );
};

export default LiveQuestions;
