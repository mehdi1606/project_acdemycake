/**
 * Instagram-style feed cards for the community: a member's post and one of
 * Chef Sara's Instagram posts. Big photo, author with real badge, actions,
 * likes, caption, "View all comments".
 */
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CommunityPost as Post, PostType } from '../../../../services/api/types';
import { InstagramMedia } from '../../../../services/api/instagram.service';
import { getFileUrl, getImageUrl } from '../../../../environment';
import MemberLink from '../../../../components/MemberLink';
import MemberBadgeAvatar from '../../../../components/MemberBadgeAvatar';

export function timeAgoShort(dateStr: string, lang: string): string {
  const s = Math.max(0, (Date.now() - new Date(dateStr).getTime()) / 1000);
  try {
    const rtf = new Intl.RelativeTimeFormat(lang === 'ar' ? 'ar' : lang, { numeric: 'auto', style: 'short' });
    if (s < 3600) return rtf.format(-Math.max(1, Math.round(s / 60)), 'minute');
    if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
    if (s < 604800) return rtf.format(-Math.round(s / 86400), 'day');
  } catch { /* old browsers: fall through */ }
  return new Date(dateStr).toLocaleDateString(lang === 'ar' ? 'ar-MA' : lang, { day: 'numeric', month: 'short' });
}

/** Caption with "more": long text folds to 3 lines. */
const Caption: React.FC<{ name?: React.ReactNode; title?: string; text?: string | null }> = ({ name, title, text }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const long = (text?.length ?? 0) > 180;
  return (
    <div className="cf-caption">
      <p className={open || !long ? '' : 'is-folded'} dir="auto">
        {name && <span className="cf-caption__name">{name}</span>}
        {title && <span className="cf-caption__title">{title}</span>}
        {text}
      </p>
      {long && !open && <button type="button" className="cf-link" onClick={(e) => { e.stopPropagation(); setOpen(true); }}>{t('communityFeed.more', 'more')}</button>}
    </div>
  );
};

/** A big heart that pops on double-tap. */
const useDoubleTapHeart = () => {
  const [pop, setPop] = useState(0);
  const last = useRef(0);
  const tap = (onDouble: () => void) => {
    const now = Date.now();
    if (now - last.current < 320) { onDouble(); setPop((n) => n + 1); }
    last.current = now;
  };
  return { pop, tap };
};

const Gallery: React.FC<{ images: string[]; alt: string; onTap: () => void; pop: number }> = ({ images, alt, onTap, pop }) => {
  const { t } = useTranslation();
  const [i, setI] = useState(0);
  const [showHeart, setShowHeart] = useState(false);
  useEffect(() => {
    if (!pop) return;
    setShowHeart(true);
    const id = window.setTimeout(() => setShowHeart(false), 700);
    return () => window.clearTimeout(id);
  }, [pop]);
  if (images.length === 0) return null;
  return (
    <div className="cf-media" onClick={onTap}>
      <img src={images[i]} alt={alt} loading="lazy" decoding="async" />
      {showHeart && <i className="fa-solid fa-heart cf-media__heart" aria-hidden="true" />}
      {images.length > 1 && (
        <>
          {i > 0 && <button type="button" className="cf-media__nav cf-media__nav--prev" onClick={(e) => { e.stopPropagation(); setI(i - 1); }} aria-label={t('communityFeed.previous', 'Previous')}><i className="isax isax-arrow-left-2" /></button>}
          {i < images.length - 1 && <button type="button" className="cf-media__nav cf-media__nav--next" onClick={(e) => { e.stopPropagation(); setI(i + 1); }} aria-label={t('communityFeed.next', 'Next')}><i className="isax isax-arrow-right-3" /></button>}
          <span className="cf-media__dots" aria-hidden="true">{images.map((_, k) => <b key={k} className={k === i ? 'is-on' : ''} />)}</span>
          <span className="cf-media__count">{i + 1}/{images.length}</span>
        </>
      )}
    </div>
  );
};

interface MemberPostProps {
  post: Post;
  typeLabel: string;
  liking: boolean;
  onLike: (p: Post) => void;
  onOpen: (p: Post) => void;
  onEdit: (p: Post) => void;
  onDelete: (p: Post) => void;
  onTogglePin: (p: Post) => void;
  canManage: boolean;
  isStaff: boolean;
}

export const MemberFeedPost: React.FC<MemberPostProps> = ({ post, typeLabel, liking, onLike, onOpen, onEdit, onDelete, onTogglePin, canManage, isStaff }) => {
  const { t, i18n } = useTranslation();
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { pop, tap } = useDoubleTapHeart();
  const images = (post.images || []).filter(Boolean).map((p) => getFileUrl(p) ?? p);
  const uid = (post as any).userId as string | undefined;
  const role = (post as any).userRole as string | undefined;

  useEffect(() => {
    if (!menu) return;
    const h = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [menu]);

  const share = async () => {
    const url = `${window.location.origin}/community/posts/${post.id}`;
    try {
      if (navigator.share) await navigator.share({ title: post.title, url });
      else { await navigator.clipboard.writeText(url); window.dispatchEvent(new CustomEvent('cf:toast', { detail: t('communityFeed.linkCopied', 'Link copied') })); }
    } catch { /* cancelled */ }
  };

  return (
    <article className="cf-post">
      <div className="cf-post__head">
        <MemberLink id={uid} name={post.userName}>
          <MemberBadgeAvatar avatarUrl={getImageUrl(post.userAvatar, 256) ?? undefined} name={post.userName} userId={uid} role={role} size="sm" />
        </MemberLink>
        <div className="cf-post__who">
          <MemberLink id={uid} name={post.userName} className="cf-post__name">{post.userName}</MemberLink>
          <span className="cf-post__meta">
            {post.isPinned && <><i className="fa-solid fa-thumbtack" aria-hidden="true" /> {t('community.pinned')} · </>}
            {typeLabel} · {timeAgoShort(post.createdAt, i18n.language)}
          </span>
        </div>
        {(canManage || isStaff) && (
          <div className="cf-post__menu" ref={menuRef}>
            <button type="button" className="cf-icon-btn" onClick={() => setMenu((m) => !m)} aria-label={t('communityFeed.options', 'Options')}>
              <i className="fa-solid fa-ellipsis" />
            </button>
            {menu && (
              <div className="cf-menu" role="menu">
                {canManage && <button type="button" role="menuitem" onClick={() => { setMenu(false); onEdit(post); }}><i className="isax isax-edit-2" /> {t('common.edit', 'Edit')}</button>}
                {isStaff && <button type="button" role="menuitem" onClick={() => { setMenu(false); onTogglePin(post); }}><i className="fa-solid fa-thumbtack" /> {post.isPinned ? t('community.unpin', 'Unpin') : t('community.pin', 'Pin')}</button>}
                {canManage && <button type="button" role="menuitem" className="is-danger" onClick={() => { setMenu(false); onDelete(post); }}><i className="isax isax-trash" /> {t('common.delete', 'Delete')}</button>}
              </div>
            )}
          </div>
        )}
      </div>

      {images.length > 0 ? (
        <Gallery images={images} alt={post.title} pop={pop} onTap={() => tap(() => { if (!post.isLikedByCurrentUser) onLike(post); })} />
      ) : (
        <button type="button" className="cf-textcard" onClick={() => onOpen(post)}>
          <strong dir="auto">{post.title}</strong>
          <span dir="auto">{post.content}</span>
        </button>
      )}

      <div className="cf-post__actions">
        <button type="button" className={`cf-icon-btn${post.isLikedByCurrentUser ? ' is-liked' : ''}`} onClick={() => onLike(post)} disabled={liking}
          aria-pressed={post.isLikedByCurrentUser} aria-label={t('communityFeed.like', 'Like')}>
          <i className={post.isLikedByCurrentUser ? 'fa-solid fa-heart' : 'fa-regular fa-heart'} />
        </button>
        <button type="button" className="cf-icon-btn" onClick={() => onOpen(post)} aria-label={t('communityFeed.comment', 'Comment')}>
          <i className="fa-regular fa-comment" />
        </button>
        <button type="button" className="cf-icon-btn" onClick={share} aria-label={t('communityFeed.share', 'Share')}>
          <i className="fa-regular fa-paper-plane" />
        </button>
      </div>

      <div className="cf-post__body">
        {post.likesCount > 0 && <p className="cf-post__likes">{t('communityFeed.likes', { count: post.likesCount, defaultValue: '{{count}} likes' })}</p>}
        <Caption name={<MemberLink id={uid} name={post.userName}>{post.userName}</MemberLink>} title={images.length > 0 ? post.title : undefined} text={images.length > 0 ? post.content : null} />
        {post.commentsCount > 0 ? (
          <button type="button" className="cf-link cf-link--muted" onClick={() => onOpen(post)}>
            {t('communityFeed.viewComments', { count: post.commentsCount, defaultValue: 'View all {{count}} comments' })}
          </button>
        ) : (
          <button type="button" className="cf-link cf-link--muted" onClick={() => onOpen(post)}>{t('communityFeed.addComment', 'Add a comment…')}</button>
        )}
      </div>
    </article>
  );
};

export const InstagramFeedPost: React.FC<{ item: InstagramMedia; name: string; username?: string | null }> = ({ item, name, username }) => {
  const { t, i18n } = useTranslation();
  const images = [item.mediaPath, ...(item.extraPaths || [])]
    .filter((p): p is string => !!p)
    .map((p) => getFileUrl(p) ?? p);
  const open = () => { if (item.permalink) window.open(item.permalink, '_blank', 'noopener'); };
  return (
    <article className="cf-post cf-post--ig">
      <div className="cf-post__head">
        <span className="cf-ig-avatar"><img src="/assets/img/brand-icon/icon-192.png" alt="" /></span>
        <div className="cf-post__who">
          <span className="cf-post__name">{name}</span>
          <span className="cf-post__meta"><i className="fa-brands fa-instagram" aria-hidden="true" /> {username ? `@${username}` : 'Instagram'} · {timeAgoShort(item.takenAt, i18n.language)}</span>
        </div>
      </div>
      <div className="cf-ig-media-wrap">
        <Gallery images={images} alt={name} pop={0} onTap={() => { /* open on the button */ }} />
        {item.mediaType === 'VIDEO' && (
          <button type="button" className="cf-ig-play" onClick={open} aria-label={t('communityFeed.watchOnInstagram', 'Watch on Instagram')}>
            <i className="fa-solid fa-play" />
          </button>
        )}
      </div>
      <div className="cf-post__actions">
        {item.permalink && (
          <a className="cf-ig-link" href={item.permalink} target="_blank" rel="noopener noreferrer">
            <i className="fa-brands fa-instagram" aria-hidden="true" /> {t('communityFeed.viewOnInstagram', 'View on Instagram')}
          </a>
        )}
      </div>
      <div className="cf-post__body">
        {!!item.likeCount && <p className="cf-post__likes">{t('communityFeed.likes', { count: item.likeCount, defaultValue: '{{count}} likes' })}</p>}
        <Caption name={name} text={item.caption} />
      </div>
    </article>
  );
};

export type { PostType };
