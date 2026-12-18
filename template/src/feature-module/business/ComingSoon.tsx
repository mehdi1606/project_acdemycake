/**
 * My Business before its launch: a trailer of the ten modules (the real screens running on an
 * example workspace held in memory), the list of what is inside, and a pre-registration button.
 * Pre-registered members are notified the moment the admin launches it.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { all_routes } from '../router/all_routes';
import { useDemoWorkspace } from './demo';
import { TrailerMode, useFmt } from './kit';
import { Pantry, Preparations, Recipes, Products } from './catalog';
import { Costing, Dashboard, SettingsSection } from './money';
import { Planner, Quotes, Shopping } from './sales';
import { LaunchStatus } from './store';
import { TABS } from './tabs';

const SLIDE_MS = 7000;

interface Props {
  status: LaunchStatus | null;
  member: boolean;
  busy: boolean;
  error: string;
  onToggle: (on: boolean) => void;
}

const ComingSoon: React.FC<Props> = ({ status, member, busy, error, onToggle }) => {
  const { t, i18n } = useTranslation();
  const ws = useDemoWorkspace(t, i18n.language || 'en');
  const fmt = useFmt(ws.settings.currency);
  const props = { ws, fmt, go: () => {} };

  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [slide, setSlide] = useState(0);
  const [playing, setPlaying] = useState(!reduced);
  const [hover, setHover] = useState(false);
  const running = playing && !hover;

  // Next module after SLIDE_MS (restarts whenever the slide changes or play resumes).
  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => setSlide((s) => (s + 1) % TABS.length), SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [running, slide]);

  // Slow scroll through the module, like a camera moving down the screen.
  const frameRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const [travel, setTravel] = useState(0);
  useLayoutEffect(() => {
    const f = frameRef.current, s = screenRef.current;
    setTravel(f && s ? Math.max(0, s.scrollHeight - f.clientHeight) : 0);
  }, [slide, i18n.language]);

  // Keep the current module's tab in view in the tab bar (phones), without moving the page.
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = tabsRef.current, a = c?.querySelector<HTMLElement>('.is-on');
    if (!c || !a) return;
    const cr = c.getBoundingClientRect(), ar = a.getBoundingClientRect();
    c.scrollBy({ left: ar.left + ar.width / 2 - (cr.left + cr.width / 2), behavior: reduced ? 'auto' : 'smooth' });
  }, [slide, reduced]);

  const tab = TABS[slide];
  const registered = !!status?.preRegistered;

  const Cta: React.FC<{ id?: string }> = ({ id }) => (
    <div className="bz-soon__cta" id={id}>
      {registered ? (
        <>
          <p className="bz-soon__done" role="status"><i className="isax isax-tick-circle" /> {t('biz.soon.done', "You're on the list. We'll notify you the moment My Business opens, and you can start right away.")}</p>
          <button type="button" className="bz-soon__undo" disabled={busy} onClick={() => onToggle(false)}>{t('biz.soon.undo', 'Cancel my pre-registration')}</button>
        </>
      ) : (
        <button type="button" className="bz-btn bz-btn--gold bz-soon__btn" disabled={busy || !status} onClick={() => onToggle(true)}>
          <i className="isax isax-notification-bing" /> {busy ? t('biz.saving', 'Saving…') : t('biz.soon.cta', 'Pre-register now')}
        </button>
      )}
      {!member && (
        <p className="bz-soon__member">
          {t('biz.soon.member', 'My Business is part of the SARALÖWE membership: you will need an active membership to open it.')}{' '}
          <Link to={all_routes.pricingPlan}>{t('tools.lockCta', 'Become a member')}</Link>
        </p>
      )}
      {error && <p className="bz-error" role="alert"><i className="isax isax-danger" /> {error}</p>}
    </div>
  );

  return (
    <div className="bz-soon">
      <section className="bz-soon__intro">
        <span className="bz-soon__badge">{t('biz.soon.badge', 'Coming soon')}</span>
        <h2>{t('biz.soon.title', 'Run your cake business like a pro')}</h2>
        <p>{t('biz.soon.lead', 'Ten connected tools to know your real costs, set prices that pay you, send clear quotations and plan your production. Pre-register and get access the moment it opens.')}</p>
        <Cta />
      </section>

      <section className="bz-trailer" aria-label={t('biz.soon.trailer', 'A tour of My Business')}
        onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
        <div className="bz-trailer__screen">
          <div className="bz-trailer__bar" aria-hidden="true">
            <span /><span /><span />
            <b>saralowe.com/business</b>
          </div>
          <div className="bz-trailer__tabs" aria-hidden="true" ref={tabsRef}>
            {TABS.map((x, i) => (
              <span key={x.key} className={i === slide ? 'is-on' : ''}><i className={`isax ${x.icon}`} />{t(`biz.nav.${x.key}`, x.label)}</span>
            ))}
          </div>
          <div className="bz-trailer__frame" ref={frameRef} aria-hidden="true">
            <div key={`${slide}-${running ? 'run' : 'stop'}`} ref={screenRef}
              className={`bz-trailer__view${running && !reduced ? ' is-moving' : ''}`}
              style={{ ['--bz-travel' as string]: `-${travel}px`, ['--bz-slide' as string]: `${SLIDE_MS}ms` }}
              // The screens are a picture of the product: nothing inside can be clicked or focused.
              {...({ inert: true } as object)}>
              <TrailerMode.Provider value={true}>
              {tab.key === 'dashboard' && <Dashboard {...props} />}
              {tab.key === 'pantry' && <Pantry {...props} />}
              {tab.key === 'preparations' && <Preparations {...props} />}
              {tab.key === 'recipes' && <Recipes {...props} />}
              {tab.key === 'products' && <Products {...props} />}
              {tab.key === 'costing' && <Costing {...props} />}
              {tab.key === 'quotes' && <Quotes {...props} />}
              {tab.key === 'planner' && <Planner {...props} />}
              {tab.key === 'shopping' && <Shopping {...props} />}
              {tab.key === 'settings' && <SettingsSection {...props} />}
              </TrailerMode.Provider>
            </div>
          </div>
          <span className="bz-trailer__sample">{t('biz.soon.sample', 'Example data')}</span>
        </div>

        <div className="bz-trailer__caption" aria-live="polite">
          <span className="bz-trailer__num" dir="ltr">{String(slide + 1).padStart(2, '0')} / {TABS.length}</span>
          <h3><i className={`isax ${tab.icon}`} /> {t(`biz.nav.${tab.key}`, tab.label)}</h3>
          <p>{t(tab.lead, tab.leadText)}</p>
        </div>

        <div className="bz-trailer__controls">
          <button type="button" className="bz-trailer__ctl" onClick={() => setSlide((s) => (s - 1 + TABS.length) % TABS.length)} aria-label={t('biz.soon.prev', 'Previous')}>
            <i className="isax isax-arrow-left-2" />
          </button>
          <button type="button" className="bz-trailer__ctl" onClick={() => setPlaying((p) => !p)} aria-label={playing ? t('biz.soon.pause', 'Pause') : t('biz.soon.play', 'Play')}>
            <i className={`isax ${playing ? 'isax-pause' : 'isax-play'}`} />
          </button>
          <button type="button" className="bz-trailer__ctl" onClick={() => setSlide((s) => (s + 1) % TABS.length)} aria-label={t('biz.soon.next', 'Next')}>
            <i className="isax isax-arrow-right-3" />
          </button>
          <div className="bz-trailer__dots">
            {TABS.map((x, i) => (
              <button key={x.key} type="button" className={i === slide ? 'is-on' : ''} onClick={() => setSlide(i)}
                aria-label={t(`biz.nav.${x.key}`, x.label)} aria-current={i === slide ? 'step' : undefined}>
                {i === slide && running && <span style={{ animationDuration: `${SLIDE_MS}ms` }} />}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="bz-soon__modules">
        <h2>{t('biz.soon.inside', "What's inside")}</h2>
        <div className="bz-soon__grid">
          {TABS.map((x, i) => (
            <button type="button" key={x.key} className={`bz-soon__card bz-soon__card--${x.group}`}
              onClick={() => { setSlide(i); document.querySelector('.bz-trailer')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' }); }}>
              <i className={`isax ${x.icon}`} />
              <b>{t(`biz.nav.${x.key}`, x.label)}</b>
              <span>{t(x.lead, x.leadText)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="bz-soon__end">
        <h2>{t('biz.soon.endTitle', 'Be the first to use it')}</h2>
        <p>{t('biz.soon.private', 'Your workspace will be private: only you will see your prices, recipes and customers.')}</p>
        <Cta />
      </section>
    </div>
  );
};

export default ComingSoon;
