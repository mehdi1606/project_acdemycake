/**
 * A course's own discussion: comments and questions that only people who have the course can
 * read and write (plus its instructor and the admins). Shown as a tab on the course page and
 * under the video in the lesson player, where a new comment is linked to the lesson being watched.
 *
 * Same look and behaviour as the community comments: one level of replies (the person you answer
 * is tagged for you), @ tagging, edit and delete your own comment. The course's instructor and
 * admins can also pin a comment to the top and remove any comment.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { App, Spin } from 'antd';
import { useAppSelector } from '../../core/redux/hooks';
import { getImageUrl } from '../../environment';
import { CommentMention } from '../../services/api/types';
import { courseCommentService, CourseComment, CourseCommentsPage } from '../../services/api/courseComment.service';
import MemberLink from '../MemberLink';
import MemberBadgeAvatar from '../MemberBadgeAvatar';
import MentionInput, { mentionIdsIn } from '../community/MentionInput';
import { CommentText, commentDir } from '../community/CommentList';
import '../community/comments.css';
import './courseComments.css';

interface Props {
  courseId: string;
  /** 'page': a tab of the course page. 'player': under the video, linked to the current lesson. */
  variant?: 'page' | 'player';
  /** The lesson being watched (player only). */
  lessonId?: string | null;
  /** Lesson titles in the member's language, by lesson id, for the "about lesson" chip. */
  lessonTitles?: Record<string, string>;
  /** Tells the parent how many comments the course has (for a tab badge). */
  onCount?: (n: number) => void;
}

const PAGE_SIZE = 10;

function timeAgo(iso: string | undefined | null, t: (k: string, o?: any) => any, lang: string): string {
  if (!iso) return t('comments.now', 'now');
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return t('comments.now', 'now');
  if (s < 3600) return t('comments.min', { count: Math.floor(s / 60), defaultValue: '{{count}} min' });
  if (s < 86400) return t('comments.hour', { count: Math.floor(s / 3600), defaultValue: '{{count}} h' });
  if (s < 604800) return t('comments.day', { count: Math.floor(s / 86400), defaultValue: '{{count}} d' });
  return new Date(iso).toLocaleDateString(lang, { day: 'numeric', month: 'short' });
}

const CourseComments: React.FC<Props> = ({ courseId, variant = 'page', lessonId, lessonTitles, onCount }) => {
  const { t, i18n } = useTranslation();
  const { message, modal } = App.useApp();
  const location = useLocation();
  const { isAuthenticated, user: me } = useAppSelector((s) => s.auth);
  const inPlayer = variant === 'player';

  const [data, setData] = useState<CourseCommentsPage | null>(null);
  const [threads, setThreads] = useState<CourseComment[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Player: only this lesson's comments, or the whole course. */
  const [onlyLesson, setOnlyLesson] = useState(inPlayer);

  const [draft, setDraft] = useState('');
  const [draftMentions, setDraftMentions] = useState<CommentMention[]>([]);
  const [replyTo, setReplyTo] = useState<{ threadId: string; text: string; mentions: CommentMention[] } | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string; mentions: CommentMention[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const scrolledTo = useRef<string | null>(null);

  const filterLesson = inPlayer && onlyLesson && lessonId ? lessonId : null;

  const load = useCallback(async (p: number) => {
    if (!isAuthenticated) return;
    p === 0 ? setLoading(true) : setLoadingMore(true);
    setFailed(false);
    try {
      const res = await courseCommentService.list(courseId, { lessonId: filterLesson, page: p, size: PAGE_SIZE });
      setData(res);
      const list = res.threads?.content ?? [];
      setThreads((prev) => (p === 0 ? list : [...prev, ...list.filter((c) => !prev.some((x) => x.id === c.id))]));
      setHasMore(!!res.threads && !res.threads.last);
      setPage(p);
      onCount?.(res.totalCount);
    } catch {
      if (p === 0) setFailed(true);
    } finally {
      setLoading(false); setLoadingMore(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, filterLesson, isAuthenticated]);

  useEffect(() => { load(0); }, [load]);

  // A notification link (?comment=…) opens the course page on the comment and highlights it.
  useEffect(() => {
    const wanted = new URLSearchParams(location.search).get('comment');
    if (!wanted || scrolledTo.current === wanted || threads.length === 0) return;
    const el = document.getElementById(`course-comment-${wanted}`);
    if (!el) return;
    scrolledTo.current = wanted;
    setTarget(wanted);
    window.setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
  }, [threads, location.search]);

  const setCount = (delta: number) => {
    setData((d) => {
      if (!d) return d;
      const n = Math.max(0, d.totalCount + delta);
      onCount?.(n);
      return { ...d, totalCount: n };
    });
  };

  // apply a change to a comment wherever it is (top level or inside a thread)
  const patch = (id: string, fn: (c: CourseComment) => CourseComment | null) =>
    setThreads((prev) => prev.flatMap((c) => {
      if (c.id === id) { const n = fn(c); return n ? [n] : []; }
      if (!c.replies?.length) return [c];
      return [{ ...c, replies: c.replies.flatMap((r) => { if (r.id !== id) return [r]; const n = fn(r); return n ? [n] : []; }) }];
    }));

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      const created = await courseCommentService.create(courseId, text, {
        lessonId: inPlayer ? lessonId : null,
        mentionIds: mentionIdsIn(text, draftMentions),
      });
      // a new comment goes right after the pinned ones
      setThreads((prev) => {
        const pinned = prev.filter((c) => c.isPinned);
        return [...pinned, { ...created, replies: [] }, ...prev.filter((c) => !c.isPinned)];
      });
      setCount(1);
      setDraft(''); setDraftMentions([]);
    } catch {
      message.error(t('courseComments.sendError', 'Your comment could not be sent. Please try again.'));
    } finally { setBusy(false); }
  };

  const startReply = (thread: CourseComment, to: CourseComment) => {
    setEditing(null);
    const own = to.userId === me?.id;
    setReplyTo({
      threadId: thread.id,
      text: own ? '' : `@${to.userName} `,
      mentions: own ? [] : [{ id: to.userId, name: to.userName }],
    });
  };

  const sendReply = async () => {
    if (!replyTo || !replyTo.text.trim() || busy) return;
    setBusy(true);
    try {
      const created = await courseCommentService.create(courseId, replyTo.text.trim(), {
        parentCommentId: replyTo.threadId,
        mentionIds: mentionIdsIn(replyTo.text, replyTo.mentions),
      });
      setThreads((prev) => prev.map((c) => (c.id === replyTo.threadId ? { ...c, replies: [...(c.replies ?? []), created] } : c)));
      setCount(1);
      setReplyTo(null);
    } catch {
      message.error(t('comments.sendError', 'Your reply could not be sent. Please try again.'));
    } finally { setBusy(false); }
  };

  const saveEdit = async () => {
    if (!editing || !editing.text.trim() || busy) return;
    setBusy(true);
    try {
      const updated = await courseCommentService.update(editing.id, editing.text.trim(), mentionIdsIn(editing.text, editing.mentions));
      patch(editing.id, (x) => ({ ...x, content: updated.content, mentions: updated.mentions, isEdited: true }));
      setEditing(null);
    } catch {
      message.error(t('comments.editError', 'The change could not be saved. Please try again.'));
    } finally { setBusy(false); }
  };

  const togglePin = async (c: CourseComment) => {
    setMenuFor(null);
    const next = !c.isPinned;
    try {
      await courseCommentService.pin(c.id, next);
      setThreads((prev) => {
        const moved = prev.map((x) => (x.id === c.id ? { ...x, isPinned: next } : x));
        // pinned first, then newest first, like the server
        return [...moved].sort((a, b) => Number(!!b.isPinned) - Number(!!a.isPinned)
          || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      });
      message.success(next ? t('courseComments.pinned', 'Pinned to the top') : t('courseComments.unpinned', 'Unpinned'));
    } catch {
      message.error(t('courseComments.pinError', 'This could not be changed. Please try again.'));
    }
  };

  const remove = (c: CourseComment, isTop: boolean) => {
    setMenuFor(null);
    const mine = c.userId === me?.id;
    modal.confirm({
      title: mine ? t('comments.deleteTitle', 'Delete this comment?') : t('comments.removeTitle', 'Remove this comment?'),
      content: mine
        ? (isTop && c.replies?.length ? t('comments.deleteWithReplies', 'Its replies will be removed too.') : undefined)
        : t('courseComments.removeHelp', 'The author will be told that their comment was removed.'),
      okText: mine ? t('comments.delete', 'Delete') : t('comments.remove', 'Remove'),
      okButtonProps: { danger: true },
      zIndex: 10050,
      cancelText: t('common.cancel', 'Cancel'),
      onOk: async () => {
        try {
          await courseCommentService.remove(c.id);
          patch(c.id, () => null);
          setCount(-(1 + (isTop ? (c.replies?.length ?? 0) : 0)));
        } catch {
          message.error(t('comments.deleteError', 'The comment could not be deleted. Please try again.'));
        }
      },
    });
  };

  const lessonName = (c: CourseComment) =>
    (c.lessonId && lessonTitles?.[c.lessonId]) || c.lessonTitle || null;

  const renderOne = (c: CourseComment, thread: CourseComment, isTop: boolean) => {
    const mine = c.userId === me?.id;
    const canModerate = !!data?.canModerate;
    const canDelete = mine || canModerate;
    const canPin = isTop && canModerate;
    const isEditing = editing?.id === c.id;
    const lesson = isTop && !filterLesson ? lessonName(c) : null;
    return (
      <div className={`cm-item${isTop ? '' : ' cm-item--reply'}${!isTop && target === c.id ? ' is-target' : ''}`} key={c.id} id={`course-comment-${c.id}`}>
        <MemberLink id={c.userId} name={c.userName}>
          <MemberBadgeAvatar avatarUrl={getImageUrl(c.userAvatar, 256) ?? undefined} name={c.userName} userId={c.userId} role={c.userRole as any} size="sm" />
        </MemberLink>
        <div className="cm-body">
          {(c.isPinned || c.isCourseInstructor || lesson) && (
            <div className="ccm-tags">
              {isTop && c.isPinned && <span className="ccm-chip ccm-chip--pin"><i className="fa-solid fa-thumbtack" /> {t('courseComments.pinnedTag', 'Pinned')}</span>}
              {c.isCourseInstructor && <span className="ccm-chip ccm-chip--teacher"><i className="fa-solid fa-crown" /> {t('courseComments.instructorTag', 'Instructor')}</span>}
              {lesson && <span className="ccm-chip" title={lesson}><i className="fa-solid fa-circle-play" /> <bdi>{lesson}</bdi></span>}
            </div>
          )}
          {isEditing ? (
            <div className="cm-edit">
              <MentionInput
                value={editing!.text}
                onChange={(v) => setEditing((e) => e && { ...e, text: v })}
                mentions={editing!.mentions}
                onMentionsChange={(m) => setEditing((e) => e && { ...e, mentions: m })}
                onSubmit={saveEdit}
                autoFocus
                className="cm-textarea"
              />
              <div className="cm-edit__actions">
                <button type="button" className="cm-btn" onClick={() => setEditing(null)}>{t('common.cancel', 'Cancel')}</button>
                <button type="button" className="cm-btn cm-btn--primary" disabled={busy || !editing!.text.trim()} onClick={saveEdit}>{t('comments.save', 'Save')}</button>
              </div>
            </div>
          ) : (
            <p className="cm-text" dir={commentDir(c.content, c.mentions)}>
              <bdi><MemberLink id={c.userId} name={c.userName} className="cm-name">{c.userName}</MemberLink></bdi>{' '}
              <CommentText text={c.content} mentions={c.mentions} />
            </p>
          )}
          {!isEditing && (
            <div className="cm-meta">
              <span>{timeAgo(c.createdAt, t, i18n.language)}</span>
              {c.isEdited && <span>{t('comments.edited', 'Edited')}</span>}
              <button type="button" onClick={() => startReply(thread, c)}>{t('comments.reply', 'Reply')}</button>
              {(canDelete || canPin) && (
                <span className="cm-menu">
                  <button type="button" aria-label={t('comments.more', 'More')} aria-expanded={menuFor === c.id} onClick={() => setMenuFor(menuFor === c.id ? null : c.id)}>
                    <i className="fa-solid fa-ellipsis" />
                  </button>
                  {menuFor === c.id && (
                    <span className="cm-menu__list" role="menu">
                      {canPin && (
                        <button type="button" role="menuitem" onClick={() => togglePin(c)}>
                          <i className="fa-solid fa-thumbtack" /> {c.isPinned ? t('courseComments.unpin', 'Unpin') : t('courseComments.pin', 'Pin to the top')}
                        </button>
                      )}
                      {mine && (
                        <button type="button" role="menuitem" onClick={() => { setMenuFor(null); setReplyTo(null); setEditing({ id: c.id, text: c.content, mentions: c.mentions ?? [] }); }}>
                          <i className="isax isax-edit-2" /> {t('comments.edit', 'Edit')}
                        </button>
                      )}
                      {canDelete && (
                        <button type="button" role="menuitem" className="is-danger" onClick={() => remove(c, isTop)}>
                          <i className="isax isax-trash" /> {mine ? t('comments.delete', 'Delete') : t('comments.remove', 'Remove')}
                        </button>
                      )}
                    </span>
                  )}
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const count = data?.totalCount ?? 0;
  const currentLessonTitle = lessonId ? lessonTitles?.[lessonId] : null;

  const header = (
    <div className="ccm-head">
      <div>
        <h3 className="ccm-title">
          {t('courseComments.title', 'Questions & comments')}
          {count > 0 && <span className="ccm-count">{count}</span>}
        </h3>
        <p className="ccm-sub">
          <i className="fa-solid fa-lock" />
          {t('courseComments.privacy', 'Only members who have this course can see this discussion. Ask your questions about the course here rather than in the community.')}
        </p>
      </div>
      {inPlayer && lessonId && data?.canRead && (
        <div className="ccm-filter" role="group" aria-label={t('courseComments.filterLabel', 'Which comments to show')}>
          <button type="button" className={onlyLesson ? 'is-on' : ''} aria-pressed={onlyLesson} onClick={() => setOnlyLesson(true)}>{t('courseComments.thisLesson', 'This lesson')}</button>
          <button type="button" className={!onlyLesson ? 'is-on' : ''} aria-pressed={!onlyLesson} onClick={() => setOnlyLesson(false)}>{t('courseComments.wholeCourse', 'Whole course')}</button>
        </div>
      )}
    </div>
  );

  let body: React.ReactNode;
  if (!isAuthenticated) {
    body = (
      <div className="ccm-locked">
        <i className="fa-solid fa-comments" />
        <strong>{t('courseComments.lockedTitle', 'A private discussion for this course')}</strong>
        <p>{t('courseComments.loginToRead', 'Log in to read the questions and comments of this course.')}</p>
        <Link to="/login" state={{ from: `${location.pathname}${location.search}` }} className="ccm-more" style={{ display: 'inline-block', marginTop: 14 }}>
          {t('courseComments.login', 'Log in')}
        </Link>
      </div>
    );
  } else if (loading && !data) {
    body = <div style={{ textAlign: 'center', padding: 30 }}><Spin /></div>;
  } else if (failed) {
    body = (
      <div className="ccm-empty">
        <p>{t('courseComments.loadError', 'The comments could not be loaded.')}</p>
        <button type="button" className="ccm-more" style={{ marginTop: 12 }} onClick={() => load(0)}>{t('courseComments.retry', 'Try again')}</button>
      </div>
    );
  } else if (data && !data.canRead) {
    body = (
      <div className="ccm-locked">
        <i className="fa-solid fa-lock" />
        <strong>{t('courseComments.lockedTitle', 'A private discussion for this course')}</strong>
        <p>
          {count > 0
            ? t('courseComments.lockedCount', { count, defaultValue: '{{count}} comments and questions from the members of this course.' })
            : t('courseComments.lockedEmpty', 'The members of this course ask their questions here.')}
          {' '}{t('courseComments.lockedJoin', 'Get the course to read them and ask your own.')}
        </p>
      </div>
    );
  } else {
    body = (
      <>
        {data?.canPost && (
          <div className="ccm-compose">
            <span className="ccm-avatar">
              <MemberBadgeAvatar avatarUrl={getImageUrl((me as any)?.avatarUrl, 256) ?? undefined} name={me?.fullName ?? ''} userId={me?.id} role={me?.role as any} size="sm" />
            </span>
            <div className="ccm-compose__main">
              <MentionInput
                value={draft}
                onChange={setDraft}
                mentions={draftMentions}
                onMentionsChange={setDraftMentions}
                rows={inPlayer ? 2 : 3}
                placeholder={inPlayer
                  ? t('courseComments.placeholderLesson', 'A question about this lesson? Write it here…')
                  : t('courseComments.placeholder', 'Ask a question or share a tip about this course…')}
                className="cm-textarea"
              />
              <div className="ccm-compose__foot">
                {inPlayer && currentLessonTitle
                  ? <span className="ccm-chip" title={currentLessonTitle}><i className="fa-solid fa-circle-play" /> <bdi>{currentLessonTitle}</bdi></span>
                  : <span />}
                <button type="button" className="ccm-send" disabled={busy || !draft.trim()} onClick={send}>
                  {busy && !replyTo && !editing ? <Spin size="small" /> : t('courseComments.post', 'Post')}
                </button>
              </div>
            </div>
          </div>
        )}

        {threads.length === 0 ? (
          <div className="ccm-empty">
            <i className="fa-regular fa-comments" />
            <p>{filterLesson
              ? t('courseComments.emptyLesson', 'No questions about this lesson yet. Be the first to ask!')
              : t('courseComments.empty', 'No questions yet. Be the first to ask!')}</p>
          </div>
        ) : (
          <div className="cm-list" style={{ gap: 0 }}>
            {threads.map((c) => (
              <div className={`ccm-thread${c.isPinned ? ' is-pinned' : ''}${target === c.id ? ' is-target' : ''}`} key={c.id}>
                <div className="cm-thread">
                  {renderOne(c, c, true)}
                  {(c.replies?.length ?? 0) > 0 && (
                    <div className="cm-replies">{c.replies!.map((r) => renderOne(r, c, false))}</div>
                  )}
                  {replyTo?.threadId === c.id && (
                    <div className="cm-replybox">
                      <MentionInput
                        value={replyTo.text}
                        onChange={(v) => setReplyTo((r) => r && { ...r, text: v })}
                        mentions={replyTo.mentions}
                        onMentionsChange={(m) => setReplyTo((r) => r && { ...r, mentions: m })}
                        onSubmit={sendReply}
                        autoFocus
                        placeholder={t('comments.replyPlaceholder', { name: c.userName, defaultValue: 'Reply to {{name}}…' })}
                        className="cm-textarea"
                      />
                      <div className="cm-edit__actions">
                        <button type="button" className="cm-btn" onClick={() => setReplyTo(null)}>{t('common.cancel', 'Cancel')}</button>
                        <button type="button" className="cm-btn cm-btn--primary" disabled={busy || !replyTo.text.trim()} onClick={sendReply}>{t('comments.send', 'Reply')}</button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {hasMore && (
          <button type="button" className="ccm-more" disabled={loadingMore} onClick={() => load(page + 1)}>
            {loadingMore ? <Spin size="small" /> : t('courseComments.loadMore', 'Show more questions')}
          </button>
        )}
      </>
    );
  }

  return (
    <section className={`ccm${inPlayer ? ' ccm--player' : ''}`} aria-label={t('courseComments.title', 'Questions & comments')}>
      {header}
      {body}
    </section>
  );
};

export default CourseComments;
