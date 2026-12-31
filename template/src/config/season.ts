/**
 * Seasonal theme switch. Christmas runs from 20 November to 31 December, Morocco
 * time on the server's clock, so it ends for everyone at midnight on New Year's Eve
 * (useChristmasSeason re-checks every 30 s, so open pages change too).
 * `?xmas=on|off` forces it for the current browser tab.
 */
import { useEffect, useState } from 'react';
import { serverNow } from './promo';

const KEY = 'sl_xmas_override';

export function isChristmasSeason(d: Date = new Date(serverNow() + 3600 * 1000)): boolean {
  try {
    const q = new URLSearchParams(window.location.search).get('xmas');
    if (q === 'on' || q === 'off') sessionStorage.setItem(KEY, q);
    const o = sessionStorage.getItem(KEY);
    if (o === 'on') return true;
    if (o === 'off') return false;
  } catch { /* storage blocked: fall back to the date */ }
  // d is Morocco wall-clock time read in UTC (Morocco = UTC+1).
  const m = d.getUTCMonth(), day = d.getUTCDate();
  return (m === 10 && day >= 20) || m === 11;
}

/** Live version: true while the Christmas look is on, turns false at midnight without a reload. */
export function useChristmasSeason(): boolean {
  const [on, setOn] = useState(() => isChristmasSeason());
  useEffect(() => {
    const id = window.setInterval(() => setOn(isChristmasSeason()), 30000);
    return () => window.clearInterval(id);
  }, []);
  return on;
}

export const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
