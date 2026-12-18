/**
 * Gelatin Converter | محوّل الجيلاتين (/tools/gelatin).
 *
 * "My recipe uses…" → "I have…": converts between powder, sheets and a hydrated gelatin mass
 * and between Bloom strengths, and gives the dry weight, the cold water and the sheet count.
 * All maths lives in engine/gelatin.ts (unit-tested); this page only collects inputs and shows
 * the results that apply to the chosen gelatin. Inputs stay on this device.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../components/LuxuryDashboardLayout';
import { useAppSelector } from '../../core/redux/hooks';
import { all_routes } from '../router/all_routes';
import {
  BLOOMS, DEFAULT_RATIO, GelatinError, GelatinResult, RATIOS, SHEET_GRADES, SourceType, TargetType,
  convertGelatin, formatGrams, parseDecimal, strengthChange,
} from './engine/gelatin';
import { hasToolAccess } from './ToolsPage';
import { GelArt, Kind } from './GelArt';
import './tools.css';
import './gelatin.css';

const PUB = process.env.PUBLIC_URL || '';
const SWAN = `${PUB}/assets/img/Graphics/Graphics%20Elements-20.svg`;
const STORE = 'sl_tool_gelatin_v1';
const CUSTOM = 'custom';


interface Side {
  type: Kind;
  qty: string;            // source only
  unit: 'GRAMS' | 'SHEET_COUNT'; // source sheets only
  bloom: string;          // '' (not chosen) | one of BLOOMS | 'custom'
  bloomCustom: string;
  sheet: string;          // grams per sheet
  ratio: string;          // '5' | '6' | '7' | 'custom'
  ratioCustom: string;
}

const blank = (type: Kind): Side => ({
  type, qty: '', unit: 'GRAMS', bloom: '', bloomCustom: '', sheet: '', ratio: String(DEFAULT_RATIO), ratioCustom: '',
});

function load(): { src?: Side; dst?: Side } {
  try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; }
}

/** Keep only what a decimal can contain, in any of our languages. */
const clean = (v: string, max = 8) => v.replace(/[^0-9٠-٩.,٫]/g, '').slice(0, max);
const bloomOf = (s: Side) => (s.bloom === CUSTOM ? parseDecimal(s.bloomCustom) : s.bloom ? Number(s.bloom) : NaN);
const ratioOf = (s: Side) => (s.ratio === CUSTOM ? parseDecimal(s.ratioCustom) : Number(s.ratio));

const GelatinConverter: React.FC = () => {
  const { t, i18n } = useTranslation();
  const ar = (i18n.language || '').startsWith('ar');
  const fr = (i18n.language || '').startsWith('fr');
  /** two decimals; French readers get a decimal comma */
  const fmt = (v: number) => (fr ? formatGrams(v).replace('.', ',') : formatGrams(v));
  const user = useAppSelector((s) => s.auth.user);
  const allowed = hasToolAccess(user);
  const tab = allowed ? 0 : -1;

  const saved = useRef(load()).current;
  const [src, setSrc] = useState<Side>(saved.src || blank('POWDER'));
  const [dst, setDst] = useState<Side>(saved.dst || blank('SHEETS'));
  const [gradesOpen, setGradesOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify({ src, dst })); } catch { /* private mode */ }
  }, [src, dst]);

  const patchSrc = (p: Partial<Side>) => setSrc((s) => ({ ...s, ...p }));
  const patchDst = (p: Partial<Side>) => setDst((s) => ({ ...s, ...p }));

  const g = (k: string, d: string, o?: Record<string, unknown>) => t(`tools.gelatin.${k}`, { defaultValue: d, ...o }) as string;
  const typeName = (k: Kind) => g(`type.${k}`, k === 'POWDER' ? 'Powder' : k === 'SHEETS' ? 'Sheets' : 'Gelatin mass');

  /* ── what is still missing, in the order a person fills the form ── */
  const qty = parseDecimal(src.qty);
  const sBloom = bloomOf(src);
  const tBloom = bloomOf(dst);
  const sRatio = ratioOf(src);
  const tRatio = ratioOf(dst);
  const sSheet = parseDecimal(src.sheet);
  const tSheet = parseDecimal(dst.sheet);
  const tSheetTyped = dst.sheet.trim() !== '';

  const missing: string | null = (() => {
    if (!src.qty.trim()) return g('need.qty', 'Type the quantity your recipe uses.');
    if (!(qty > 0)) return g('err.quantity', 'The quantity must be a number above zero.');
    if (src.type === 'SHEETS' && src.unit === 'SHEET_COUNT' && !(sSheet > 0)) return g('need.srcSheet', 'Type the weight of one sheet used in the recipe.');
    if (src.type === 'GELATIN_MASS' && !(sRatio > 0)) return g('need.srcRatio', 'Choose the water ratio of the recipe’s gelatin mass.');
    if (!src.bloom) return g('need.srcBloom', 'Choose the Bloom of the recipe’s gelatin.');
    if (!(sBloom > 0)) return g('err.bloom', 'The Bloom must be a number above zero.');
    if (!dst.bloom) return g('need.dstBloom', 'Choose the Bloom of the gelatin you have.');
    if (!(tBloom > 0)) return g('err.bloom', 'The Bloom must be a number above zero.');
    if (dst.type === 'POWDER' && !(tRatio > 0)) return g('err.targetRatio', 'The water ratio must be a number above zero.');
    if (dst.type === 'SHEETS' && tSheetTyped && !(tSheet > 0)) return g('err.targetSheetWeight', 'The sheet weight must be a number above zero.');
    return null;
  })();

  const result: GelatinResult | null = useMemo(() => {
    if (missing) return null;
    try {
      return convertGelatin({
        sourceQuantity: qty,
        sourceType: src.type as SourceType,
        sourceUnit: src.type === 'SHEETS' ? src.unit : 'GRAMS',
        sourceBloom: sBloom,
        sourceSheetWeight: src.type === 'SHEETS' && src.unit === 'SHEET_COUNT' ? sSheet : null,
        sourceHydrationRatio: src.type === 'GELATIN_MASS' ? sRatio : null,
        targetType: dst.type as TargetType,
        targetBloom: tBloom,
        targetSheetWeight: dst.type === 'SHEETS' && tSheetTyped ? tSheet : null,
        targetHydrationRatio: dst.type === 'POWDER' ? tRatio : DEFAULT_RATIO,
      });
    } catch (e) {
      return null;
    }
  }, [missing, qty, src.type, src.unit, sBloom, sSheet, sRatio, dst.type, tBloom, tSheet, tSheetTyped, tRatio]);

  const engineError: string | null = useMemo(() => {
    if (missing || result) return null;
    try {
      convertGelatin({ sourceQuantity: qty, sourceType: src.type as SourceType, sourceBloom: sBloom, targetType: dst.type as TargetType, targetBloom: tBloom });
      return null;
    } catch (e) {
      return e instanceof GelatinError ? g(`err.${e.code}`, g('err.range', 'These numbers are outside what the converter can handle.')) : g('err.range', 'These numbers are outside what the converter can handle.');
    }
  }, [missing, result]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = result ? strengthChange(sBloom, tBloom) : 0;
  const pct = fr ? Math.abs(change).toFixed(1).replace('.', ',') : Math.abs(change).toFixed(1);
  const W = (v: number) => <b dir="ltr">{fmt(v)}&nbsp;g</b>;

  const loadExample = () => {
    setSrc({ ...blank('POWDER'), qty: '10', bloom: '200' });
    setDst({ ...blank('SHEETS'), bloom: '160', sheet: '2.5' });
  };
  const reset = () => { setSrc(blank('POWDER')); setDst(blank('SHEETS')); };

  const copy = async () => {
    if (!result) return;
    const lines = [
      `${g('title', 'Gelatin Converter')} — SARALÖWE`,
      `${g('copy.from', 'Recipe')}: ${src.qty} ${src.type === 'SHEETS' && src.unit === 'SHEET_COUNT' ? g('unit.sheets', 'sheets') : 'g'} · ${typeName(src.type)} · ${sBloom} Bloom`,
      `${g('copy.to', 'With my gelatin')} (${typeName(dst.type)} · ${tBloom} Bloom):`,
      `• ${g('res.dry', 'Dry gelatin')}: ${formatGrams(result.targetDryWeight)} g`,
    ];
    if (result.hydrationWater != null) lines.push(`• ${g('res.water', 'Cold water')}: ${formatGrams(result.hydrationWater)} g`);
    if (result.gelatinMass != null) lines.push(`• ${g('res.mass', 'Gelatin mass')}: ${formatGrams(result.gelatinMass)} g`);
    if (result.sheetCount != null) lines.push(`• ${g('res.sheets', 'Sheets')}: ${formatGrams(result.sheetCount)}`);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard blocked */ }
  };

  /* ── small building blocks ── */
  const typePicker = (side: Side, kinds: Kind[], set: (p: Partial<Side>) => void, name: string) => (
    <div className="gc-types" role="radiogroup" aria-label={g('typeLabel', 'Type of gelatin')}>
      {kinds.map((k) => (
        <button key={k} type="button" role="radio" aria-checked={side.type === k} tabIndex={tab}
                className={`gc-type${side.type === k ? ' is-on' : ''}`} onClick={() => set({ type: k })}
                id={`gc-${name}-${k}`}>
          <GelArt kind={k} className="gc-type__art" />
          <b>{typeName(k)}</b>
          <small>{g(`typeSub.${k}`, '')}</small>
        </button>
      ))}
    </div>
  );

  const bloomField = (side: Side, set: (p: Partial<Side>) => void, id: string, label: string) => (
    <div className="gc-field">
      <label htmlFor={id}>{label}</label>
      <div className="gc-bloom">
        <select id={id} tabIndex={tab} value={side.bloom} className={side.bloom ? '' : 'is-empty'}
                onChange={(e) => set({ bloom: e.target.value })}>
          <option value="">{g('bloomChoose', 'Choose the Bloom')}</option>
          {BLOOMS.map((b) => <option key={b} value={b}>{b} Bloom</option>)}
          <option value={CUSTOM}>{g('bloomCustom', 'Other value…')}</option>
        </select>
        {side.bloom === CUSTOM && (
          <span className="gc-box gc-box--sm" dir="ltr">
            <input type="text" inputMode="decimal" tabIndex={tab} value={side.bloomCustom} placeholder="0"
                   aria-label={g('bloomCustomLabel', 'Bloom value')} onChange={(e) => set({ bloomCustom: clean(e.target.value, 5) })} />
            <i>Bloom</i>
          </span>
        )}
      </div>
      {!side.bloom && <small className="gc-help">{g('bloomHelp', 'Written on the packaging. If it is not, ask the seller: we never guess it.')}</small>}
    </div>
  );

  const ratioField = (side: Side, set: (p: Partial<Side>) => void, label: string, help: string) => (
    <div className="gc-field">
      <span className="gc-label">{label}</span>
      <div className="gc-chips" role="radiogroup" aria-label={label}>
        {RATIOS.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={side.ratio === String(r)} tabIndex={tab} dir="ltr"
                  className={`gc-chip${side.ratio === String(r) ? ' is-on' : ''}`} onClick={() => set({ ratio: String(r) })}>
            1:{r}{r === DEFAULT_RATIO && <em>{g('ratioDefault', 'SARALÖWE')}</em>}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={side.ratio === CUSTOM} tabIndex={tab}
                className={`gc-chip${side.ratio === CUSTOM ? ' is-on' : ''}`} onClick={() => set({ ratio: CUSTOM })}>
          {g('ratioCustom', 'Other')}
        </button>
        {side.ratio === CUSTOM && (
          <span className="gc-box gc-box--sm" dir="ltr">
            <i>1&nbsp;:</i>
            <input type="text" inputMode="decimal" tabIndex={tab} value={side.ratioCustom} placeholder="6"
                   aria-label={g('ratioCustomLabel', 'Grams of water per gram of gelatin')} onChange={(e) => set({ ratioCustom: clean(e.target.value, 5) })} />
          </span>
        )}
      </div>
      <small className="gc-help">{help}</small>
    </div>
  );

  return (
    <LuxuryDashboardLayout>
      <div className={`ck gc${allowed ? '' : ' ck--locked'}`} dir={ar ? 'rtl' : 'ltr'}>
        <header className="ck-hero gc-hero">
          <img src={SWAN} alt="" className="ck-hero__swan" aria-hidden="true" />
          <div className="ck-hero__text">
            <Link to={all_routes.tools} className="ck-hero__crumb"><i className="isax isax-element-3" /> {t('tools.title', 'Tools')}</Link>
            <h1>{g('title', 'Gelatin Converter')}</h1>
            <p>{g('lead', 'Your recipe asks for one gelatin, you have another? Get the exact dry weight, the cold water and the number of sheets, Bloom by Bloom.')}</p>
          </div>
          <div className="gc-hero__art" aria-hidden="true">
            <GelArt kind="POWDER" className="gc-hero__a1" />
            <GelArt kind="SHEETS" className="gc-hero__a2" />
            <GelArt kind="GELATIN_MASS" className="gc-hero__a3" />
          </div>
        </header>

        <div className="ck-body gc-layout" aria-hidden={!allowed}>
          <div className="gc-inputs">
            {/* 1. the recipe */}
            <section className="ck-card gc-card">
              <div className="gc-card__head">
                <h2><span className="ck-step">1</span>{g('srcTitle', 'My recipe uses')}</h2>
                <div className="gc-card__tools">
                  <button type="button" className="gc-link" tabIndex={tab} onClick={loadExample}><i className="isax isax-book-1" /> {g('example', 'Try an example')}</button>
                  <button type="button" className="gc-link gc-link--muted" tabIndex={tab} onClick={reset}><i className="isax isax-refresh" /> {g('reset', 'Start again')}</button>
                </div>
              </div>
              {typePicker(src, ['POWDER', 'SHEETS', 'GELATIN_MASS'], (p) => patchSrc(p), 'src')}

              <div className="gc-grid">
                <div className="gc-field">
                  <label htmlFor="gc-qty">
                    {src.type === 'GELATIN_MASS' ? g('qtyMass', 'Gelatin mass in the recipe') : g('qty', 'Quantity in the recipe')}
                  </label>
                  <div className="gc-qty">
                    <span className={`gc-box${src.qty && !(qty > 0) ? ' is-bad' : ''}`} dir="ltr">
                      <input id="gc-qty" type="text" inputMode="decimal" tabIndex={tab} value={src.qty} placeholder="0"
                             onChange={(e) => patchSrc({ qty: clean(e.target.value) })} />
                      <i>{src.type === 'SHEETS' && src.unit === 'SHEET_COUNT' ? g('unit.sheets', 'sheets') : 'g'}</i>
                    </span>
                    {src.type === 'SHEETS' && (
                      <div className="gc-seg" role="radiogroup" aria-label={g('unitLabel', 'Counted in')}>
                        {(['GRAMS', 'SHEET_COUNT'] as const).map((u) => (
                          <button key={u} type="button" role="radio" aria-checked={src.unit === u} tabIndex={tab}
                                  className={src.unit === u ? 'is-on' : ''} onClick={() => patchSrc({ unit: u })}>
                            {u === 'GRAMS' ? g('unit.grams', 'grams') : g('unit.sheets', 'sheets')}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {src.type === 'SHEETS' && src.unit === 'SHEET_COUNT' && (
                  <div className="gc-field">
                    <label htmlFor="gc-src-sheet">{g('sheetWeight', 'Weight of one sheet')}</label>
                    <span className={`gc-box${src.sheet && !(sSheet > 0) ? ' is-bad' : ''}`} dir="ltr">
                      <input id="gc-src-sheet" type="text" inputMode="decimal" tabIndex={tab} value={src.sheet} placeholder="2"
                             onChange={(e) => patchSrc({ sheet: clean(e.target.value, 6) })} />
                      <i>g</i>
                    </span>
                  </div>
                )}

                {bloomField(src, patchSrc, 'gc-src-bloom', g('srcBloom', 'Bloom of the recipe’s gelatin'))}
              </div>

              {src.type === 'GELATIN_MASS' && ratioField(src, patchSrc, g('srcRatio', 'Water ratio of this gelatin mass'),
                g('srcRatioHelp', '1:6 means 1 g of gelatin for 6 g of water. The converter takes the water out before converting.'))}
            </section>

            <div className="gc-bridge" aria-hidden="true"><span><i className="isax isax-arrow-down" /></span></div>

            {/* 2. what I have */}
            <section className="ck-card gc-card gc-card--to">
              <h2><span className="ck-step">2</span>{g('dstTitle', 'The gelatin I have')}</h2>
              {typePicker(dst, ['POWDER', 'SHEETS'], (p) => patchDst(p), 'dst')}

              <div className="gc-grid">
                {bloomField(dst, patchDst, 'gc-dst-bloom', g('dstBloom', 'Bloom of my gelatin'))}
                {dst.type === 'SHEETS' && (
                  <div className="gc-field">
                    <label htmlFor="gc-dst-sheet">{g('sheetWeightMine', 'Weight of one of my sheets')}</label>
                    <span className={`gc-box${tSheetTyped && !(tSheet > 0) ? ' is-bad' : ''}`} dir="ltr">
                      <input id="gc-dst-sheet" type="text" inputMode="decimal" tabIndex={tab} value={dst.sheet} placeholder="2"
                             onChange={(e) => patchDst({ sheet: clean(e.target.value, 6) })} />
                      <i>g</i>
                    </span>
                    <small className="gc-help">{g('sheetHelp', 'Divide the pack weight by the number of sheets. Typical weights:')}</small>
                    <div className="gc-grades">
                      {SHEET_GRADES.map((gr) => (
                        <button key={gr.key} type="button" tabIndex={tab} className={`gc-grade gc-grade--${gr.key}${parseDecimal(dst.sheet) === gr.sheet ? ' is-on' : ''}`}
                                onClick={() => patchDst({ sheet: String(gr.sheet) })}>
                          <b>{g(`grade.${gr.key}`, gr.key)}</b>
                          <span dir="ltr">{gr.sheet} g</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {dst.type === 'POWDER' && ratioField(dst, patchDst, g('dstRatio', 'Water to bloom it'),
                g('dstRatioHelp', 'Grams of cold water per gram of powder. SARALÖWE works at 1:6.'))}
            </section>
          </div>

          {/* 3. result */}
          <section className="ck-results gc-result" aria-live="polite">
            <img src={SWAN} alt="" className="ck-results__swan" aria-hidden="true" />
            <h2><span className="ck-step ck-step--light">3</span>{g('resTitle', 'Use this')}</h2>

            {result ? (
              <>
                <div className="gc-hero-num">
                  <GelArt kind={dst.type} className="gc-hero-num__art" />
                  <div>
                    <small>{dst.type === 'SHEETS' && result.sheetCount != null ? g('res.sheetsOf', 'Sheets of my gelatin') : g('res.dryOf', 'Dry gelatin to weigh')}</small>
                    {dst.type === 'SHEETS' && result.sheetCount != null ? (
                      <b key={`s${formatGrams(result.sheetCount)}`} dir="ltr">{fmt(result.sheetCount)}</b>
                    ) : (
                      <b key={`d${formatGrams(result.targetDryWeight)}`} dir="ltr">{fmt(result.targetDryWeight)}<span>&nbsp;g</span></b>
                    )}
                    <em>{typeName(dst.type)} · <bdi dir="ltr">{tBloom} Bloom</bdi></em>
                  </div>
                </div>

                <ul className="gc-rows">
                  {dst.type === 'SHEETS' && result.sheetCount != null && (
                    <li><span>{g('res.sheetsWeigh', 'That is, in dry weight')}</span>{W(result.targetDryWeight)}</li>
                  )}
                  {result.hydrationWater != null && (
                    <li><span><i className="isax isax-drop1" /> {g('res.water', 'Cold water')}</span>{W(result.hydrationWater)}</li>
                  )}
                  {result.gelatinMass != null && (
                    <li className="gc-rows__total"><span>{g('res.mass', 'Gelatin mass ready to use')}</span>{W(result.gelatinMass)}</li>
                  )}
                  {src.type !== 'POWDER' && (
                    <li className="gc-rows__muted"><span>{g('res.srcDry', 'Dry gelatin in the recipe')}</span>{W(result.sourceDryWeight)}</li>
                  )}
                </ul>

                {result.gelatinMass != null && result.hydrationWater != null && (
                  <div className="gc-bar" aria-hidden="true">
                    <span className="gc-bar__dry" style={{ flexGrow: result.targetDryWeight }} />
                    <span className="gc-bar__water" style={{ flexGrow: result.hydrationWater }} />
                  </div>
                )}

                <div className="ck-notes">
                  <p className={`gc-strength gc-strength--${change > 0.05 ? 'more' : change < -0.05 ? 'less' : 'same'}`}>
                    <i className="isax isax-flash-1" />{' '}
                    {Math.abs(change) < 0.05
                      ? g('strength.same', 'Same Bloom: the dry weight does not change.')
                      : change < 0
                        ? g('strength.less', 'Your gelatin is stronger: {{pct}}% less is enough.', { pct })
                        : g('strength.more', 'Your gelatin is weaker: you need {{pct}}% more.', { pct })}
                  </p>
                  {dst.type === 'SHEETS' && result.sheetCount == null && (
                    <p><i className="isax isax-weight" /> {g('note.noSheetWeight', 'Add the weight of one sheet to get the number of sheets. Until then, weigh the grams above.')}</p>
                  )}
                  {dst.type === 'SHEETS' && (
                    <p><i className="isax isax-drop1" /> {g('note.sheets', 'Soak the sheets in plenty of cold water, then squeeze them: their water is not measured, so no water quantity is given.')}</p>
                  )}
                  {dst.type === 'SHEETS' && result.sheetCount != null && !Number.isInteger(Number(formatGrams(result.sheetCount))) && (
                    <p><i className="isax isax-scissor" /> {g('note.partSheet', 'Part of a sheet: cut it, or weigh the dry grams for an exact result.')}</p>
                  )}
                  {result.waterDifference != null && Math.abs(result.waterDifference) >= 0.005 && (
                    <p><i className="isax isax-info-circle" />{' '}
                      {result.waterDifference > 0
                        ? g('note.waterMore', 'This preparation brings {{g}} g more water than the recipe’s gelatin mass.', { g: fmt(result.waterDifference) })
                        : g('note.waterLess', 'This preparation brings {{g}} g less water than the recipe’s gelatin mass.', { g: fmt(-result.waterDifference) })}
                      {' '}{g('note.waterKeep', 'The other ingredients are not changed.')}
                    </p>
                  )}
                </div>

                <div className="ck-actions">
                  <button type="button" className="ck-btn ck-btn--gold" tabIndex={tab} onClick={copy}>
                    <i className={`isax ${copied ? 'isax-tick-circle' : 'isax-document-text'}`} /> {copied ? t('tools.cake.copied', 'Copied') : g('copyBtn', 'Copy the result')}
                  </button>
                </div>
              </>
            ) : (
              <div className="gc-wait">
                <GelArt kind="SHEETS" className="gc-wait__art" />
                <p>{missing || engineError}</p>
              </div>
            )}

            <p className="ck-disclaimer">
              {g('disclaimer', 'Gelatin conversions are approximate. Final texture may vary depending on the formulation, gelatin origin and manufacturer.')}{' '}
              {g('onlyGelatin', 'For gelatin only: not for agar-agar, pectin or other gelling agents.')}
            </p>
          </section>
        </div>

        {/* reference */}
        <section className="ck-card gc-ref" aria-hidden={!allowed}>
          <button type="button" className="gc-ref__toggle" tabIndex={tab} aria-expanded={gradesOpen} onClick={() => setGradesOpen((o) => !o)}>
            <span><i className="isax isax-book" /> {g('ref.title', 'Bloom & sheet grades: the reference')}</span>
            <i className={`isax ${gradesOpen ? 'isax-arrow-up-2' : 'isax-arrow-down-1'}`} />
          </button>
          {gradesOpen && (
            <div className="gc-ref__body">
              <p>{g('ref.bloom', 'Bloom measures the gel strength of a gelatin: the higher the number, the firmer the gel, so the less you need. The converter uses the square-root rule used by pastry chefs: an estimate of equal setting power, not an exact physical law.')}</p>
              <div className="gc-table" role="table">
                <div role="row" className="gc-table__head">
                  <span role="columnheader">{g('ref.grade', 'Grade')}</span>
                  <span role="columnheader">{g('ref.bloomCol', 'Typical Bloom')}</span>
                  <span role="columnheader">{g('ref.sheetCol', 'Approx. sheet weight')}</span>
                </div>
                {SHEET_GRADES.map((gr) => (
                  <div role="row" key={gr.key}>
                    <span role="cell"><i className={`gc-dot gc-dot--${gr.key}`} />{g(`grade.${gr.key}`, gr.key)}</span>
                    <span role="cell" dir="ltr">{gr.bloom}</span>
                    <span role="cell" dir="ltr">{gr.sheet} g</span>
                  </div>
                ))}
              </div>
              <p className="gc-ref__note">{g('ref.note', 'Indicative values, not manufacturer specifications. Always trust the Bloom and the weight written on your packet.')}</p>
              <p>{g('ref.mass', 'Gelatin mass: powder already bloomed in water (for example 10 g powder + 60 g water = 70 g mass). Professional recipes often give this mass; the converter takes its water out before comparing Blooms.')}</p>
            </div>
          )}
        </section>

        {!allowed && (
          <div className="ck-lock" role="dialog" aria-labelledby="gc-lock-title">
            <div className="ck-lock__card">
              <span className="ck-lock__icon"><i className="isax isax-crown-1" /></span>
              <h2 id="gc-lock-title">{t('tools.lockTitle', 'A tool for our members')}</h2>
              <p>{t('tools.lockText', 'The pastry tools are included in the SARALÖWE membership, with every course, live and certificate.')}</p>
              <Link to={all_routes.pricingPlan} className="ck-btn ck-btn--gold">{t('tools.lockCta', 'Become a member')}</Link>
            </div>
          </div>
        )}
      </div>
    </LuxuryDashboardLayout>
  );
};

export default GelatinConverter;
