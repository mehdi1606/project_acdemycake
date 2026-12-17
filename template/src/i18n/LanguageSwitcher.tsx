import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import './languageSwitcher.css';

/**
 * Language button with a small menu of the three site languages. Each language is
 * written in its own script ("English", "Français", "العربية"), so a visitor who
 * can't read the current page still recognises their own. No flags: neither the UK,
 * French nor Saudi flag says "Morocco", and a flag alone was not understood.
 */
const LANGS = [
  { code: 'en', name: 'English', short: 'EN', hint: 'Language' },
  { code: 'fr', name: 'Français', short: 'FR', hint: 'Langue' },
  { code: 'ar', name: 'العربية', short: 'عربي', hint: 'اللغة' },
] as const;

interface LanguageSwitcherProps {
  /** 'dark' on burgundy (site header, login hero), 'light' on ivory/white (dashboards, login form) */
  variant?: 'dark' | 'light';
  /** Reload after switching so content from the server comes back in the new language. */
  reload?: boolean;
  className?: string;
}

/** True when the visitor typed something not sent yet — a reload would wipe it. */
const hasUnsavedInput = (): boolean => {
  try {
    const skip = ['hidden', 'checkbox', 'radio', 'submit', 'button', 'file', 'range', 'color', 'search'];
    return Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')).some((el) => {
      if (el instanceof HTMLInputElement && skip.includes(el.type)) return false;
      return el.value.trim() !== '' && el.value !== el.defaultValue;
    });
  } catch {
    return false;
  }
};

const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ variant = 'dark', reload = true, className = '' }) => {
  const { i18n } = useTranslation();
  const code = (i18n.language || 'en').slice(0, 2);
  const current = LANGS.find((l) => l.code === code) ?? LANGS[0];
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left?: number; right?: number }>({ top: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';

  // The menu lives in <body> (fixed), so headers with overflow:hidden never clip it.
  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const place = () => {
      const r = btnRef.current!.getBoundingClientRect();
      const next = isRtl
        ? { top: r.bottom + 6, left: Math.max(8, r.left) }
        : { top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) };
      setPos((cur) => (cur.top === next.top && cur.left === next.left && cur.right === next.right ? cur : next));
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, isRtl]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(false); btnRef.current?.focus(); }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    menuRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (lng: string) => {
    setOpen(false);
    if (lng === current.code) return;
    const keep = hasUnsavedInput();
    // i18n.ts flips <html dir/lang>, the Arabic font and the Accept-Language header itself;
    // the reload only re-fetches text that comes from the database.
    i18n.changeLanguage(lng).then(() => {
      if (reload && !keep) window.location.reload();
    });
  };

  const onMenuKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
    items[next]?.focus();
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`sl-lang sl-lang--${variant} ${className}`.trim()}
        onClick={() => setOpen((o) => !o)}
        title={`${LANGS[0].hint} · ${LANGS[1].hint} · ${LANGS[2].hint}`}
        aria-label={`${current.hint}: ${current.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        lang={current.code}
      >
        <svg className="sl-lang__globe" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9M12 3c-2.6 2.6-3.8 5.6-3.8 9s1.2 6.4 3.8 9" />
        </svg>
        <span className="sl-lang__name">{current.short}</span>
        <svg className="sl-lang__caret" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" /></svg>
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          className="sl-lang-menu"
          role="menu"
          aria-label={current.hint}
          style={{ top: pos.top, left: pos.left, right: pos.right }}
          onKeyDown={onMenuKey}
        >
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              role="menuitemradio"
              aria-checked={l.code === current.code}
              className="sl-lang-menu__item"
              lang={l.code}
              dir={l.code === 'ar' ? 'rtl' : 'ltr'}
              onClick={() => choose(l.code)}
            >
              <span className="sl-lang-menu__name">{l.name}</span>
              {l.code === current.code && (
                <svg className="sl-lang-menu__check" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 5" /></svg>
              )}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
};

export default LanguageSwitcher;
