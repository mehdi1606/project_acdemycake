/** Small building blocks shared by the My Business sections. */
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Book, Line, unitCost, baseUnit, fmtQty, BaseUnit } from './engine/business';
import { readNum } from './store';

export const useFmt = (currency = 'MAD') => {
  const { i18n } = useTranslation();
  const fr = (i18n.language || '').startsWith('fr');
  const loc = fr ? 'fr-FR' : 'en-US';
  const f2 = new Intl.NumberFormat(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const f0 = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 });
  const fx = new Intl.NumberFormat(loc, { maximumFractionDigits: 2 });
  const f4 = new Intl.NumberFormat(loc, { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  const cur = currency || 'MAD';
  return {
    money: (v: number) => `${f2.format(Number.isFinite(v) ? v : 0)} ${cur}`,
    money0: (v: number) => `${f0.format(Number.isFinite(v) ? v : 0)} ${cur}`,
    small: (v: number) => `${f4.format(Number.isFinite(v) ? v : 0)} ${cur}`,
    n: (v: number) => fx.format(Number.isFinite(v) ? v : 0),
    pct: (v: number) => `${fx.format(Math.round((Number.isFinite(v) ? v : 0) * 1000) / 10)} %`,
    qty: (v: number, u: BaseUnit) => { const q = fmtQty(v, u); return `${fx.format(q.v)} ${q.u}`; },
    minutes: (m: number) => { const h = Math.floor(m / 60); const r = Math.round(m - h * 60); return h > 0 ? `${h} h ${r ? `${r} min` : ''}`.trim() : `${r} min`; },
    cur,
  };
};
export type Fmt = ReturnType<typeof useFmt>;

/** Numeric input that accepts Arabic digits and decimal commas. */
export const NumField: React.FC<{
  label: string; value?: number; onChange: (v: number | undefined) => void; suffix?: string; help?: string;
  placeholder?: string; id?: string; small?: boolean; autoFocus?: boolean;
}> = ({ label, value, onChange, suffix, help, placeholder, id, small, autoFocus }) => {
  const [text, setText] = useState(value === undefined || value === null ? '' : String(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) { last.current = value; setText(value === undefined || value === null ? '' : String(value)); }
  }, [value]);
  const bad = text.trim() !== '' && readNum(text) === undefined;
  return (
    <label className={`bz-field${small ? ' bz-field--sm' : ''}`} htmlFor={id}>
      <span className="bz-label">{label}</span>
      <span className={`bz-box${bad ? ' is-bad' : ''}`}>
        <input id={id} inputMode="decimal" autoComplete="off" value={text} placeholder={placeholder} autoFocus={autoFocus}
          onChange={(e) => { setText(e.target.value); const v = readNum(e.target.value); last.current = v; onChange(v); }} />
        {suffix && <i>{suffix}</i>}
      </span>
      {help && <span className="bz-help">{help}</span>}
    </label>
  );
};

export const TextField: React.FC<{ label: string; value?: string; onChange: (v: string) => void; placeholder?: string; area?: boolean; id?: string; autoFocus?: boolean; type?: string }> =
  ({ label, value, onChange, placeholder, area, id, autoFocus, type }) => (
    <label className="bz-field" htmlFor={id}>
      <span className="bz-label">{label}</span>
      {area
        ? <textarea id={id} className="bz-input bz-input--area" value={value || ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        : <input id={id} type={type || 'text'} className="bz-input" value={value || ''} placeholder={placeholder} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );

export const SelectField: React.FC<{ label: string; value?: string; onChange: (v: string) => void; options: { value: string; label: string }[]; placeholder?: string; id?: string }> =
  ({ label, value, onChange, options, placeholder, id }) => (
    <label className="bz-field" htmlFor={id}>
      <span className="bz-label">{label}</span>
      <select id={id} className={`bz-input${value ? '' : ' is-empty'}`} value={value || ''} onChange={(e) => onChange(e.target.value)}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );

/** True inside the "coming soon" trailer: screens open their first example and panels show inline. */
export const TrailerMode = createContext(false);

/** Editing panel: a centred dialog on desktop, a full sheet on phones. */
export const Sheet: React.FC<{
  title: string; onClose: () => void; onSave?: () => void; onDelete?: () => void; saving?: boolean; canSave?: boolean;
  children: React.ReactNode; aside?: React.ReactNode; wide?: boolean;
}> = ({ title, onClose, onSave, onDelete, saving, canSave = true, children, aside, wide }) => {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState(false);
  const trailer = useContext(TrailerMode);
  useEffect(() => {
    if (trailer) return; // a picture inside the trailer: no keyboard, no scroll lock
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    document.body.classList.add('bz-noscroll');
    return () => { window.removeEventListener('keydown', k); document.body.classList.remove('bz-noscroll'); };
  }, [onClose, trailer]);
  return (
    <div className={`bz-sheet${trailer ? ' bz-sheet--inline' : ''}`} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`bz-sheet__card${wide ? ' bz-sheet__card--wide' : ''}`}>
        <header className="bz-sheet__head">
          <h2>{title}</h2>
          <button type="button" className="bz-icon" onClick={onClose} aria-label={t('biz.close', 'Close')}><i className="isax isax-close-circle" /></button>
        </header>
        <div className={`bz-sheet__body${aside ? ' has-aside' : ''}`}>
          <div className="bz-sheet__form">{children}</div>
          {aside && <aside className="bz-sheet__aside">{aside}</aside>}
        </div>
        <footer className="bz-sheet__foot">
          {onDelete && (confirm
            ? <span className="bz-confirm">{t('biz.sure', 'Delete for good?')}
                <button type="button" className="bz-btn bz-btn--danger" onClick={onDelete} disabled={saving}>{t('biz.yesDelete', 'Yes, delete')}</button>
                <button type="button" className="bz-btn bz-btn--ghost" onClick={() => setConfirm(false)}>{t('biz.no', 'No')}</button>
              </span>
            : <button type="button" className="bz-btn bz-btn--ghost bz-btn--del" onClick={() => setConfirm(true)}><i className="isax isax-trash" /> {t('biz.delete', 'Delete')}</button>)}
          <span className="bz-grow" />
          <button type="button" className="bz-btn bz-btn--ghost" onClick={onClose}>{t('biz.cancel', 'Cancel')}</button>
          {onSave && <button type="button" className="bz-btn bz-btn--primary" onClick={onSave} disabled={saving || !canSave}>
            {saving ? t('biz.saving', 'Saving…') : t('biz.save', 'Save')}</button>}
        </footer>
      </div>
    </div>
  );
};

export const Empty: React.FC<{ icon: string; title: string; text: string; action?: React.ReactNode }> = ({ icon, title, text, action }) => (
  <div className="bz-empty">
    <span className="bz-empty__icon"><i className={`isax ${icon}`} /></span>
    <h3>{title}</h3>
    <p>{text}</p>
    {action}
  </div>
);

export const SectionHead: React.FC<{ title: string; lead?: string; children?: React.ReactNode }> = ({ title, lead, children }) => (
  <div className="bz-head">
    <div>
      <h2>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
    {children && <div className="bz-head__tools">{children}</div>}
  </div>
);

export const Search: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => {
  const { t } = useTranslation();
  return (
    <span className="bz-search">
      <i className="isax isax-search-normal-1" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={t('biz.search', 'Search')} aria-label={t('biz.search', 'Search')} />
    </span>
  );
};

export const match = (q: string, ...fields: (string | undefined)[]) => {
  const s = q.trim().toLowerCase();
  return !s || fields.some((f) => (f || '').toLowerCase().includes(s));
};

/** Ingredient and preparation lines of a preparation or a recipe, with live cost. */
export const LinesEditor: React.FC<{ book: Book; lines: Line[]; onChange: (l: Line[]) => void; fmt: Fmt; selfId?: string }> =
  ({ book, lines, onChange, fmt, selfId }) => {
    const { t } = useTranslation();
    const ings = Array.from(book.ing.values()).sort((a, b) => a.name.localeCompare(b.name));
    const preps = Array.from(book.prep.values()).filter((p) => p.id !== selfId).sort((a, b) => a.name.localeCompare(b.name));
    const set = (i: number, patch: Partial<Line>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
    const unitOf = (l: Line): string => {
      if (l.kind === 'preparation') return 'g';
      const ing = book.ing.get(l.refId);
      return ing ? baseUnit(ing.packUnit) : 'g';
    };
    const costOf = (l: Line) => book.lines([l], 1).materials;
    return (
      <div className="bz-lines">
        {lines.length === 0 && <p className="bz-help">{t('biz.lines.none', 'Add the ingredients and bases this one uses.')}</p>}
        {lines.map((l, i) => (
          <div className="bz-line" key={i}>
            <select className={`bz-input${l.refId ? '' : ' is-empty'}`} value={l.refId ? `${l.kind}:${l.refId}` : ''} aria-label={t('biz.lines.item', 'Ingredient or base')}
              onChange={(e) => { const [k, id] = e.target.value.split(':'); set(i, { kind: k as Line['kind'], refId: id }); }}>
              <option value="">{t('biz.lines.choose', 'Choose…')}</option>
              {ings.length > 0 && <optgroup label={t('biz.nav.pantry', 'Pantry')}>
                {ings.map((x) => <option key={x.id} value={`ingredient:${x.id}`}>{x.name}</option>)}</optgroup>}
              {preps.length > 0 && <optgroup label={t('biz.nav.preparations', 'Preparations')}>
                {preps.map((x) => <option key={x.id} value={`preparation:${x.id}`}>{x.name}</option>)}</optgroup>}
            </select>
            <span className="bz-box bz-box--qty">
              <QtyInput value={l.qty} onChange={(v) => set(i, { qty: v ?? 0 })} />
              <i>{unitOf(l)}</i>
            </span>
            <b className="bz-line__cost" dir="ltr">{l.refId ? fmt.money(costOf(l)) : '—'}</b>
            <button type="button" className="bz-icon" onClick={() => onChange(lines.filter((_, j) => j !== i))} aria-label={t('biz.remove', 'Remove')}>
              <i className="isax isax-minus-cirlce" /></button>
          </div>
        ))}
        <button type="button" className="bz-add" onClick={() => onChange([...lines, { kind: 'ingredient', refId: '', qty: 0 }])}>
          <i className="isax isax-add-circle" /> {t('biz.lines.add', 'Add a line')}</button>
      </div>
    );
  };

export const QtyInput: React.FC<{ value?: number; onChange: (v: number | undefined) => void; label?: string }> = ({ value, onChange, label }) => {
  const [text, setText] = useState(value ? String(value) : '');
  const last = useRef(value);
  useEffect(() => { if (value !== last.current) { last.current = value; setText(value ? String(value) : ''); } }, [value]);
  return <input inputMode="decimal" value={text} aria-label={label} onChange={(e) => { setText(e.target.value); const v = readNum(e.target.value); last.current = v; onChange(v); }} />;
};

export const Stat: React.FC<{ label: string; value: string; sub?: string; tone?: 'good' | 'bad' | 'gold' }> = ({ label, value, sub, tone }) => (
  <div className={`bz-stat${tone ? ` bz-stat--${tone}` : ''}`}>
    <span>{label}</span>
    <b dir="ltr">{value}</b>
    {sub && <small>{sub}</small>}
  </div>
);

export const unitPrice = (i: Parameters<typeof unitCost>[0]) => unitCost(i);
