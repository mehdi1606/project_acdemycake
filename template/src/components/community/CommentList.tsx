/**
 * The comments of a community post, Instagram style: like, reply (the person you answer is
 * tagged automatically), edit or delete your own comment, and admins can remove any comment.
 * Tagged names link to the member's profile. Used by the feed's post window and the post page.
 */
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { App } from 'antd';
import { communityService } from '../../services/api/community.service';
import { CommentMention, CommunityComment } from '../../services/api/types';
import { useAppSelector } from '../../core/redux/hooks';
import { getFileUrl, getImageUrl } from '../../environment';
import { hideOnError } from '../../core/common/imageFallback';
import MemberLink from '../MemberLink';
import MemberBadgeAvatar from '../MemberBadgeAvatar';
import MentionInput, { mentionIdsIn } from './MentionInput';
import './comments.css';

interface Props {
  postId: string;
  comments: CommunityComment[];
  setComments: React.Dispatch<React.SetStateAction<CommunityComment[]>>;
  isAuthenticated: boolean;
  /** Tells the parent how the comment count changed (+1 for a reply, -n for a removal). */
  onCountChange?: (delta: number) => void;
}

function timeAgo(iso: string | undefined | null, t: (k: string, o?: any) => any, lang: string): string {
  if (!iso) return t('comments.now', 'now');
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return t('comments.now', 'now');
  if (s < 3600) return t('comments.min', { count: Math.floor(s / 60), defaultValue: '{{count}} min' });
  if (s < 86400) return t('comments.hour', { count: Math.floor(s / 3600), defaultValue: '{{count}} h' });
  if (s < 604800) return t('comments.day', { count: Math.floor(s / 86400), defaultValue: '{{count}} d' });
  return new Date(iso).toLocaleDateString(lang, { day: 'numeric', month: 'short' });
}

/** Right-to-left when the comment's own words (not the tagged names) start in Arabic. */
export const commentDir = (text: string, mentions?: CommentMention[]): 'rtl' | 'ltr' => {
  let rest = text;
  (mentions ?? []).forEach((m) => { rest = rest.split('@' + m.name).join(' '); });
  const first = /[A-Za-zÀ-ɏ]|[֐-ࣿ]/.exec(rest);
  return first && /[֐-ࣿ]/.test(first[0]) ? 'rtl' : 'ltr';
};

/** The text with every "@Full Name" of a tagged member turned into a link to their profile. */
export const CommentText: React.FC<{ text: string; mentions?: CommentMention[] }> = ({ text, mentions }) => {
  const list = (mentions ?? []).filter((m) => m.name).sort((a, b) => b.name.length - a.name.length);
  if (list.length === 0) return <>{text}</>;
  const out: React.ReactNode[] = [];
  let i = 0, buf = '';
  while (i < text.length) {
    const m = text[i] === '@' ? list.find((x) => text.startsWith('@' + x.name, i)) : undefined;
    if (m) {
      if (buf) { out.push(buf); buf = ''; }
      out.push(<bdi key={i}><MemberLink id={m.id} name={m.name} className="cm-tag" style={{ color: "var(--cm-tag, #7a2440)", fontWeight: 600 }}>@{m.name}</MemberLink></bdi>);
      i += m.name.length + 1;
    } else { buf += text[i]; i += 1; }
  }
  if (buf) out.push(buf);
  return <>{out}</>;
};

const CommentList: React.FC<Props> = ({ postId, comments, setComments, isAuthenticated, onCountChange }) => {
  const { t, i18n } = useTranslation();
  const { message, modal } = App.useApp();
  const me = useAppSelector((s) => s.auth.user);
  const isAdmin = me?.role === 'ADMIN';

  const [replyTo, setReplyTo] = useState<{ threadId: string; text: string; mentions: CommentMention[] } | null>(null);
  const [editing, setEditing] = useState<{ id: string; text: string; mentions: CommentMention[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);

  // apply a change to a comment wherever it is (top level or inside a thread)
  const patch = (id: string, fn: (c: CommunityComment) => CommunityComment | null) =>
    setComments((prev) => prev.flatMap((c) => {
      if (c.id === id) { const n = fn(c); return n ? [n] : []; }
      if (!c.replies?.length) return [c];
      return [{ ...c, replies: c.replies.flatMap((r) => { if (r.id !== id) return [r]; const n = fn(r); return n ? [n] : []; }) }];
    }));

  const toggleLike = async (c: CommunityComment) => {
    if (!isAuthenticated) return;
    const was = c.isLikedByCurrentUser;
    patch(c.id, (x) => ({ ...x, isLikedByCurrentUser: !was, likesCount: x.likesCount + (was ? -1 : 1) }));
    try {
      if (was) await communityService.unlikeComment(c.id); else await communityService.likeComment(c.id);
    } catch {
      patch(c.id, (x) => ({ ...x, isLikedByCurrentUser: was, likesCount: x.likesCount + (was ? 1 : -1) }));
    }
  };

  const startReply = (thread: CommunityComment, target: CommunityComment) => {
    setEditing(null);
    // like Instagram: the person you answer is tagged for you
    const own = target.userId === me?.id;
    setReplyTo({
      threadId: thread.id,
      text: own ? '' : `@${target.userName} `,
      mentions: own ? [] : [{ id: target.userId, name: target.userName }],
    });
  };

  const sendReply = async () => {
    if (!replyTo || !replyTo.text.trim() || busy) return;
    setBusy(true);
    try {
      const created = await communityService.postComment(postId, replyTo.text.trim(), {
        parentCommentId: replyTo.threadId,
        mentionIds: mentionIdsIn(replyTo.text, replyTo.mentions),
      });
      setComments((prev) => prev.map((c) => c.id === replyTo.threadId ? { ...c, replies: [...(c.replies ?? []), created] } : c));
      onCountChange?.(1);
      setReplyTo(null);
    } catch {
      message.error(t('comments.sendError', 'Your reply could not be sent. Please try again.'));
    } finally { setBusy(false); }
  };

  const saveEdit = async () => {
    if (!editing || !editing.text.trim() || busy) return;
    setBusy(true);
    try {
      const updated = await communityService.updateComment(editing.id, editing.text.trim(), mentionIdsIn(editing.text, editing.mentions));
      patch(editing.id, (x) => ({ ...x, content: updated.content, mentions: updated.mentions, isEdited: true }));
      setEditing(null);
    } catch {
      message.error(t('comments.editError', 'The change could not be saved. Please try again.'));
    } finally { setBusy(false); }
  };

  const remove = (c: CommunityComment, isTop: boolean) => {
    setMenuFor(null);
    const mine = c.userId === me?.id;
    modal.confirm({
      title: mine ? t('comments.deleteTitle', 'Delete this comment?') : t('comments.removeTitle', 'Remove this comment?'),
      content: mine
        ? (isTop && c.replies?.length ? t('comments.deleteWithReplies', 'Its replies will be removed too.') : undefined)
        : t('comments.removeHelp', 'The author will be told that a moderator removed it because it does not follow the community rules.'),
      okText: mine ? t('comments.delete', 'Delete') : t('comments.remove', 'Remove'),
      okButtonProps: { danger: true },
      zIndex: 10050,
      cancelText: t('common.cancel', 'Cancel'),
      onOk: async () => {
        try {
          await communityService.deleteComment(c.id);
          const n = 1 + (isTop ? (c.replies?.length ?? 0) : 0);
          patch(c.id, () => null);
          onCountChange?.(-n);
        } catch {
          message.error(t('comments.deleteError', 'The comment could not be deleted. Please try again.'));
        }
      },
    });
  };

  const renderOne = (c: CommunityComment, thread: CommunityComment, isTop: boolean) => {
    const mine = c.userId === me?.id;
    const canDelete = mine || isAdmin;
    const isEditing = editing?.id === c.id;
    return (
      <div className={`cm-item${isTop ? '' : ' cm-item--reply'}`} key={c.id} id={`comment-${c.id}`}>
        <MemberLink id={c.userId} name={c.userName}>
          <MemberBadgeAvatar avatarUrl={getImageUrl(c.userAvatar, 256) ?? undefined} name={c.userName} userId={c.userId} role={c.userRole as any} size="sm" />
        </MemberLink>
        <div className="cm-body">
          {(c.achievementText || c.achievementFileUrl) && (
            <div className="cm-achievement">
              {c.achievementText && <div><span aria-hidden="true">{c.achievementIcon || '🏆'}</span> {c.achievementText}</div>}
              {c.achievementFileUrl && (c.achievementFileUrl.toLowerCase().includes('.pdf')
                ? <a href={getFileUrl(c.achievementFileUrl) ?? c.achievementFileUrl} target="_blank" rel="noopener noreferrer"><i className="isax isax-document-text" /> {t('comments.viewPdf', 'View the PDF')}</a>
                : <img src={getFileUrl(c.achievementFileUrl) ?? c.achievementFileUrl} onError={hideOnError} alt="" />)}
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
              {c.likesCount > 0 && <span>{t('comments.likes', { count: c.likesCount, defaultValue: '{{count}} likes' })}</span>}
              {c.isEdited && <span>{t('comments.edited', 'Edited')}</span>}
              {isAuthenticated && <button type="button" onClick={() => startReply(thread, c)}>{t('comments.reply', 'Reply')}</button>}
              {(mine || canDelete) && (
                <span className="cm-menu">
                  <button type="button" aria-label={t('comments.more', 'More')} aria-expanded={menuFor === c.id} onClick={() => setMenuFor(menuFor === c.id ? null : c.id)}>
                    <i className="fa-solid fa-ellipsis" />
                  </button>
                  {menuFor === c.id && (
                    <span className="cm-menu__list" role="menu">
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
        {!isEditing && (
          <button type="button" className={`cm-like${c.isLikedByCurrentUser ? ' is-on' : ''}`} onClick={() => toggleLike(c)}
            aria-label={c.isLikedByCurrentUser ? t('comments.unlike', 'Unlike') : t('comments.like', 'Like')} disabled={!isAuthenticated}>
            <i className={c.isLikedByCurrentUser ? 'fa-solid fa-heart' : 'fa-regular fa-heart'} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="cm-list">
      {comments.map((c) => (
        <div className="cm-thread" key={c.id}>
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
      ))}
    </div>
  );
};

export default CommentList;
