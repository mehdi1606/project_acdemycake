/**
 * Cake Serving Calculator | حاسبة حصص الكيك (/tools/cake-servings).
 *
 * Pick a shape, move the sliders, read three serving counts at once. Everything is computed
 * in the browser by the deterministic engine (engine/cakeServings.ts): no button, no reload,
 * no API except the two coefficients the admin can tune. Members' tool: without an active
 * membership the page shows a preview behind a lock.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../components/LuxuryDashboardLayout';
import { useAppSelector } from '../../core/redux/hooks';
import { all_routes } from '../router/all_routes';
import api from '../../services/api/axios.config';
import { extractApiError } from '../../services/api/error.utils';
import {
  CakeSettings, CakeShape, DEFAULT_DIMENSIONS, DEFAULT_SETTINGS, DEFAULT_SHAPE, DIMENSIONS_OF,
  Dimension, GUESTS, LIMITS, PORTIONS, PortionKey, SHAPES, TALL_CAKE_CM, servings, sizeForGuests,
} from './engine/cakeServings';
import { Cake3D, ShapeIcon, Slice } from './CakeArt';
import { hasToolAccess } from './ToolsPage';
import './tools.css';

const PUB = process.env.PUBLIC_URL || '';
const SWAN = `${PUB}/assets/img/Graphics/Graphics%20Elements-20.svg`;

const cm = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

const CakeServingCalculator: React.FC = () => {
  const { t, i18n } = useTranslation();
  const ar = (i18n.language || '').startsWith('ar');
  const user = useAppSelector((s) => s.auth.user);
  const allowed = hasToolAccess(user);
  const isAdmin = user?.role === 'ADMIN';

  const [shape, setShape] = useState<CakeShape>(DEFAULT_SHAPE);
  const [dims, setDims] = useState({ ...DEFAULT_DIMENSIONS });
  const [settings, setSettings] = useState<CakeSettings>(DEFAULT_SETTINGS);
  const [copied, setCopied] = useState(false);
  /** Guest count as typed; the calculator opens once it holds a number. */
  const [guestsText, setGuestsText] = useState('');
  const [portion, setPortion] = useState<PortionKey>('medium');
  /** false when the proposed cake is the biggest one and still too small. */
  const [fits, setFits] = useState(true);

  const parsed = parseInt(guestsText, 10);
  const guests = Number.isFinite(parsed) && parsed >= GUESTS.min ? Math.min(GUESTS.max, parsed) : 0;

  /** Size the cake for the guests: called when guests, portion or shape change, never on slider moves. */
  const propose = (n: number, sh: CakeShape, p: PortionKey) => {
    if (!n) return;
    const r = sizeForGuests(sh, n, p, dims.height, settings);
    setDims(r.dims);
    setFits(r.fits);
  };
  const changeGuests = (text: string) => {
    const clean = text.replace(/[^0-9٠-٩]/g, '').replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).slice(0, 3);
    setGuestsText(clean);
    const n = parseInt(clean, 10);
    if (Number.isFinite(n) && n >= GUESTS.min) propose(Math.min(GUESTS.max, n), shape, portion);
  };
  const stepGuests = (delta: number) => changeGuests(String(Math.max(GUESTS.min, Math.min(GUESTS.max, (guests || 0) + delta))));
  const chooseShape = (sh: CakeShape) => { setShape(sh); propose(guests, sh, portion); };
  const choosePortion = (p: PortionKey) => { setPortion(p); propose(guests, shape, p); };

  useEffect(() => {
    let off = false;
    api.get<CakeSettings>('/public/tools/cake-servings')
      .then((r) => {
        if (off || !r.data) return;
        const h = Number(r.data.heartCoefficient), ref = Number(r.data.heightReference);
        setSettings({
          heartCoefficient: h > 0 ? h : DEFAULT_SETTINGS.heartCoefficient,
          heightReference: ref > 0 ? ref : DEFAULT_SETTINGS.heightReference,
        });
      })
      .catch(() => { /* the defaults are the published ones */ });
    return () => { off = true; };
  }, []);

  const results = useMemo(() => servings(shape, dims, settings), [shape, dims, settings]);

  const shapeName = (s: CakeShape) => t(`tools.cake.shape.${s}`, s);
  const dimName = (d: Dimension) => t(`tools.cake.dim.${d}${shape === 'hexagon' && d === 'width' ? 'Hex' : ''}${shape === 'heart' && d !== 'height' ? 'Heart' : ''}`, d);
  const portionName = (k: string) => t(`tools.cake.portion.${k}`, k);
  const portionSub = (k: string) => t(`tools.cake.portionSub.${k}`, k);

  const valueOf = (d: Dimension) => (d === 'height' ? dims.height : d === 'length' ? dims.length : dims.size);
  const setValue = (d: Dimension, v: number) =>
    setDims((p) => (d === 'height' ? { ...p, height: v } : d === 'length' ? { ...p, length: v } : { ...p, size: v }));

  const reset = () => {
    setShape(DEFAULT_SHAPE); setDims({ ...DEFAULT_DIMENSIONS }); setCopied(false);
    setGuestsText(''); setPortion('medium'); setFits(true);
  };
  const chosen = results.find((r) => r.key === portion);
  const missing = chosen ? Math.max(0, guests - chosen.servings) : 0;

  const copy = async () => {
    const lines = [
      `${t('tools.cake.title', 'Cake Serving Calculator')} — SARALÖWE Academy`,
      `${t('tools.cake.guestsLabel', 'Guests')}: ${guests} (${portionName(portion)})`,
      `${t('tools.cake.shapeLabel', 'Shape')}: ${shapeName(shape)}`,
      ...DIMENSIONS_OF[shape].map((d) => `${dimName(d)}: ${cm(valueOf(d))} cm`),
      ...results.map((r) => `${portionName(r.key)} (${r.portion.width} × ${r.portion.depth} cm): ${r.servings}`),
      t('tools.cake.disclaimer', 'Estimated servings may vary depending on cake geometry and cutting technique.'),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
    } catch {
      const ta = document.createElement('textarea');
      ta.value = lines.join('\n'); document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } finally { document.body.removeChild(ta); }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const tall = dims.height > TALL_CAKE_CM;

  return (
    <LuxuryDashboardLayout>
      <div className={`ck${allowed ? '' : ' ck--locked'}`} dir={ar ? 'rtl' : 'ltr'}>
        <header className="ck-hero">
          <img src={SWAN} alt="" className="ck-hero__swan" aria-hidden="true" />
          <div className="ck-hero__text">
            <Link to={all_routes.tools} className="ck-hero__crumb">
              <i className="isax isax-element-3" /> {t('tools.title', 'Tools')}
            </Link>
            <h1>{t('tools.cake.title', 'Cake Serving Calculator')}</h1>
            <p>{t('tools.cake.lead', 'Choose the shape, slide to your cake size, and see at once how many guests it serves.')}</p>
          </div>
        </header>

        <div className="ck-body" aria-hidden={!allowed}>
          {/* 1. guests */}
          <section className="ck-card ck-guests">
            <h2><span className="ck-step">1</span>{t('tools.cake.guestsTitle', 'How many guests?')}</h2>
            <div className="ck-guests__row">
              <div className="ck-guests__field" dir="ltr">
                <button type="button" className="ck-slider__btn" tabIndex={allowed ? 0 : -1}
                        aria-label={t('tools.cake.less', 'Less')} disabled={guests <= GUESTS.min}
                        onClick={() => stepGuests(-1)}>−</button>
                <input type="text" inputMode="numeric" autoComplete="off" dir="ltr" tabIndex={allowed ? 0 : -1}
                       aria-label={t('tools.cake.guestsTitle', 'How many guests?')}
                       placeholder={t('tools.cake.guestsPlaceholder', 'e.g. 30')}
                       value={guestsText} onChange={(e) => changeGuests(e.target.value)} />
                <button type="button" className="ck-slider__btn" tabIndex={allowed ? 0 : -1}
                        aria-label={t('tools.cake.more', 'More')} disabled={guests >= GUESTS.max}
                        onClick={() => stepGuests(1)}>+</button>
              </div>
              <div className="ck-guests__portion" role="radiogroup" aria-label={t('tools.cake.portionTitle', 'Portion size')}>
                <span>{t('tools.cake.portionTitle', 'Portion size')}</span>
                <div>
                  {PORTIONS.map((p) => (
                    <button key={p.key} type="button" role="radio" aria-checked={portion === p.key} tabIndex={allowed ? 0 : -1}
                            className={`ck-chip${portion === p.key ? ' is-on' : ''}`} onClick={() => choosePortion(p.key)}>
                      {portionSub(p.key)} <small dir="ltr">{p.width} × {p.depth}</small>
                    </button>
                  ))}
                </div>
              </div>
            </div>
            {!guests && <p className="ck-guests__hint">{t('tools.cake.guestsHint', 'Type the number of guests: we propose the cake size, then you can adjust it.')}</p>}
          </section>

          {guests > 0 && (<>
          {/* 2. shape */}
          <section className="ck-card ck-shapes">
            <h2><span className="ck-step">2</span>{t('tools.cake.chooseShape', 'Choose the shape')}</h2>
            <div className="ck-shapes__list" role="radiogroup" aria-label={t('tools.cake.chooseShape', 'Choose the shape')}>
              {SHAPES.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={shape === s} tabIndex={allowed ? 0 : -1}
                        className={`ck-shape${shape === s ? ' is-on' : ''}`} onClick={() => chooseShape(s)}>
                  <ShapeIcon shape={s} />
                  <span>{shapeName(s)}</span>
                </button>
              ))}
            </div>
          </section>

          <div className="ck-grid">
            {/* 2. dimensions */}
            <section className="ck-card ck-measure">
              <h2><span className="ck-step">3</span>{t('tools.cake.dimensions', 'Your cake size')}</h2>
              <p className="ck-proposal">
                <i className="isax isax-magic-star" /> {t('tools.cake.proposal', 'Proposed for {{n}} guests. Move the sliders to try other sizes.', { n: guests })}
              </p>
              <div className="ck-measure__art">
                <Cake3D shape={shape} size={dims.size} length={dims.length} height={dims.height}
                        labels={{ size: dimName(DIMENSIONS_OF[shape][0]), height: dimName('height') }} />
              </div>
              {DIMENSIONS_OF[shape].map((d) => {
                const lim = d === 'height' ? LIMITS.height : LIMITS.size;
                const v = valueOf(d);
                const pct = ((v - lim.min) / (lim.max - lim.min)) * 100;
                return (
                  <div key={d} className={`ck-slider${d === 'length' ? ' ck-slider--gold' : ''}`}>
                    <div className="ck-slider__head">
                      <label htmlFor={`ck-${d}`}>{dimName(d)}</label>
                      <span className="ck-slider__value" dir="ltr"><b>{cm(v)}</b> cm</span>
                    </div>
                    <div className="ck-slider__row" dir="ltr">
                      <button type="button" className="ck-slider__btn" tabIndex={allowed ? 0 : -1}
                              aria-label={t('tools.cake.less', 'Less')} disabled={v <= lim.min}
                              onClick={() => setValue(d, Math.max(lim.min, v - lim.step))}>−</button>
                      <input id={`ck-${d}`} type="range" min={lim.min} max={lim.max} step={lim.step} value={v}
                             tabIndex={allowed ? 0 : -1} dir="ltr"
                             style={{ ['--ck-fill' as string]: `${pct}%` }}
                             onChange={(e) => setValue(d, Number(e.target.value))} />
                      <button type="button" className="ck-slider__btn" tabIndex={allowed ? 0 : -1}
                              aria-label={t('tools.cake.more', 'More')} disabled={v >= lim.max}
                              onClick={() => setValue(d, Math.min(lim.max, v + lim.step))}>+</button>
                    </div>
                    <div className="ck-slider__scale" dir="ltr"><span>{lim.min} cm</span><span>{lim.max} cm</span></div>
                  </div>
                );
              })}
              {chosen && (
                <div className={`ck-live${missing ? ' is-short' : ''}`}>
                  <span className="ck-live__count"><b>{chosen.servings}</b> {t('tools.cake.servings', 'servings')}</span>
                  <span className="ck-live__state">
                    <i className={`isax ${missing ? 'isax-warning-2' : 'isax-tick-circle'}`} />{' '}
                    {missing
                      ? t('tools.cake.liveShort', '{{m}} missing', { m: missing })
                      : t('tools.cake.liveOk', 'Enough for {{n}}', { n: guests })}
                  </span>
                </div>
              )}
              {shape === 'hexagon' && (
                <p className="ck-hint"><i className="isax isax-info-circle" /> {t('tools.cake.hexHint', 'Measure the hexagon between two opposite flat sides, not between two corners.')}</p>
              )}
            </section>

            {/* 3. results */}
            <section className="ck-results" aria-live="polite">
              <img src={SWAN} alt="" className="ck-results__swan" aria-hidden="true" />
              <h2><span className="ck-step ck-step--light">4</span>{t('tools.cake.results', 'Estimated servings')}</h2>
              <p className="ck-results__lead">
                {shapeName(shape)} · <span dir="ltr">{DIMENSIONS_OF[shape].map((d) => cm(valueOf(d))).join(' × ')} cm</span>
              </p>
              <div className="ck-results__list">
                {results.map((r) => (
                  <article key={r.key} className={`ck-result${r.key === portion ? ' is-chosen' : ''}`}>
                    <Slice portion={r.key} />
                    <div className="ck-result__text">
                      <h3>{portionName(r.key)}</h3>
                      <span className="ck-result__sub">{portionSub(r.key)}</span>
                      <span className="ck-result__size" dir="ltr">{r.portion.width} × {r.portion.depth} cm</span>
                    </div>
                    <div className="ck-result__count">
                      <b key={`${r.key}-${r.servings}`}>{r.servings}</b>
                      <small>{t('tools.cake.servings', 'servings')}</small>
                    </div>
                  </article>
                ))}
              </div>

              <div className={`ck-verdict${missing ? ' is-short' : ''}`}>
                <i className={`isax ${missing ? 'isax-warning-2' : 'isax-tick-circle'}`} />
                <span>
                  {missing
                    ? (!fits
                      ? t('tools.cake.tooMany', 'Even the biggest {{shape}} cake (60 cm) is {{m}} portions short: plan a tiered cake or several cakes.', { shape: shapeName(shape).toLowerCase(), m: missing })
                      : t('tools.cake.short', '{{m}} portions short for your {{n}} guests: make the cake a little bigger.', { m: missing, n: guests }))
                    : t('tools.cake.enough', 'Enough for your {{n}} guests ({{p}} portions).', { n: guests, p: portionSub(portion).toLowerCase() })}
                </span>
              </div>

              {(tall || shape === 'heart') && (
                <div className="ck-notes">
                  {tall && <p><i className="isax isax-arrow-up-2" /> {t('tools.cake.tallNote', 'This cake is taller than 15 cm: full-height portions will be larger.')}</p>}
                  {shape === 'heart' && <p><i className="isax isax-heart" /> {t('tools.cake.heartNote', 'Heart moulds vary: this count is an approximation.')}</p>}
                </div>
              )}

              <div className="ck-actions">
                <button type="button" className="ck-btn ck-btn--gold" onClick={copy} tabIndex={allowed ? 0 : -1}>
                  <i className={`isax ${copied ? 'isax-tick-circle' : 'isax-document-text'}`} /> {copied ? t('tools.cake.copied', 'Copied') : t('tools.cake.copy', 'Copy results')}
                </button>
                <button type="button" className="ck-btn ck-btn--line" onClick={reset} tabIndex={allowed ? 0 : -1}>
                  <i className="isax isax-refresh" /> {t('tools.cake.reset', 'Reset')}
                </button>
              </div>
              <p className="ck-disclaimer">{t('tools.cake.disclaimer', 'Estimated servings may vary depending on cake geometry and cutting technique.')}</p>
            </section>
          </div>

          </>)}

          {isAdmin && <AdminCakeSettings settings={settings} onSaved={setSettings} />}
        </div>

        {!allowed && (
          <div className="ck-lock" role="dialog" aria-labelledby="ck-lock-title">
            <div className="ck-lock__card">
              <span className="ck-lock__icon"><i className="isax isax-crown-1" /></span>
              <h2 id="ck-lock-title">{t('tools.lockTitle', 'A tool for our members')}</h2>
              <p>{t('tools.lockText', 'The pastry tools are included in the SARALÖWE membership, with every course, live and certificate.')}</p>
              <Link to={all_routes.pricingPlan} className="ck-btn ck-btn--gold">{t('tools.lockCta', 'Become a member')}</Link>
            </div>
          </div>
        )}
      </div>
    </LuxuryDashboardLayout>
  );
};

/** Admin only: the two coefficients the calculator uses. */
const AdminCakeSettings: React.FC<{ settings: CakeSettings; onSaved: (s: CakeSettings) => void }> = ({ settings, onSaved }) => {
  const { t } = useTranslation();
  const [heart, setHeart] = useState(String(settings.heartCoefficient));
  const [ref, setRef] = useState(String(settings.heightReference));
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setHeart(String(settings.heartCoefficient)); setRef(String(settings.heightReference)); }, [settings]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg('');
    try {
      const r = await api.put<CakeSettings>('/admin/tools/cake-servings', {
        heartCoefficient: Number(heart.replace(',', '.')), heightReference: Number(ref.replace(',', '.')),
      });
      onSaved({ heartCoefficient: Number(r.data.heartCoefficient), heightReference: Number(r.data.heightReference) });
      setMsg(t('tools.cake.admin.saved', 'Saved. Every member now uses these values.'));
    } catch (ex) {
      setMsg(extractApiError(ex));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="ck-card ck-admin" onSubmit={save}>
      <h2><i className="isax isax-setting-2" /> {t('tools.cake.admin.title', 'Calculator settings (admin)')}</h2>
      <p>{t('tools.cake.admin.text', 'Tune the estimates after testing them on real cakes. Changes apply to all members.')}</p>
      <div className="ck-admin__fields">
        <label>
          <span>{t('tools.cake.admin.heart', 'Heart coefficient (share of width × length)')}</span>
          <input type="number" min="0.3" max="1" step="0.01" value={heart} onChange={(e) => setHeart(e.target.value)} dir="ltr" />
        </label>
        <label>
          <span>{t('tools.cake.admin.height', 'Reference height for a full serving (cm)')}</span>
          <input type="number" min="2" max="30" step="0.01" value={ref} onChange={(e) => setRef(e.target.value)} dir="ltr" />
        </label>
      </div>
      <div className="ck-admin__foot">
        <button type="submit" className="ck-btn ck-btn--burg" disabled={busy}>{t('tools.cake.admin.save', 'Save')}</button>
        {msg && <span role="status">{msg}</span>}
      </div>
    </form>
  );
};

export default CakeServingCalculator;
