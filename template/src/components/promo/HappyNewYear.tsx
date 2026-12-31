/**
 * "Happy 2027" on the home hero for the first week of the year. It switches on by itself at
 * midnight Morocco time (server clock, checked every 15 s, so an open page changes too) and
 * off on 8 January. Preview any time with `?greeting=2027` (`?greeting=off` to stop).
 */
import { useEffect, useState } from 'react';
import { serverNow } from '../../config/promo';

const STARTS = Date.parse('2027-01-01T00:00:00+01:00');
const ENDS = Date.parse('2027-01-08T00:00:00+01:00');

function previewOn(): boolean {
  try {
    const q = new URLSearchParams(window.location.search).get('greeting');
    if (q === 'off') sessionStorage.removeItem('sl_greeting_preview');
    else if (q === '2027') sessionStorage.setItem('sl_greeting_preview', '1');
    return sessionStorage.getItem('sl_greeting_preview') === '1';
  } catch {
    return false;
  }
}

export function useNewYearGreeting(): boolean {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 15000);
    return () => window.clearInterval(id);
  }, []);
  const now = serverNow();
  return previewOn() || (now >= STARTS && now < ENDS);
}
