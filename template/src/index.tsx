import React from 'react';
import ReactDOM from 'react-dom/client';
import { i18nReady } from './i18n/i18n'; // ← must be imported before any component
import "../src/style/css/iconsax.css";
import PhoneNotifications from './components/PhoneNotifications';
import NetworkStatus from './components/NetworkStatus';
import MaintenanceGate from './components/MaintenanceGate';
import ALLRoutes from './feature-module/router/router';
import ErrorBoundary from './components/ErrorBoundary';
import { BrowserRouter } from 'react-router-dom';
import { base_path } from './environment';
import "../node_modules/bootstrap/dist/css/bootstrap.min.css";
import './index.scss';
import { Provider } from 'react-redux';
import store from './core/redux/store';
import "../node_modules/@tabler/icons-webfont/dist/tabler-icons.css";
import "../node_modules/@fortawesome/fontawesome-free/css/fontawesome.min.css";
import "../node_modules/@fortawesome/fontawesome-free/css/all.min.css";
// Phones only (max-width 767.98px) — loaded last so it wins; desktop is untouched.
import "./style/css/mobile-premium.css";
import "./style/css/app-feel.css";
import "../node_modules/bootstrap/dist/js/bootstrap.bundle.min.js";
import { App as AntdApp, notification } from 'antd';
import PremiumPromoPopup from './feature-module/common/PremiumPromoPopup';
import ExperienceChooser from './experience/ExperienceChooser';
import MobileStage from './experience/MobileStage';
import { applyExperience, isStage, needsChoice } from './experience/experience';

// Global listener for background API errors (server errors, network failures)
window.addEventListener('app:api-error', (e) => {
  const msg = (e as CustomEvent<{ message: string }>).detail?.message;
  if (msg) {
    notification.error({
      message: 'Request Failed',
      description: msg,
      placement: 'topRight',
      duration: 5,
    });
  }
});

// Android keeps its "install app" offer for us; the /install page shows it as one button.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  (window as any).__slInstallPrompt = e;
  window.dispatchEvent(new Event('sl:install-ready'));
});

// Browser translation (Chrome "Translate to French", Edge, Safari) swaps the page's text nodes for
// its own. When React later removes or moves one of them it no longer finds it and the whole page
// crashes ("Une erreur s'est produite" at the last quiz question). Make those two DOM calls forgiving.
// Known React issue: github.com/facebook/react/issues/11538
if (typeof Node === 'function' && Node.prototype) {
  const origRemove = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) return child; // the translator already took it out
    return origRemove.call(this, child) as T;
  };
  const origInsert = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, ref: Node | null): T {
    if (ref && ref.parentNode !== this) return origInsert.call(this, node, null) as T;
    return origInsert.call(this, node, ref) as T;
  };
}

// One art-directed look: forget any old light/dark choice.
try { localStorage.removeItem('dataTheme'); } catch { /* ignore */ }
document.documentElement.classList.remove('dark-mode');

const root = ReactDOM.createRoot(
  document.getElementById('root') as HTMLElement
);

const renderApp = () => root.render(
  <React.StrictMode>
    <Provider store={store}>
      <BrowserRouter basename={base_path}>
        <AntdApp>
          <ErrorBoundary>
            <NetworkStatus />
            <MaintenanceGate>
              <PremiumPromoPopup />
              <PhoneNotifications />
              <ALLRoutes />
            </MaintenanceGate>
          </ErrorBoundary>
        </AntdApp>
      </BrowserRouter>
    </Provider>
  </React.StrictMode>
);

// The worker gives the app its "no connection" page and a fast start from cache (see public/sw.js).
if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => { /* private mode, old browser */ });
  });
}

/** Mobile chosen on a computer → the phone stage; otherwise the app itself. */
const renderExperience = () => (isStage() ? root.render(<MobileStage />) : renderApp());

// Draw once the visitor's language is ready (instant for English, one small chunk for Arabic).
i18nReady.finally(() => {
  if (needsChoice()) {
    root.render(<ExperienceChooser onChoose={(mode) => { applyExperience(mode); renderExperience(); }} />);
  } else {
    renderExperience();
  }
});

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
