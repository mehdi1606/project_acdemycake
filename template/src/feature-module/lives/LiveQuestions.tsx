/**
 * Questions for the chef. As soon as a live is announced, anyone who may watch it sends up to
 * three questions; the host (and staff) read them all beforehand to prepare the answers, then
 * tick each one off during the live. The server decides who sees and does what.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createPortal } from 'react-dom';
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

/** Phone photos are large: shrink to 1600px JPEG before sending (falls back to the file itself). */
async function shrinkPhoto(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const out = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.85));
    return out ?? file;
  } catch { return file; }
}

/** Thumbnails of a question's photos; a tap opens the photo big. */
const Thumbs: React.FC<{ images?: string[]; onOpen: (u: string) => void; onRemove?: (u: string) => void }> = ({ images, onOpen, onRemove }) => {
  const { t } = useTranslation();
  if (!images || images.length === 0) return null;
  return (
    <div className="lv-q__pics">
      {images.map((u, i) => (
        <span key={u} className="lv-q__pic">
          <button type="button" onClick={() => onOpen(u)} aria-label={t('lives.q.openPhoto', { n: i + 1, defaultValue: 'Open photo {{n}}' })}>
            <img src={u} alt="" loading="lazy" />
          </button>
          {onRemove && (
            <button type="button" className="lv-q__pic-x" onClick={() => onRemove(u)} aria-label={t('lives.q.removePhoto', 'Remove this photo')}>×</button>
          )}
        </span>
      ))}
    </div>
  );
};

/** "Add a photo" button: uploads right away and hands back the address. */
const AddPhoto: React.FC<{ liveId: string; count: number; max: number; onAdded: (u: string) => void; onError: (m: string) => void }> = ({ liveId, count, max, onAdded, onError }) => {
  const { t } = useTranslation();
  const [up, setUp] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  if (count >= max) return null;
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, max - count);
    e.target.value = '';
    if (!files.length) return;
    setUp(true);
    try {
      for (const f of files) onAdded(await liveService.uploadQuestionPhoto(liveId, await shrinkPhoto(f)));
    } catch (er) { onError(extractApiError(er)); }
    finally { setUp(false); }
  };
  return (
    <>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/*" multiple hidden onChange={pick} />
      <button type="button" className="lv-q__add" disabled={up} onClick={() => input.current?.click()}>
        <i className="isax isax-gallery-add" aria-hidden="true" />
        {up ? t('lives.q.uploading', 'Adding the photo…') : t('lives.q.addPhoto', { count, max, defaultValue: 'Add a photo ({{count}}/{{max}})' })}
      </button>
    </>
  );
};

const LiveQuestions: React.FC<Props> = ({ liveId, startAt, compact = false, onCount }) => {
  const { t } = useTranslation();
  const [view, setView] = useState<QuestionsView | null>(null);
  const [draft, setDraft] = useState('');
  const [draftPics, setDraftPics] = useState<string[]>([]);
  const [editing, setEditing] = useState<{ id: number; text: string; images: string[] } | null>(null);
  const [big, setBig] = useState<string | null>(null);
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

  // Escape closes the big photo.
  useEffect(() => {
    if (!big) return undefined;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setBig(null); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [big]);

  if (!view) return err ? <p className="lv-q__err" role="alert">{err}</p> : null;

  const maxPics = view.maxImages ?? 0;
  const viewer = big && createPortal(
    <div className="lv-q__big" role="dialog" aria-modal="true" aria-label={t('lives.q.photo', 'Photo')} onClick={() => setBig(null)}>
      <img src={big} alt="" />
      <button type="button" className="lv-q__big-x" onClick={() => setBig(null)} aria-label={t('lives.q.close', 'Close')}>×</button>
    </div>,
    document.body,
  );

  const mine = view.questions.filter((q) => q.isMine);
  const left = view.maxPerPerson - mine.length;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    if (await run(() => liveService.ask(liveId, text, draftPics))) { setDraft(''); setDraftPics([]); }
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
                  <Thumbs images={q.images} onOpen={setBig} />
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
        {viewer}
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
                  if (await run(() => liveService.editQuestion(liveId, q.id, editing.text, editing.images))) setEditing(null);
                }}>
                  <textarea value={editing.text} maxLength={view.maxLength} rows={3}
                            onChange={(e) => setEditing({ ...editing, text: e.target.value })} aria-label={t('lives.q.yourQuestion', 'Your question')} />
                  <Thumbs images={editing.images} onOpen={setBig}
                          onRemove={(u) => setEditing((ed) => ed && { ...ed, images: ed.images.filter((x) => x !== u) })} />
                  {maxPics > 0 && (
                    <AddPhoto liveId={liveId} count={editing.images.length} max={maxPics} onError={setErr}
                              onAdded={(u) => setEditing((ed) => ed && { ...ed, images: [...ed.images, u] })} />
                  )}
                  <div className="lv-q__row">
                    <button type="submit" className="lv-btn lv-btn--gold" disabled={busy || !editing.text.trim()}>{t('lives.q.save', 'Save')}</button>
                    <button type="button" className="lv-btn lv-btn--line" onClick={() => setEditing(null)}>{t('lives.q.cancel', 'Cancel')}</button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="lv-q__text">
                    <p>{q.text}</p>
                    <Thumbs images={q.images} onOpen={setBig} />
                    {q.answered && <span className="lv-q__tag">{t('lives.q.answeredTag', 'Answered by the chef')}</span>}
                  </div>
                  {!started && (
                    <div className="lv-q__acts">
                      <button type="button" className="lv-q__del" onClick={() => setEditing({ id: q.id, text: q.text, images: q.images ?? [] })}>{t('lives.q.edit', 'Edit')}</button>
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
          <Thumbs images={draftPics} onOpen={setBig} onRemove={(u) => setDraftPics((p) => p.filter((x) => x !== u))} />
          {maxPics > 0 && (
            <AddPhoto liveId={liveId} count={draftPics.length} max={maxPics} onError={setErr}
                      onAdded={(u) => setDraftPics((p) => [...p, u])} />
          )}
          <div className="lv-q__row">
            <span className="lv-q__left">{t('lives.q.left', { count: left, defaultValue: '{{count}} question(s) left' })}</span>
            <button type="submit" className="lv-btn lv-btn--gold" disabled={busy || !draft.trim()}>{t('lives.q.send', 'Send my question')}</button>
          </div>
        </form>
      )}
      {view.canAsk && left <= 0 && <p className="lv-q__hint">{t('lives.q.max', 'You sent your three questions. You can still edit them until the live starts.')}</p>}
      {viewer}
    </section>
  );
};

export default LiveQuestions;
