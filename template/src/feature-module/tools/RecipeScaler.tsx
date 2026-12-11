/**
 * Recipe Scaling Calculator | حاسبة تكبير وتصغير الوصفات (/tools/recipe-scaling).
 *
 * Type or paste a recipe, choose how to scale it (multiply, servings, another mould, the
 * ingredient you have), read every quantity at once, rounded for the kitchen. Everything is
 * computed in the browser (engine/recipeScaling.ts); the recipe is kept on this device only.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../components/LuxuryDashboardLayout';
import { useAppSelector } from '../../core/redux/hooks';
import { all_routes } from '../router/all_routes';
import { CakeShape, LIMITS, SHAPES } from './engine/cakeServings';
import {
  EXAMPLE_MOULD, EXAMPLE_RECIPE, FACTOR_NOTE, Ingredient, ScaleMode, UNITS, Unit, clampFactor,
  factorFromIngredient, factorFromMould, factorFromServings, formatAmount, parseQty, parseRecipe,
} from './engine/recipeScaling';
import { ShapeIcon } from './CakeArt';
import { hasToolAccess } from './ToolsPage';
import './tools.css';

const PUB = process.env.PUBLIC_URL || '';
const SWAN = `${PUB}/assets/img/Graphics/Graphics%20Elements-20.svg`;
const STORE = 'sl_tool_recipe_v1';
const MODES: ScaleMode[] = ['multiply', 'servings', 'mould', 'ingredient'];
const MODE_ICON: Record<ScaleMode, string> = {
  multiply: 'isax-maximize-3', servings: 'isax-people', mould: 'isax-cake', ingredient: 'isax-bag-2',
};
const PRESETS = [0.5, 1.5, 2, 3];

interface Mould { shape: CakeShape; size: number; length: number; height: number }
const DEFAULT_FROM: Mould = { shape: EXAMPLE_MOULD.shape, size: EXAMPLE_MOULD.size, length: EXAMPLE_MOULD.size, height: EXAMPLE_MOULD.height };
const DEFAULT_TO: Mould = { shape: 'round', size: 26, length: 26, height: 5 };
const MOULD_HEIGHT = { min: 2, max: 30, step: 0.5 };

interface Saved {
  items: Ingredient[]; mode: ScaleMode; factorText: string; servFrom: number; servTo: number;
  from: Mould; to: Mould; refId: number | null; haveText: string;
}

const emptyRows = (): Ingredient[] => [1, 2, 3].map((id) => ({ id, name: '', qty: '', unit: 'g' as Unit }));

function load(): Partial<Saved> {
  try {
    const raw = localStorage.getItem(STORE);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

const cm = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
const shortFactor = (f: number) => (f >= 10 ? f.toFixed(1) : f.toFixed(2)).replace(/\.?0+$/, '');

const RecipeScaler: React.FC = () => {
  const { t, i18n } = useTranslation();
  const ar = (i18n.language || '').startsWith('ar');
  const user = useAppSelector((s) => s.auth.user);
  const allowed = hasToolAccess(user);
  const tab = allowed ? 0 : -1;

  const saved = useRef(load()).current;
  const [items, setItems] = useState<Ingredient[]>(saved.items?.length ? saved.items : emptyRows());
  const [mode, setMode] = useState<ScaleMode>(saved.mode || 'multiply');
  const [factorText, setFactorText] = useState(saved.factorText || '2');
  const [servFrom, setServFrom] = useState(saved.servFrom || 8);
  const [servTo, setServTo] = useState(saved.servTo || 12);
  const [from, setFrom] = useState<Mould>(saved.from || DEFAULT_FROM);
  const [to, setTo] = useState<Mould>(saved.to || DEFAULT_TO);
  const [refId, setRefId] = useState<number | null>(saved.refId ?? null);
  const [haveText, setHaveText] = useState(saved.haveText || '');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteMsg, setPasteMsg] = useState('');
  const [copied, setCopied] = useState(false);
  const nextId = useRef(Math.max(0, ...items.map((i) => i.id)) + 1);
  const focusId = useRef<number | null>(null);

  // Keep the recipe on this device, so it is still there next time.
  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ items, mode, factorText, servFrom, servTo, from, to, refId, haveText }));
    } catch { /* private mode: nothing to keep */ }
  }, [items, mode, factorText, servFrom, servTo, from, to, refId, haveText]);

  useEffect(() => {
    if (focusId.current == null) return;
    const el = document.getElementById(`rs-name-${focusId.current}`);
    focusId.current = null;
    el?.focus();
  }, [items]);

  /** Unit label; "1 egg" rather than "1 eggs". */
  const unitName = (u: Unit, amount?: string) => (u === 'egg' && amount === '1' ? t('tools.recipe.unit.egg1', 'egg')
    : u === 'pinch' && amount && amount !== '1' ? t('tools.recipe.unit.pinches', 'pinches')
    : t(`tools.recipe.unit.${u}`, u));
  const eggs = t('tools.recipe.eggsName', 'eggs');
  const display = (i: Ingredient) => i.name.trim() || (i.unit === 'egg' ? eggs : t('tools.recipe.unnamed', 'Ingredient'));

  const valid = items.filter((i) => parseQty(i.qty) > 0);
  const ref = valid.find((i) => i.id === refId) || null;

  const factor = useMemo(() => {
    switch (mode) {
      case 'multiply': return clampFactor(parseQty(factorText));
      case 'servings': return clampFactor(factorFromServings(servFrom, servTo));
      case 'mould': return clampFactor(factorFromMould(from.shape, from, to.shape, to));
      case 'ingredient': return ref ? clampFactor(factorFromIngredient(parseQty(ref.qty), parseQty(haveText))) : 1;
      default: return 1;
    }
  }, [mode, factorText, servFrom, servTo, from, to, ref, haveText]);

  const scaled = valid.map((i) => ({ item: i, from: formatAmount(parseQty(i.qty), i.unit), to: formatAmount(parseQty(i.qty) * factor, i.unit) }));
  const halfEggs = scaled.filter((r) => r.to.eggGrams);

  // ── editing ──
  const update = (id: number, patch: Partial<Ingredient>) => setItems((p) => p.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  const addRow = () => {
    const id = nextId.current++;
    focusId.current = id;
    setItems((p) => [...p, { id, name: '', qty: '', unit: 'g' }]);
  };
  const removeRow = (id: number) => setItems((p) => (p.length > 1 ? p.filter((i) => i.id !== id) : [{ ...p[0], name: '', qty: '' }]));
  const clearAll = () => { setItems(emptyRows()); nextId.current = 4; setRefId(null); setHaveText(''); };
  const loadExample = () => {
    const rows = EXAMPLE_RECIPE.map((e, k) => ({ id: k + 1, name: t(`tools.recipe.example.${e.key}`, e.key), qty: e.qty, unit: e.unit }));
    nextId.current = rows.length + 1;
    setItems(rows);
    setFrom(DEFAULT_FROM);
    setRefId(null); setHaveText('');
  };
  const importPaste = () => {
    const rows = parseRecipe(pasteText);
    if (!rows.length) { setPasteMsg(t('tools.recipe.pasteNone', 'No quantities found. Put one ingredient per line, e.g. "250 g flour".')); return; }
    const start = nextId.current;
    nextId.current += rows.length;
    setItems(rows.map((r, k) => ({ ...r, id: start + k })));
    setRefId(null); setHaveText('');
    setPasteOpen(false); setPasteText(''); setPasteMsg('');
  };

  const copy = async () => {
    const head = `${t('tools.recipe.title', 'Recipe Scaling Calculator')} — SARALÖWE Academy (×${shortFactor(factor)})`;
    const lines = [head, ...scaled.map((r) => `• ${display(r.item)}: ${r.to.text} ${unitName(r.to.unit, r.to.text)}${r.to.eggGrams ? ` (≈ ${r.to.eggGrams} g)` : ''}`)];
    const text = lines.join('\n');
    try { await navigator.clipboard.writeText(text); } catch {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } finally { document.body.removeChild(ta); }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const stepper = (value: number, set: (n: number) => void, min: number, max: number, label: string) => (
    <div className="rs-stepper" dir="ltr">
      <button type="button" className="ck-slider__btn" tabIndex={tab} aria-label={t('tools.cake.less', 'Less')}
              disabled={value <= min} onClick={() => set(Math.max(min, value - 1))}>−</button>
      <input type="text" inputMode="numeric" tabIndex={tab} aria-label={label} value={value || ''}
             onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ''), 10); set(Number.isFinite(n) ? Math.min(max, n) : 0); }}
             onBlur={() => { if (!value) set(min); }} />
      <button type="button" className="ck-slider__btn" tabIndex={tab} aria-label={t('tools.cake.more', 'More')}
              disabled={value >= max} onClick={() => set(Math.min(max, value + 1))}>+</button>
    </div>
  );

  const mouldPicker = (label: string, m: Mould, set: (m: Mould) => void, accent?: boolean) => {
    const long = m.shape === 'rectangle' || m.shape === 'heart';
    const rows: { key: 'size' | 'length' | 'height'; label: string; lim: { min: number; max: number; step: number } }[] = [
      { key: 'size', label: t(`tools.recipe.mouldSize.${m.shape}`, 'Size'), lim: LIMITS.size },
      ...(long ? [{ key: 'length' as const, label: t('tools.cake.dim.length', 'Length'), lim: LIMITS.size }] : []),
      { key: 'height', label: t('tools.recipe.batterHeight', 'Height'), lim: MOULD_HEIGHT },
    ];
    return (
      <div className={`rs-mould${accent ? ' rs-mould--to' : ''}`}>
        <h3>{label}</h3>
        <div className="rs-mould__shapes" role="radiogroup" aria-label={label}>
          {SHAPES.map((s) => (
            <button key={s} type="button" role="radio" aria-checked={m.shape === s} tabIndex={tab} title={t(`tools.cake.shape.${s}`, s)}
                    className={`ck-shape rs-mini${m.shape === s ? ' is-on' : ''}`} onClick={() => set({ ...m, shape: s })}>
              <ShapeIcon shape={s} />
              <span>{t(`tools.cake.shape.${s}`, s)}</span>
            </button>
          ))}
        </div>
        {rows.map((r) => {
          const v = m[r.key];
          const pct = ((v - r.lim.min) / (r.lim.max - r.lim.min)) * 100;
          return (
            <div key={r.key} className="ck-slider">
              <div className="ck-slider__head">
                <label htmlFor={`rs-${label}-${r.key}`}>{r.label}</label>
                <span className="ck-slider__value" dir="ltr"><b>{cm(v)}</b> cm</span>
              </div>
              <div className="ck-slider__row" dir="ltr">
                <button type="button" className="ck-slider__btn" tabIndex={tab} aria-label={t('tools.cake.less', 'Less')}
                        disabled={v <= r.lim.min} onClick={() => set({ ...m, [r.key]: Math.max(r.lim.min, v - r.lim.step) })}>−</button>
                <input id={`rs-${label}-${r.key}`} type="range" min={r.lim.min} max={r.lim.max} step={r.lim.step} value={v} tabIndex={tab}
                       style={{ ['--ck-fill' as string]: `${pct}%` }}
                       onChange={(e) => set({ ...m, [r.key]: Number(e.target.value) })} />
                <button type="button" className="ck-slider__btn" tabIndex={tab} aria-label={t('tools.cake.more', 'More')}
                        disabled={v >= r.lim.max} onClick={() => set({ ...m, [r.key]: Math.min(r.lim.max, v + r.lim.step) })}>+</button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <LuxuryDashboardLayout>
      <div className={`ck rs${allowed ? '' : ' ck--locked'}`} dir={ar ? 'rtl' : 'ltr'}>
        <header className="ck-hero">
          <img src={SWAN} alt="" className="ck-hero__swan" aria-hidden="true" />
          <div className="ck-hero__text">
            <Link to={all_routes.tools} className="ck-hero__crumb"><i className="isax isax-element-3" /> {t('tools.title', 'Tools')}</Link>
            <h1>{t('tools.recipe.title', 'Recipe Scaling Calculator')}</h1>
            <p>{t('tools.recipe.lead', 'Write or paste your recipe, choose how to scale it, and get every quantity at once, ready to weigh.')}</p>
          </div>
        </header>

        <div className="ck-body rs-layout" aria-hidden={!allowed}>
          <div className="rs-inputs">
          {/* 1. recipe */}
          <section className="ck-card rs-recipe">
            <div className="rs-recipe__head">
              <h2><span className="ck-step">1</span>{t('tools.recipe.yourRecipe', 'Your recipe')}</h2>
              <div className="rs-recipe__tools">
                <button type="button" className="rs-link" tabIndex={tab} onClick={() => { setPasteOpen((o) => !o); setPasteMsg(''); }}>
                  <i className="isax isax-clipboard-text" /> {t('tools.recipe.paste', 'Paste a recipe')}
                </button>
                <button type="button" className="rs-link" tabIndex={tab} onClick={loadExample}>
                  <i className="isax isax-book-1" /> {t('tools.recipe.example.button', 'Try an example')}
                </button>
                {valid.length > 0 && (
                  <button type="button" className="rs-link rs-link--muted" tabIndex={tab} onClick={clearAll}>
                    <i className="isax isax-trash" /> {t('tools.recipe.clear', 'Clear')}
                  </button>
                )}
              </div>
            </div>

            {pasteOpen && (
              <div className="rs-paste">
                <label htmlFor="rs-paste">{t('tools.recipe.pasteLabel', 'Paste your ingredients, one per line')}</label>
                <textarea id="rs-paste" rows={6} tabIndex={tab} value={pasteText} onChange={(e) => setPasteText(e.target.value)}
                          placeholder={t('tools.recipe.pastePlaceholder', '250 g flour\n4 eggs\n120 g sugar\n1/2 tsp salt')} />
                <div className="rs-paste__foot">
                  <button type="button" className="ck-btn ck-btn--burg" tabIndex={tab} disabled={!pasteText.trim()} onClick={importPaste}>
                    {t('tools.recipe.pasteUse', 'Use these ingredients')}
                  </button>
                  <span>{pasteMsg || t('tools.recipe.pasteHint', 'Your current list will be replaced.')}</span>
                </div>
              </div>
            )}

            <div className="rs-rows">
              <div className="rs-row rs-row--head" aria-hidden="true">
                <span>{t('tools.recipe.ingredient', 'Ingredient')}</span>
                <span>{t('tools.recipe.quantity', 'Quantity')}</span>
                <span>{t('tools.recipe.unitLabel', 'Unit')}</span>
                <span />
              </div>
              {items.map((i, k) => (
                <div key={i.id} className="rs-row">
                  <input id={`rs-name-${i.id}`} className="rs-row__name" type="text" tabIndex={tab} value={i.name}
                         aria-label={`${t('tools.recipe.ingredient', 'Ingredient')} ${k + 1}`}
                         placeholder={t('tools.recipe.namePlaceholder', 'e.g. flour')}
                         onChange={(e) => update(i.id, { name: e.target.value })} />
                  <input className={`rs-row__qty${i.qty && !(parseQty(i.qty) > 0) ? ' is-bad' : ''}`} type="text" inputMode="decimal" dir="ltr"
                         tabIndex={tab} value={i.qty} aria-label={`${t('tools.recipe.quantity', 'Quantity')} ${k + 1}`} placeholder="0"
                         onChange={(e) => update(i.id, { qty: e.target.value.replace(/[^0-9٠-٩.,/½¼¾ ]/g, '').slice(0, 9) })}
                         onKeyDown={(e) => { if (e.key === 'Enter' && k === items.length - 1) addRow(); }} />
                  <select className="rs-row__unit" tabIndex={tab} value={i.unit} aria-label={`${t('tools.recipe.unitLabel', 'Unit')} ${k + 1}`}
                          onChange={(e) => update(i.id, { unit: e.target.value as Unit })}>
                    {UNITS.map((u) => <option key={u} value={u}>{unitName(u)}</option>)}
                  </select>
                  <button type="button" className="rs-row__del" tabIndex={tab} aria-label={t('tools.recipe.remove', 'Remove')}
                          onClick={() => removeRow(i.id)}><i className="isax isax-close-circle" /></button>
                </div>
              ))}
            </div>
            <button type="button" className="rs-add" tabIndex={tab} onClick={addRow}>
              <i className="isax isax-add" /> {t('tools.recipe.add', 'Add an ingredient')}
            </button>
          </section>

          {/* 2. how to scale */}
          <section className="ck-card rs-how">
            <h2><span className="ck-step">2</span>{t('tools.recipe.how', 'How do you want to scale it?')}</h2>
            <div className="rs-modes" role="tablist">
              {MODES.map((m) => (
                <button key={m} type="button" role="tab" aria-selected={mode === m} tabIndex={tab}
                        className={`rs-mode${mode === m ? ' is-on' : ''}`} onClick={() => setMode(m)}>
                  <i className={`isax ${MODE_ICON[m]}`} />
                  <b>{t(`tools.recipe.mode.${m}`, m)}</b>
                  <small>{t(`tools.recipe.modeSub.${m}`, '')}</small>
                </button>
              ))}
            </div>

            <div className="rs-panel">
              {mode === 'multiply' && (
                <div className="rs-multiply">
                  <div className="rs-chips">
                    {PRESETS.map((p) => (
                      <button key={p} type="button" tabIndex={tab} dir="ltr"
                              className={`ck-chip${parseQty(factorText) === p ? ' is-on' : ''}`} onClick={() => setFactorText(String(p))}>
                        {p === 0.5 ? '½' : `×${p}`}
                      </button>
                    ))}
                  </div>
                  <label className="rs-field">
                    <span>{t('tools.recipe.customFactor', 'Or type a number')}</span>
                    <span className="rs-field__box" dir="ltr">
                      <b>×</b>
                      <input type="text" inputMode="decimal" tabIndex={tab} value={factorText}
                             onChange={(e) => setFactorText(e.target.value.replace(/[^0-9٠-٩.,/]/g, '').slice(0, 6))} />
                    </span>
                  </label>
                </div>
              )}

              {mode === 'servings' && (
                <div className="rs-servings">
                  <div className="rs-field">
                    <span>{t('tools.recipe.servFrom', 'The recipe serves')}</span>
                    {stepper(servFrom, setServFrom, 1, 999, t('tools.recipe.servFrom', 'The recipe serves'))}
                  </div>
                  <i className="isax isax-arrow-right-3 rs-arrow ck-flip" aria-hidden="true" />
                  <div className="rs-field">
                    <span>{t('tools.recipe.servTo', 'I need')}</span>
                    {stepper(servTo, setServTo, 1, 999, t('tools.recipe.servTo', 'I need'))}
                  </div>
                </div>
              )}

              {mode === 'mould' && (
                <>
                  <div className="rs-moulds">
                    {mouldPicker(t('tools.recipe.mouldFrom', 'Mould in the recipe'), from, setFrom)}
                    <i className="isax isax-arrow-right-3 rs-arrow ck-flip" aria-hidden="true" />
                    {mouldPicker(t('tools.recipe.mouldTo', 'My mould'), to, setTo, true)}
                  </div>
                  <p className="ck-hint"><i className="isax isax-info-circle" /> {t('tools.recipe.mouldHint', 'Height is the height of batter or cake in the mould. Same height in both? Leave it equal.')}</p>
                </>
              )}

              {mode === 'ingredient' && (
                valid.length ? (
                  <div className="rs-servings">
                    <label className="rs-field">
                      <span>{t('tools.recipe.refIngredient', 'The ingredient I have')}</span>
                      <select className="rs-select" tabIndex={tab} value={ref ? ref.id : ''}
                              onChange={(e) => setRefId(e.target.value ? Number(e.target.value) : null)}>
                        <option value="">{t('tools.recipe.choose', 'Choose…')}</option>
                        {valid.map((i) => (
                          <option key={i.id} value={i.id}>{display(i)} ({i.qty} {unitName(i.unit)})</option>
                        ))}
                      </select>
                    </label>
                    <label className="rs-field">
                      <span>{t('tools.recipe.have', 'How much I have')}</span>
                      <span className="rs-field__box" dir="ltr">
                        <input type="text" inputMode="decimal" tabIndex={tab} value={haveText} disabled={!ref} placeholder="0"
                               onChange={(e) => setHaveText(e.target.value.replace(/[^0-9٠-٩.,/½]/g, '').slice(0, 8))} />
                        <b>{ref ? unitName(ref.unit) : ''}</b>
                      </span>
                    </label>
                  </div>
                ) : (
                  <p className="ck-hint">{t('tools.recipe.needRecipe', 'Write your recipe first (step 1), then choose the ingredient you have.')}</p>
                )
              )}
            </div>
          </section>

          </div>

          {/* 3. result */}
          <section className="ck-results rs-result" aria-live="polite">
            <img src={SWAN} alt="" className="ck-results__swan" aria-hidden="true" />
            <div className="rs-result__head">
              <h2><span className="ck-step ck-step--light">3</span>{t('tools.recipe.result', 'Your new recipe')}</h2>
              <div className="rs-factor" dir="ltr"><small>×</small><b key={shortFactor(factor)}>{shortFactor(factor)}</b></div>
            </div>

            {scaled.length ? (
              <ul className="rs-list">
                {scaled.map((r) => (
                  <li key={r.item.id}>
                    <span className="rs-list__name">{display(r.item)}</span>
                    <span className="rs-list__was"><span dir="ltr">{r.from.text}</span> {unitName(r.from.unit, r.from.text)}</span>
                    <span className="rs-list__now">
                      <span className="rs-list__qty"><b dir="ltr">{r.to.text}</b> {unitName(r.to.unit, r.to.text)}</span>
                      {r.to.eggGrams ? <small dir="ltr">≈ {r.to.eggGrams} g</small> : null}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rs-empty">{t('tools.recipe.empty', 'Your scaled quantities appear here as soon as your recipe has a quantity.')}</p>
            )}

            {(halfEggs.length > 0 || factor > FACTOR_NOTE.high || factor < FACTOR_NOTE.low || mode === 'ingredient') && scaled.length > 0 && (
              <div className="ck-notes">
                {halfEggs.length > 0 && <p><i className="isax isax-info-circle" /> {t('tools.recipe.eggNote', 'Half eggs: beat the eggs and weigh them. One egg without shell ≈ 50 g.')}</p>}
                {(factor > FACTOR_NOTE.high || factor < FACTOR_NOTE.low) && <p><i className="isax isax-timer-1" /> {t('tools.recipe.bakeNote', 'Baking time and oven temperature do not scale like the recipe: watch the bake and test with a skewer.')}</p>}
                {mode === 'ingredient' && ref && !(parseQty(haveText) > 0) && <p><i className="isax isax-edit-2" /> {t('tools.recipe.typeHave', 'Type how much you have to scale the whole recipe.')}</p>}
              </div>
            )}

            <div className="ck-actions">
              <button type="button" className="ck-btn ck-btn--gold" tabIndex={tab} disabled={!scaled.length} onClick={copy}>
                <i className={`isax ${copied ? 'isax-tick-circle' : 'isax-document-text'}`} /> {copied ? t('tools.cake.copied', 'Copied') : t('tools.recipe.copy', 'Copy the recipe')}
              </button>
            </div>
            <p className="ck-disclaimer">{t('tools.recipe.saved', 'Your recipe stays on this device, so it is still here next time.')}</p>
          </section>
        </div>

        {!allowed && (
          <div className="ck-lock" role="dialog" aria-labelledby="rs-lock-title">
            <div className="ck-lock__card">
              <span className="ck-lock__icon"><i className="isax isax-crown-1" /></span>
              <h2 id="rs-lock-title">{t('tools.lockTitle', 'A tool for our members')}</h2>
              <p>{t('tools.lockText', 'The pastry tools are included in the SARALÖWE membership, with every course, live and certificate.')}</p>
              <Link to={all_routes.pricingPlan} className="ck-btn ck-btn--gold">{t('tools.lockCta', 'Become a member')}</Link>
            </div>
          </div>
        )}
      </div>
    </LuxuryDashboardLayout>
  );
};

export default RecipeScaler;
