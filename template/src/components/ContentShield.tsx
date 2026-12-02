import React, { createContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../core/redux/hooks';
import { captureService, CaptureKind } from '../services/api/capture.service';

/**
 * ContentShield — protects paid content (course lessons, PDFs, ebooks) from being captured.
 *
 * A website cannot switch screenshots off (only a native app can, and only on Android),
 * so this does everything a browser allows:
 *  1. A faint watermark with the member's name and email over the whole page, so any
 *     screenshot or screen recording that leaks says who made it.
 *  2. A cover that hides the page while a screenshot shortcut is being pressed
 *     (Print Screen, Windows + Shift + S, Cmd + Shift + 3/4/5), when the window loses
 *     focus (snipping tools, other apps) and when the tab is hidden (app switcher).
 *  3. Each screenshot shortcut is recorded for the admin (who can give a yellow card), and the
 *     member is told so. Phones never tell a website about screenshots: there the watermark works.
 *  4. No printing (also hidden in print preview), no "save page", no right-click,
 *     no text selection, no copying, no dragging images out.
 */

/**
 * The member's watermark drawn light, for inside the video player: when a phone or browser shows
 * the player full screen, only the player is on screen and the page watermark is left behind.
 */
export const PlayerWatermarkContext = createContext<string | undefined>(undefined);

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

const watermark = (who: string, color: string, nameOpacity: number, dayOpacity: number) => {
  const day = new Date().toLocaleDateString('en-GB');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="240" viewBox="0 0 420 240">
    <g transform="rotate(-24 210 120)" font-family="Montserrat, Arial, sans-serif" font-weight="700" text-anchor="middle">
      <text x="210" y="112" font-size="15" fill="${color}" fill-opacity="${nameOpacity}">${esc(who)}</text>
      <text x="210" y="134" font-size="11" fill="${color}" fill-opacity="${dayOpacity}">SARALÖWE · ${esc(day)}</text>
    </g></svg>`;
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
};

interface ShieldProps {
  children: React.ReactNode;
  /** What is on screen, so the admin sees which lesson or ebook was captured. */
  lessonId?: string;
  ebookId?: string;
}

const ContentShield: React.FC<ShieldProps> = ({ children, lessonId, ebookId }) => {
  const { t } = useTranslation();
  const { user } = useAppSelector(s => s.auth);
  const [covered, setCovered] = useState(false);
  const [recorded, setRecorded] = useState(false);
  const releaseTimer = useRef<number | undefined>(undefined);
  const where = useRef<{ lessonId?: string; ebookId?: string }>({});
  where.current = { lessonId, ebookId };

  const who = [user?.fullName, user?.email].filter(Boolean).join(' · ') || 'SARALÖWE Academy';
  const mark = useMemo(() => watermark(who, '#7a5563', 0.32, 0.26), [who]);
  const playerMark = useMemo(() => watermark(who, '#ffffff', 0.2, 0.16), [who]);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.add('sl-shielded');

    const cover = () => { window.clearTimeout(releaseTimer.current); setCovered(true); };
    let lastReport = 0;
    const report = (kind: CaptureKind) => {
      cover();
      setRecorded(true);
      const now = Date.now();
      if (now - lastReport < 5000) return; // one key press fires several events
      lastReport = now;
      captureService.report(kind, where.current);
    };
    const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    const release = (asked = 400) => {
      // Leave the "recorded" message up long enough to be read.
      const delay = Date.now() - lastReport < 4000 ? Math.max(asked, 4000) : asked;
      window.clearTimeout(releaseTimer.current);
      releaseTimer.current = window.setTimeout(() => {
        if (document.hidden || !document.hasFocus()) return;
        setCovered(false);
        setRecorded(false);
      }, delay);
    };
    // Clicking into an embedded frame (Google Docs) also "blurs" the page: that is not a capture.
    const onBlur = () => window.setTimeout(() => {
      if (document.activeElement?.tagName === 'IFRAME') return;
      cover();
    }, 0);
    const onFocus = () => release();
    const onVisibility = () => (document.hidden ? cover() : release());

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === 'PrintScreen') { report('PRINT_SCREEN'); return; }
      // Windows key / Cmd held together with Shift = the screenshot shortcuts (Win+Shift+S, Cmd+Shift+3/4/5).
      if (e.metaKey && e.shiftKey) {
        if (!isMac) report('WIN_SHIFT_S');
        else if (e.code === 'Digit3') report('MAC_SHIFT_3');
        else if (e.code === 'Digit4') report('MAC_SHIFT_4');
        else if (e.code === 'Digit5') report('MAC_SHIFT_5');
        else cover();
      }
      const low = k.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (low === 'p' || low === 's' || low === 'u')) { e.preventDefault(); e.stopPropagation(); }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen') {
        report('PRINT_SCREEN');
        // The screenshot is already on the clipboard: replace it.
        try { navigator.clipboard?.writeText(' ').catch(() => { /* not allowed */ }); } catch { /* not allowed */ }
        release(1500);
        return;
      }
      if (e.key === 'Meta' || e.key === 'OS' || e.key === 'Shift') release(1200);
    };
    const block = (e: Event) => {
      const target = e.target as HTMLElement | null;
      // Typing fields (notes, quiz answers, comments) keep working.
      if (target && (target.closest('input, textarea, [contenteditable="true"]'))) return;
      e.preventDefault();
    };
    const onBeforePrint = () => cover();
    const onAfterPrint = () => release();

    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    const blocked = ['contextmenu', 'copy', 'cut', 'dragstart', 'selectstart'];
    blocked.forEach(ev => document.addEventListener(ev, block));

    return () => {
      html.classList.remove('sl-shielded');
      window.clearTimeout(releaseTimer.current);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
      blocked.forEach(ev => document.removeEventListener(ev, block));
    };
  }, []);

  return (
    <>
      <style>{`
        html.sl-shielded body { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
        html.sl-shielded input, html.sl-shielded textarea, html.sl-shielded [contenteditable="true"] { -webkit-user-select: text; user-select: text; }
        html.sl-shielded img, html.sl-shielded video, html.sl-shielded canvas { -webkit-user-drag: none; }
        @media print {
          html.sl-shielded body > * { display: none !important; }
          html.sl-shielded body::before { content: "${t('shield.print', 'This content is protected and cannot be printed.')}"; display: block; padding: 40px; font: 600 18px Montserrat, Arial, sans-serif; color: #3A0114; text-align: center; }
        }
      `}</style>
      <PlayerWatermarkContext.Provider value={playerMark}>{children}</PlayerWatermarkContext.Provider>
      <div
        aria-hidden="true"
        style={{
          position: 'fixed', inset: 0, zIndex: 2147483000, pointerEvents: 'none',
          backgroundImage: mark, backgroundRepeat: 'repeat', backgroundSize: '420px 240px',
        }}
      />
      {covered && (
        <div
          role="status"
          style={{
            position: 'fixed', inset: 0, zIndex: 2147483001, background: '#14060b',
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            gap: 12, padding: 24, textAlign: 'center', color: '#F4D9A0',
          }}
          onClick={() => { if (document.hasFocus()) { setCovered(false); setRecorded(false); } }}
        >
          <i className="fa-solid fa-shield-halved" style={{ fontSize: 40 }} />
          <b style={{ fontSize: 18 }}>{t('shield.title', 'Protected content')}</b>
          <span style={{ fontSize: 14, color: 'rgba(255,255,255,0.7)', maxWidth: 420 }}>
            {t('shield.body', 'Our courses cannot be captured. Click here to continue watching.')}
          </span>
          {recorded && (
            <span style={{ fontSize: 13, color: '#F4D9A0', maxWidth: 440, marginTop: 4, padding: '10px 14px', border: '1px solid rgba(244,217,160,0.35)', borderRadius: 10 }}>
              {t('shield.recorded', 'This screenshot attempt was recorded on your account. Capturing our courses can earn a warning, and after 3 warnings the account is banned.')}
            </span>
          )}
        </div>
      )}
    </>
  );
};

export default ContentShield;
