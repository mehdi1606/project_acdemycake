/**
 * A comment box that tags members: type @ and the start of a name, pick the person, and their
 * full name is written as "@Full Name". The parent keeps the list of tagged people and sends
 * the ids of those still present in the text (see mentionIdsIn).
 */
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { communityService } from '../../services/api/community.service';
import { CommentMention } from '../../services/api/types';
import { getFileUrl, getImageUrl } from '../../environment';
import './comments.css';

type Member = { id: string; fullName: string; avatarUrl?: string | null; role?: string };

export const mentionIdsIn = (text: string, mentions: CommentMention[]) =>
  Array.from(new Set(mentions.filter((m) => text.includes('@' + m.name)).map((m) => m.id)));

interface Props {
  value: string;
  onChange: (v: string) => void;
  mentions: CommentMention[];
  onMentionsChange: (m: CommentMention[]) => void;
  /** Enter sends (Shift+Enter makes a new line). */
  onSubmit?: () => void;
  placeholder?: string;
  rows?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
}

const MentionInput: React.FC<Props> = ({ value, onChange, mentions, onMentionsChange, onSubmit, placeholder, rows = 2, autoFocus, disabled, className, style, inputRef }) => {
  const { t } = useTranslation();
  const ownRef = useRef<HTMLTextAreaElement>(null);
  const ref = inputRef ?? ownRef;
  const [query, setQuery] = useState<{ start: number; text: string } | null>(null);
  const [results, setResults] = useState<Member[]>([]);
  const [active, setActive] = useState(0);
  const seq = useRef(0);

  useEffect(() => {
    if (autoFocus && ref.current) {
      const el = ref.current;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus]);

  useEffect(() => {
    if (!query || query.text.trim().length < 1) { setResults([]); return; }
    const mine = ++seq.current;
    const h = window.setTimeout(() => {
      communityService.searchMembers(query.text.trim(), 6)
        .then((r) => { if (mine === seq.current) { setResults(r); setActive(0); } })
        .catch(() => { if (mine === seq.current) setResults([]); });
    }, 180);
    return () => window.clearTimeout(h);
  }, [query]);

  const detect = (text: string, caret: number) => {
    const before = text.slice(0, caret);
    const m = /(^|\s)@([^@\n]{0,30})$/.exec(before);
    if (!m || (m[2].match(/ /g) || []).length > 2) { setQuery(null); return; }
    setQuery({ start: caret - m[2].length - 1, text: m[2] });
  };

  const pick = (u: Member) => {
    if (!query || !ref.current) return;
    const caret = ref.current.selectionStart ?? value.length;
    const insert = '@' + u.fullName + ' ';
    const next = value.slice(0, query.start) + insert + value.slice(caret);
    onChange(next);
    if (!mentions.some((m) => m.id === u.id)) onMentionsChange([...mentions, { id: u.id, name: u.fullName }]);
    setQuery(null); setResults([]);
    const pos = query.start + insert.length;
    window.requestAnimationFrame(() => { ref.current?.focus(); ref.current?.setSelectionRange(pos, pos); });
  };

  const open = !!query && results.length > 0;

  return (
    <div className="cm-input">
      <textarea
        ref={ref}
        rows={rows}
        className={className}
        style={style}
        value={value}
        disabled={disabled}
        placeholder={placeholder ?? t('comments.placeholder', 'Write a comment… type @ to tag someone')}
        onChange={(e) => { onChange(e.target.value); detect(e.target.value, e.target.selectionStart ?? e.target.value.length); }}
        onClick={(e) => detect(value, (e.target as HTMLTextAreaElement).selectionStart ?? value.length)}
        onBlur={() => window.setTimeout(() => setQuery(null), 150)}
        onKeyDown={(e) => {
          if (open) {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % results.length); return; }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a - 1 + results.length) % results.length); return; }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(results[active]); return; }
            if (e.key === 'Escape') { e.preventDefault(); setQuery(null); return; }
          }
          if (e.key === 'Enter' && !e.shiftKey && onSubmit) { e.preventDefault(); onSubmit(); }
        }}
        dir="auto"
        aria-autocomplete="list"
        aria-expanded={open}
      />
      {open && (
        <ul className="cm-suggest" role="listbox">
          {results.map((u, i) => (
            <li key={u.id} role="option" aria-selected={i === active}>
              <button type="button" className={i === active ? 'is-active' : ''} onMouseDown={(e) => { e.preventDefault(); pick(u); }}>
                <span className="cm-suggest__ph">
                  {u.fullName.charAt(0)}
                  {u.avatarUrl && <img src={getImageUrl(u.avatarUrl, 256) ?? u.avatarUrl} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
                </span>
                <span>{u.fullName}</span>
                {u.role && u.role !== 'STUDENT' && <small>{t(`comments.role.${u.role}`, u.role === 'ADMIN' ? 'Admin' : 'Chef')}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default MentionInput;
