/**
 * saralowe.ma/install — where the QR code on the posters leads.
 * A website cannot put itself on a phone: the person always confirms. This page makes that as short
 * as the phone allows:
 *  - Android (Chrome, Samsung): one button, the phone's own "Install" window, done;
 *  - iPhone/iPad: Apple gives websites no button, so a bouncing arrow points at the exact Safari
 *    button to tap, with the names written in the phone's own language;
 *  - Instagram / Facebook / TikTok browsers cannot add apps: we say how to open the real browser;
 *  - already inside the app: straight to the home page.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import InstallGuide, { DownloadIcon } from './InstallGuide';
import './install.css';

const LOGO = '/assets/img/brand-icon/icon-512.png';
const PAGE_URL = 'https://www.saralowe.ma/install';
const DEFAULT_LANG_KEY = 'sl_install_lang_default';

type Platform = 'ios' | 'android' | 'desktop';
type Arrow = 'bottom-center' | 'bottom-left' | 'bottom-right' | 'top-right' | 'none';

const ua = () => navigator.userAgent || '';
const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;

function detect() {
  const u = ua();
  const iPad = /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1);
  const ios = iPad || /iPhone|iPod/.test(u);
  const android = /Android/i.test(u);
  const platform: Platform = ios ? 'ios' : android ? 'android' : 'desktop';
  // Browsers inside other apps cannot add anything to the home screen.
  const inApp = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Snapchat|Line\/|; wv\)/i.test(u);
  const iosChrome = ios && /CriOS/.test(u);
  const iosOther = ios && /FxiOS|EdgiOS|OPiOS/.test(u);
  // Safari 26 (iOS 26) moved Share into the "⋯" menu at the bottom.
  const safariVersion = Number((/Version\/(\d+)/.exec(u) || [])[1] || 0);
  const newSafari = ios && !iosChrome && !iosOther && safariVersion >= 26;
  return { platform, iPad, inApp, iosChrome, iosOther, newSafari };
}

/** Button names as the phone shows them (the phone's language, not the page's). */
function phoneWords() {
  const l = (navigator.language || 'en').toLowerCase();
  if (l.startsWith('ar')) return { share: 'مشاركة', more: '•••', addHome: 'إضافة إلى الشاشة الرئيسية', add: 'إضافة', install: 'تثبيت التطبيق', rtl: true };
  if (l.startsWith('fr')) return { share: 'Partager', more: '•••', addHome: "Sur l'écran d'accueil", add: 'Ajouter', install: "Installer l'application", rtl: false };
  return { share: 'Share', more: '•••', addHome: 'Add to Home Screen', add: 'Add', install: 'Install app', rtl: false };
}

const ShareIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 10.5H5a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8.5a1 1 0 0 0-1-1h-1" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const MoreIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="5" cy="12" r="1.9" fill="currentColor" /><circle cx="12" cy="12" r="1.9" fill="currentColor" /><circle cx="19" cy="12" r="1.9" fill="currentColor" /></svg>
);
const AddIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M12 8v8M8 12h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
);
const DotsIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="5" r="1.9" fill="currentColor" /><circle cx="12" cy="12" r="1.9" fill="currentColor" /><circle cx="12" cy="19" r="1.9" fill="currentColor" /></svg>
);

const Step: React.FC<{ n: number; icon: React.ReactNode; children: React.ReactNode }> = ({ n, icon, children }) => (
  <li className="sl-inst__step">
    <span className="sl-inst__num">{n}</span>
    <span className="sl-inst__text">{children}</span>
    <span className="sl-inst__key">{icon}</span>
  </li>
);

const InstallApp: React.FC = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const env = useMemo(detect, []);
  const words = useMemo(phoneWords, []);
  const [prompt, setPrompt] = useState<any>((window as any).__slInstallPrompt || null);
  const [installed, setInstalled] = useState(false);
  const [waited, setWaited] = useState(false);
  const [copied, setCopied] = useState(false);
  const [guide, setGuide] = useState(false);

  // Opened from the home-screen icon: the app is already there.
  useEffect(() => { if (isStandalone()) navigate('/', { replace: true }); }, [navigate]);

  // Most people who scan the poster read Arabic: start in Arabic unless the phone is in English.
  useEffect(() => {
    let first = false;
    try { first = !sessionStorage.getItem(DEFAULT_LANG_KEY); sessionStorage.setItem(DEFAULT_LANG_KEY, '1'); } catch { /* storage blocked */ }
    const phoneEnglish = (navigator.language || '').toLowerCase().startsWith('en');
    if (first && !phoneEnglish && !i18n.language.startsWith('ar')) i18n.changeLanguage('ar');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = t('install.docTitle', 'Add SARALÖWE to your phone');
    const ready = () => setPrompt((window as any).__slInstallPrompt || null);
    const done = () => { setInstalled(true); setPrompt(null); (window as any).__slInstallPrompt = null; };
    window.addEventListener('sl:install-ready', ready);
    window.addEventListener('appinstalled', done);
    const timer = window.setTimeout(() => setWaited(true), 2500);
    return () => {
      document.title = prevTitle;
      window.removeEventListener('sl:install-ready', ready);
      window.removeEventListener('appinstalled', done);
      window.clearTimeout(timer);
    };
  }, [t]);

  const install = async () => {
    if (!prompt) return;
    try {
      prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice?.outcome === 'accepted') setInstalled(true);
    } catch { /* the phone closed it */ }
    (window as any).__slInstallPrompt = null;
    setPrompt(null);
  };

  const androidIntent = 'intent://www.saralowe.ma/install#Intent;scheme=https;package=com.android.chrome;end';

  /** The one Install button: installs where the phone allows it, otherwise opens the guide. */
  const onInstall = () => {
    if (prompt) { install(); return; }
    if (env.inApp) {
      // Leave Instagram/Facebook for the real browser, where adding the app works.
      window.location.href = env.platform === 'android' ? androidIntent : 'x-safari-https://www.saralowe.ma/install';
      return;
    }
    if (env.platform === 'android' && !/Chrome\//.test(ua()) ) { window.location.href = androidIntent; return; }
    setGuide(true);
  };

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(PAGE_URL); setCopied(true); window.setTimeout(() => setCopied(false), 2500); } catch { /* not allowed */ }
  };

  const toggleLang = () => i18n.changeLanguage(i18n.language.startsWith('ar') ? 'en' : 'ar');

  // Where the arrow points: the button to tap first, as each browser lays it out.
  let arrow: Arrow = 'none';
  if (env.platform === 'ios' && !env.inApp && !installed) {
    if (env.iPad || env.iosChrome) arrow = 'top-right';
    else if (env.newSafari) arrow = words.rtl ? 'bottom-left' : 'bottom-right';
    else if (!env.iosOther) arrow = 'bottom-center';
  }
  // Android without the one-tap window: Chrome's ⋮ menu is at the top right.
  if (env.platform === 'android' && !env.inApp && !installed && !prompt) arrow = 'top-right';

  // A sentence with the phone's button names in bold: <b>{{a}}</b>, <b>{{b}}</b>.
  const say = (key: string, def: string, vals: Record<string, string> = {}) => (
    <Trans i18nKey={key} defaults={def} values={vals} components={{ b: <b className="sl-inst__word" /> }} />
  );

  const bigButton = (
    <button type="button" className="sl-inst__btn sl-inst__btn--install" onClick={onInstall}>
      <DownloadIcon />
      {env.inApp
        ? (env.platform === 'android' ? t('install.openChrome', 'Open in Chrome') : t('install.openSafari', 'Open in Safari'))
        : t('install.button', 'Install the app')}
    </button>
  );

  let body: React.ReactNode;
  if (installed) {
    body = (
      <div className="sl-inst__done">
        <div className="sl-inst__check" aria-hidden="true">✓</div>
        <h2>{t('install.doneTitle', 'SARALÖWE is on your phone')}</h2>
        <p>{t('install.doneText', 'Open it from your home screen, sign in, and turn notifications on when it asks.')}</p>
      </div>
    );
  } else if (env.inApp) {
    body = (
      <>
        <p className="sl-inst__lead">{t('install.inAppLead', 'This page is open inside another app, which cannot add apps to your phone. Open it in your phone’s browser:')}</p>
        {bigButton}
        {env.platform !== 'android' && (
          <ol className="sl-inst__steps sl-inst__steps--after">
            <Step n={1} icon={<MoreIcon />}>{t('install.inAppStep1', 'Tap the ••• menu at the top or bottom of the screen')}</Step>
            <Step n={2} icon={<span className="sl-inst__safari">Safari</span>}>{t('install.inAppStep2', 'Choose “Open in Safari” (or “Open in browser”)')}</Step>
          </ol>
        )}
        <button type="button" className="sl-inst__ghost" onClick={copyLink}>
          {copied ? t('install.copied', 'Link copied — paste it in Safari or Chrome') : t('install.copyLink', 'Copy the link')}
        </button>
      </>
    );
  } else if (env.platform === 'android') {
    body = prompt ? (
      <>
        <p className="sl-inst__lead">{t('install.androidLead', 'One tap and SARALÖWE is on your home screen, with its logo, like any app.')}</p>
        {bigButton}
        <p className="sl-inst__hint">{t('install.androidHint', 'Your phone will ask you to confirm: tap “Install”.')}</p>
      </>
    ) : (
      <>
        {bigButton}
        <p className="sl-inst__lead sl-inst__lead--after">{t('install.androidManualLead', 'Two taps in your browser:')}</p>
        <ol className="sl-inst__steps">
          <Step n={1} icon={<DotsIcon />}>{t('install.androidStep1', 'Tap the ⋮ menu at the top right')}</Step>
          <Step n={2} icon={<AddIcon />}>{say('install.androidStep2', 'Tap <b>{{a}}</b> or <b>{{b}}</b>', { a: words.install, b: words.addHome })}</Step>
        </ol>
        {waited && <a className="sl-inst__ghost" href={androidIntent}>{t('install.openChromeHint', 'Not working? Open this page in Chrome')}</a>}
      </>
    );
  } else if (env.platform === 'ios') {
    const shareFirst = !env.newSafari || env.iosChrome;
    body = (
      <>
        {bigButton}
        <p className="sl-inst__lead sl-inst__lead--after">{t('install.iosLead', 'Apple asks you to add it yourself. Three taps, about 10 seconds:')}</p>
        <ol className="sl-inst__steps">
          {shareFirst ? (
            <Step n={1} icon={<ShareIcon />}>{env.iPad || env.iosChrome
                ? say('install.iosShareTop', 'Tap the <b>{{a}}</b> button at the top, where the arrow points', { a: words.share })
                : say('install.iosShareBottom', 'Tap the <b>{{a}}</b> button at the bottom, where the arrow points', { a: words.share })}</Step>
          ) : (
            <Step n={1} icon={<MoreIcon />}>{say('install.iosMore', 'Tap the <b>{{a}}</b> button at the bottom, where the arrow points, then <b>{{b}}</b>', { a: words.more, b: words.share })}</Step>
          )}
          <Step n={2} icon={<AddIcon />}>{say('install.iosAddHome', 'Scroll down and tap <b>{{a}}</b>', { a: words.addHome })}</Step>
          <Step n={3} icon={<span className="sl-inst__add">{words.add}</span>}>{say('install.iosAdd', 'Tap <b>{{a}}</b> at the top', { a: words.add })}</Step>
        </ol>
        {env.iosOther && <p className="sl-inst__hint">{t('install.useSafari', 'If you don’t see it, open this page in Safari.')}</p>}
      </>
    );
  } else {
    body = (
      <>
        <p className="sl-inst__lead">{t('install.desktopLead', 'Open this page on your phone: scan the code with your camera.')}</p>
        <img className="sl-inst__qr" src="/assets/img/install/saralowe-install-qr.png" alt={t('install.qrAlt', 'QR code to add SARALÖWE to your phone')} />
        {prompt && <button type="button" className="sl-inst__ghost" onClick={onInstall}>{t('install.desktopInstall', 'Or install it on this computer')}</button>}
      </>
    );
  }

  return (
    <main className="sl-inst" dir={i18n.language.startsWith('ar') ? 'rtl' : 'ltr'}>
      <button type="button" className="sl-inst__lang" onClick={toggleLang}>{i18n.language.startsWith('ar') ? 'English' : 'العربية'}</button>
      <div className="sl-inst__card">
        <img className="sl-inst__logo" src={LOGO} alt="SARALÖWE" />
        <h1>{t('install.title', 'Add SARALÖWE to your phone')}</h1>
        <p className="sl-inst__sub">{t('install.sub', 'Your courses one tap away, and a notification when someone replies to you or a new course is out.')}</p>
        {body}
        {!installed && (
          <button type="button" className="sl-inst__skip" onClick={() => navigate('/')}>{t('install.skip', 'Continue to the website')}</button>
        )}
      </div>
      {guide && !installed && (
        <InstallGuide
          android={env.platform === 'android'}
          moreFirst={env.platform === 'ios' && env.newSafari && !env.iosChrome}
          top={env.platform === 'android' || env.iPad || env.iosChrome}
          words={words}
          onClose={() => setGuide(false)}
        />
      )}
      {arrow !== 'none' && (
        <div className={`sl-inst__arrow sl-inst__arrow--${arrow}${guide ? ' is-guide' : ''}`} aria-hidden="true">
          <span className="sl-inst__bubble">{env.platform === 'android' ? <DotsIcon /> : env.newSafari && !env.iosChrome ? <MoreIcon /> : <ShareIcon />}</span>
          <svg viewBox="0 0 40 64" width="40" height="64"><path d="M20 4v50M8 42l12 14 12-14" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
      )}
    </main>
  );
};

export default InstallApp;
