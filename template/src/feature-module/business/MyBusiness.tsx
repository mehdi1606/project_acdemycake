/**
 * My Business | مشروعي (/business): the member's private workspace.
 * Pantry -> Preparations -> Recipes -> Products -> Costing & pricing -> Profitability,
 * Quotations (+ customers) -> Production plans -> Shopping lists, and the business settings.
 * Everything is stored per member on the server and computed in engine/business.ts.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../components/LuxuryDashboardLayout';
import { useAppSelector } from '../../core/redux/hooks';
import { all_routes } from '../router/all_routes';
import { hasToolAccess } from '../tools/ToolsPage';
import { getLaunch, LaunchStatus, setPreRegistered, useWorkspace, Workspace } from './store';
import ComingSoon from './ComingSoon';
import { extractApiError } from '../../services/api/error.utils';
import { TABS } from './tabs';
import { useFmt } from './kit';
import { Pantry, Preparations, Recipes, Products } from './catalog';
import { Costing, Dashboard, SettingsSection } from './money';
import { Planner, Quotes, Shopping } from './sales';
import '../tools/tools.css';
import './business.css';

const PUB = process.env.PUBLIC_URL || '';
const SWAN = `${PUB}/assets/img/Graphics/Graphics%20Elements-20.svg`;
const TAB_KEY = 'sl_business_tab';


/** A small starter kit so the member sees how the modules connect, then edits it. */
const seedExample = async (ws: Workspace, t: (k: string, d: string) => string) => {
  const ing = async (name: string, packSize: number, packUnit: string, packPrice: number, extra: object = {}) =>
    (await ws.save('ingredient', { name, packSize, packUnit, packPrice, ...extra })).id as string;
  const flour = await ing(t('biz.ex.flour', 'Flour T55'), 1, 'kg', 12, { category: t('biz.ex.dry', 'Dry goods') });
  const sugar = await ing(t('biz.ex.sugar', 'Caster sugar'), 1, 'kg', 11, { category: t('biz.ex.dry', 'Dry goods') });
  const butter = await ing(t('biz.ex.butter', 'Butter 82 %'), 1, 'kg', 120, { category: t('biz.ex.fresh', 'Fresh'), stock: 500 });
  const eggs = await ing(t('biz.ex.eggs', 'Eggs'), 30, 'pc', 45, { category: t('biz.ex.fresh', 'Fresh') });
  const cream = await ing(t('biz.ex.cream', 'Cream 35 %'), 1, 'l', 48, { category: t('biz.ex.fresh', 'Fresh') });
  const choc = await ing(t('biz.ex.choc', 'Dark chocolate 64 %'), 1, 'kg', 190, { category: t('biz.ex.choco', 'Chocolate') });
  const ganache = (await ws.save('preparation', { name: t('biz.ex.ganache', 'Dark ganache'), yieldQty: 500, minutes: 15,
    lines: [{ kind: 'ingredient', refId: choc, qty: 250 }, { kind: 'ingredient', refId: cream, qty: 250 }] })).id;
  const cake = (await ws.save('recipe', { name: t('biz.ex.cake', 'Chocolate cake 20 cm'), yieldCount: 10, yieldLabel: t('biz.ex.slices', 'slices'), minutes: 45,
    lines: [{ kind: 'ingredient', refId: flour, qty: 250 }, { kind: 'ingredient', refId: sugar, qty: 220 }, { kind: 'ingredient', refId: butter, qty: 200 },
      { kind: 'ingredient', refId: eggs, qty: 4 }, { kind: 'preparation', refId: ganache, qty: 350 }] })).id;
  await ws.save('product', { name: t('biz.ex.product', 'Chocolate cake 10 people'), recipeId: cake, recipeQty: 1, packaging: 18, extraMinutes: 20, price: 350 });
};

const MyBusiness: React.FC = () => {
  const { t, i18n } = useTranslation();
  const user = useAppSelector((s) => s.auth.user);
  const allowed = hasToolAccess(user as any);
  const ar = (i18n.language || '').startsWith('ar');
  const isAdmin = (user as any)?.role === 'ADMIN';

  // Until the admin launches it, members see the trailer and can pre-register; the admin can already use it.
  const [launch, setLaunch] = useState<LaunchStatus | null>(null);
  const [launchBusy, setLaunchBusy] = useState(false);
  const [launchError, setLaunchError] = useState('');
  useEffect(() => {
    let live = true;
    getLaunch().then((s) => { if (live) setLaunch(s); })
      .catch(() => { if (live) setLaunch({ launched: false, preRegistered: false }); });
    return () => { live = false; };
  }, []);
  const togglePreRegister = async (on: boolean) => {
    setLaunchBusy(true);
    setLaunchError('');
    try { setLaunch(await setPreRegistered(on)); }
    catch (e) { setLaunchError(extractApiError(e, t('biz.soon.error', 'Could not save. Please try again.'))); }
    finally { setLaunchBusy(false); }
  };
  const open = !!launch && (launch.launched || isAdmin);
  const soon = !!launch && !open;

  const ws = useWorkspace(allowed && open);
  const fmt = useFmt(ws.settings.currency);
  const [tab, setTab] = useState<string>(() => { try { return localStorage.getItem(TAB_KEY) || 'dashboard'; } catch { return 'dashboard'; } });
  const [seeding, setSeeding] = useState(false);
  useEffect(() => { try { localStorage.setItem(TAB_KEY, tab); } catch { /* private mode */ } }, [tab]);
  const go = (k: string) => { setTab(k); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const isEmpty = !ws.loading && ws.items.ingredient.length === 0 && ws.items.recipe.length === 0 && ws.items.product.length === 0;
  const props = { ws, fmt, go };
  const count = (k: string) => {
    const m: Record<string, number> = { pantry: ws.items.ingredient.length, preparations: ws.items.preparation.length, recipes: ws.items.recipe.length,
      products: ws.items.product.length, quotes: ws.items.quote.length, planner: ws.items.plan.length, shopping: ws.items.shopping.length };
    return m[k];
  };
  if (!open) {
    return (
      <LuxuryDashboardLayout>
        <div className="ck bz bz--soon" dir={ar ? 'rtl' : 'ltr'}>
          <header className="ck-hero bz-hero">
            <img src={SWAN} alt="" className="ck-hero__swan" aria-hidden="true" />
            <div className="ck-hero__text">
              <Link to={all_routes.tools} className="ck-hero__crumb"><i className="isax isax-element-3" /> {t('tools.title', 'Tools')}</Link>
              <h1>{t('biz.title', 'My Business')}</h1>
              <p>{t('biz.lead', 'Your private workspace: ingredients, recipes, real costs and prices, quotations and production, all connected. Only you can see it.')}</p>
            </div>
            <span className="bz-hero__lock"><i className="isax isax-clock" /> {t('biz.soon.badge', 'Coming soon')}</span>
          </header>
          {soon ? (
            <ComingSoon status={launch} member={allowed} busy={launchBusy} error={launchError} onToggle={togglePreRegister} />
          ) : <div className="bz-loading"><span /><span /><span /></div>}
        </div>
      </LuxuryDashboardLayout>
    );
  }

  return (
    <LuxuryDashboardLayout>
      <div className={`ck bz${allowed ? '' : ' ck--locked'}`} dir={ar ? 'rtl' : 'ltr'}>
        {isAdmin && launch && !launch.launched && (
          <p className="bz-admin-note" role="note">
            <i className="isax isax-eye" /> {t('biz.soon.adminNote', 'Not launched yet: members see the coming-soon page. {{count}} pre-registered. Launch it from Admin > Platform.', { count: launch.preRegisteredCount ?? 0 })}{' '}
            <Link to={all_routes.adminPlatform}>{t('biz.soon.adminLink', 'Open Platform')}</Link>
          </p>
        )}
        <header className="ck-hero bz-hero">
          <img src={SWAN} alt="" className="ck-hero__swan" aria-hidden="true" />
          <div className="ck-hero__text">
            <Link to={all_routes.tools} className="ck-hero__crumb"><i className="isax isax-element-3" /> {t('tools.title', 'Tools')}</Link>
            <h1>{t('biz.title', 'My Business')}</h1>
            <p>{t('biz.lead', 'Your private workspace: ingredients, recipes, real costs and prices, quotations and production, all connected. Only you can see it.')}</p>
          </div>
          <span className="bz-hero__lock"><i className="isax isax-lock-1" /> {t('biz.private', 'Private')}</span>
        </header>

        <nav className="bz-nav" aria-label={t('biz.title', 'My Business')}>
          {TABS.map((x) => (
            <button key={x.key} type="button" className={`bz-nav__tab bz-nav__tab--${x.group}${tab === x.key ? ' is-on' : ''}`} onClick={() => go(x.key)} aria-current={tab === x.key ? 'page' : undefined}>
              <i className={`isax ${x.icon}`} />
              <span>{t(`biz.nav.${x.key}`, x.label)}</span>
              {count(x.key) ? <small>{count(x.key)}</small> : null}
            </button>
          ))}
        </nav>

        <div className="bz-main" aria-hidden={!allowed}>
          {ws.error && <p className="bz-error" role="alert"><i className="isax isax-danger" /> {ws.error} <button type="button" onClick={() => ws.setError('')}>{t('biz.close', 'Close')}</button></p>}
          {ws.loading ? <div className="bz-loading"><span /><span /><span /></div> : (
            <>
              {isEmpty && tab !== 'settings' && (
                <div className="bz-welcome">
                  <div>
                    <h2>{t('biz.welcome.title', 'Set up your business in four steps')}</h2>
                    <ol>
                      <li><button type="button" onClick={() => go('settings')}>{t('biz.welcome.s1', 'Your hourly rate and margin')}</button></li>
                      <li><button type="button" onClick={() => go('pantry')}>{t('biz.welcome.s2', 'Your ingredients and their prices')}</button></li>
                      <li><button type="button" onClick={() => go('recipes')}>{t('biz.welcome.s3', 'Your recipes')}</button></li>
                      <li><button type="button" onClick={() => go('products')}>{t('biz.welcome.s4', 'Your products: the price follows')}</button></li>
                    </ol>
                  </div>
                  <div className="bz-welcome__ex">
                    <p>{t('biz.welcome.ex', 'Prefer to see it working first? Load a small example (a ganache, a chocolate cake and its product) and change it to your own.')}</p>
                    <button type="button" className="bz-btn bz-btn--gold" disabled={seeding || !allowed}
                      onClick={async () => { setSeeding(true); try { await seedExample(ws, t); go('costing'); } catch { /* error shown above */ } finally { setSeeding(false); } }}>
                      {seeding ? t('biz.saving', 'Saving…') : t('biz.welcome.load', 'Load the example')}</button>
                  </div>
                </div>
              )}
              {tab === 'dashboard' && <Dashboard {...props} />}
              {tab === 'pantry' && <Pantry {...props} />}
              {tab === 'preparations' && <Preparations {...props} />}
              {tab === 'recipes' && <Recipes {...props} />}
              {tab === 'products' && <Products {...props} />}
              {tab === 'costing' && <Costing {...props} />}
              {tab === 'quotes' && <Quotes {...props} />}
              {tab === 'planner' && <Planner {...props} />}
              {tab === 'shopping' && <Shopping {...props} />}
              {tab === 'settings' && <SettingsSection {...props} />}
            </>
          )}
        </div>

        {!allowed && (
          <div className="ck-lock" role="dialog" aria-labelledby="bz-lock-title">
            <div className="ck-lock__card">
              <span className="ck-lock__icon"><i className="isax isax-crown-1" /></span>
              <h2 id="bz-lock-title">{t('biz.lockTitle', 'Your business workspace')}</h2>
              <p>{t('biz.lockText', 'Costing, pricing, quotations and production planning are included in the SARALÖWE membership.')}</p>
              <Link to={all_routes.pricingPlan} className="ck-btn ck-btn--gold">{t('tools.lockCta', 'Become a member')}</Link>
            </div>
          </div>
        )}
      </div>
    </LuxuryDashboardLayout>
  );
};

export default MyBusiness;
