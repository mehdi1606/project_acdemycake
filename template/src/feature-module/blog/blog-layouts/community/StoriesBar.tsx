/**
 * StoriesBar — round story circles at the top of the community, like Instagram.
 * Shows Chef Sara's live Instagram stories (copied every 15 minutes, gone after 24 hours).
 * Tapping opens the full-screen viewer: progress bars, tap left/right, auto-advance.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getFileUrl, getImageUrl } from '../../../../environment';
import instagramService, { InstagramMedia } from '../../../../services/api/instagram.service';

const IMAGE_MS = 5500;

interface Props {
  /** Chef Sara's photo for the circle. */
  avatarUrl?: string | null;
  name: string;
}

const StoriesBar: React.FC<Props> = ({ avatarUrl, name }) => {
  const { t } = useTranslation();
  const [stories, setStories] = useState<InstagramMedia[]>([]);
  const [username, setUsername] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => {
    try { return localStorage.getItem('sl_ig_story_seen') || ''; } catch { return ''; }
  });

  useEffect(() => {
    instagramService.stories()
      .then((r) => { setStories(r.stories || []); setUsername(r.username || null); })
      .catch(() => setStories([]));
  }, []);

  if (stories.length === 0) return null;
  const latest = stories[stories.length - 1].id;
  const unseen = seen !== latest;

  const openViewer = () => {
    setOpen(true);
    try { localStorage.setItem('sl_ig_story_seen', latest); } catch { /* storage off */ }
    setSeen(latest);
  };

  return (
    <>
      <div className="cf-stories" role="list" aria-label={t('communityFeed.stories', 'Stories')}>
        <button type="button" role="listitem" className="cf-story" onClick={openViewer}>
          <span className={`cf-story__ring${unseen ? ' is-new' : ''}`}>
            <img src={avatarUrl ? getImageUrl(avatarUrl, 256) ?? avatarUrl : getFileUrl(stories[0].thumbPath || stories[0].mediaPath) ?? ''} alt="" />
          </span>
          <span className="cf-story__name">{name}</span>
        </button>
      </div>
      {open && <StoryViewer stories={stories} name={name} username={username} avatarUrl={avatarUrl} onClose={() => setOpen(false)} />}
    </>
  );
};

const StoryViewer: React.FC<{
  stories: InstagramMedia[]; name: string; username: string | null; avatarUrl?: string | null; onClose: () => void;
}> = ({ stories, name, username, avatarUrl, onClose }) => {
  const { t, i18n } = useTranslation();
  const [i, setI] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const story = stories[i];
  const isVideo = story.mediaType === 'VIDEO';

  const next = useCallback(() => {
    setProgress(0);
    if (i + 1 < stories.length) setI(i + 1); else onClose();
  }, [i, stories.length, onClose]);
  const prev = useCallback(() => { setProgress(0); setI((x) => Math.max(0, x - 1)); }, []);

  // Images advance on a timer; videos follow their own playback.
  useEffect(() => {
    if (isVideo || paused) return;
    const start = Date.now() - progress * IMAGE_MS;
    const id = window.setInterval(() => {
      const p = (Date.now() - start) / IMAGE_MS;
      if (p >= 1) { window.clearInterval(id); next(); } else setProgress(p);
    }, 50);
    return () => window.clearInterval(id);
  }, [i, isVideo, paused, next]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (paused) v.pause(); else v.play().catch(() => { /* autoplay blocked: user taps */ });
  }, [paused, i]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') (i18n.dir() === 'rtl' ? prev : next)();
      if (e.key === 'ArrowLeft') (i18n.dir() === 'rtl' ? next : prev)();
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prevOverflow; };
  }, [next, prev, onClose, i18n]);

  const ago = (() => {
    const h = Math.max(0, Math.floor((Date.now() - new Date(story.takenAt).getTime()) / 3600000));
    return h < 1 ? t('communityFeed.justNow', 'just now') : t('communityFeed.hoursAgo', { count: h, defaultValue: '{{count}} h' });
  })();

  return (
    <div className="cf-viewer" role="dialog" aria-modal="true" aria-label={t('communityFeed.storyOf', { name, defaultValue: "{{name}}'s story" })}>
      <div className="cf-viewer__frame"
        onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}>
        <div className="cf-viewer__bars" aria-hidden="true">
          {stories.map((s, k) => (
            <span key={s.id}><b style={{ width: `${k < i ? 100 : k === i ? Math.round(progress * 100) : 0}%` }} /></span>
          ))}
        </div>
        <div className="cf-viewer__head">
          {avatarUrl && <img src={getImageUrl(avatarUrl, 256) ?? avatarUrl} alt="" />}
          <strong>{name}</strong>
          <span>{ago}</span>
          <button type="button" className="cf-viewer__close" onClick={onClose} aria-label={t('common.close', 'Close')}>
            <i className="isax isax-close-circle" aria-hidden="true" />
          </button>
        </div>
        {isVideo ? (
          <video
            key={story.id} ref={videoRef} className="cf-viewer__media" src={getFileUrl(story.mediaPath) ?? ''}
            poster={story.thumbPath ? getFileUrl(story.thumbPath) ?? undefined : undefined}
            autoPlay playsInline
            onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration) setProgress(v.currentTime / v.duration); }}
            onEnded={next}
          />
        ) : (
          <img key={story.id} className="cf-viewer__media" src={getFileUrl(story.mediaPath) ?? ''} alt="" />
        )}
        <button type="button" className="cf-viewer__zone cf-viewer__zone--prev" onClick={(e) => { e.stopPropagation(); (i18n.dir() === 'rtl' ? next : prev)(); }} aria-label={t('communityFeed.previous', 'Previous')} />
        <button type="button" className="cf-viewer__zone cf-viewer__zone--next" onClick={(e) => { e.stopPropagation(); (i18n.dir() === 'rtl' ? prev : next)(); }} aria-label={t('communityFeed.next', 'Next')} />
        {story.permalink && (
          <a className="cf-viewer__ig" href={story.permalink} target="_blank" rel="noopener noreferrer">
            <i className="fa-brands fa-instagram" aria-hidden="true" /> {username ? `@${username}` : t('communityFeed.viewOnInstagram', 'View on Instagram')}
          </a>
        )}
      </div>
    </div>
  );
};

export default StoriesBar;
