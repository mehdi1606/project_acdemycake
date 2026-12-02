import React, { Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router";
import { authRoutes, publicRoutes } from "./router.link";
import Feature from "../feature";
import AuthFeature from "../authFeature";
import { useTranslation } from "react-i18next";

const PageLoader: React.FC = () => (
  <div style={{
    position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'var(--lx-bg, #faf9f7)', zIndex: 9999,
  }}>
    <div style={{
      width: 36, height: 36, borderRadius: '50%',
      border: '3px solid rgba(107, 29, 42, 0.15)',
      borderTopColor: 'var(--lx-primary, #6B1D2A)',
      animation: 'spin 0.8s linear infinite',
    }} />
  </div>
);

const ALLRoutes: React.FC = () => {
  const { i18n } = useTranslation();
  const { pathname } = useLocation();

  // Phones: a soft fade between pages, like an app (opacity only, so fixed bars never move).
  useEffect(() => {
    if (!document.documentElement.classList.contains('exp-mobile')) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    document.getElementById('root')?.animate?.([{ opacity: 0.3 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
  }, [pathname]);

  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<Feature key={i18n.language} />}>
          {publicRoutes.map((route, idx) => (
            <Route path={route.path} element={route.element} key={idx} />
          ))}
        </Route>

        <Route element={<AuthFeature key={i18n.language} />}>
          {authRoutes.map((route, idx) => (
            <Route path={route.path} element={route.element} key={idx} />
          ))}
        </Route>
      </Routes>
    </Suspense>
  );
};

export default ALLRoutes;
