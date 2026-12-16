import React from 'react';
import { useTranslation } from 'react-i18next';
import './languageSwitcher.css';

/**
 * One tap switches the language. The button always names the OTHER language, written in
 * that language ("العربية" on the English site, "English" on the Arabic site), so a visitor
 * who can't read the current page still recognises their own language. No flags: neither
 * the UK nor the Saudi flag says "Morocco", and a flag alone was not understood.
 */
const TARGET = {
  en: { code: 'ar', name: 'العربية', hint: 'التبديل إلى العربية' },
  ar: { code: 'en', name: 'English', hint: 'Switch to English' },
} as const;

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
  const target = (i18n.language || 'en').startsWith('ar') ? TARGET.ar : TARGET.en;

  const onClick = () => {
    const keep = hasUnsavedInput();
    // i18n.ts flips <html dir/lang>, the Arabic font and the Accept-Language header itself;
    // the reload only re-fetches text that comes from the database.
    i18n.changeLanguage(target.code).then(() => {
      if (reload && !keep) window.location.reload();
    });
  };

  return (
    <button
      type="button"
      className={`sl-lang sl-lang--${variant} ${className}`.trim()}
      onClick={onClick}
      title={target.hint}
      aria-label={target.hint}
      lang={target.code}
    >
      <svg className="sl-lang__globe" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9M12 3c-2.6 2.6-3.8 5.6-3.8 9s1.2 6.4 3.8 9" />
      </svg>
      <span className="sl-lang__name">{target.name}</span>
    </button>
  );
};

export default LanguageSwitcher;
