/**
 * "Happy 2027": a quiet greeting at the top of the home page for the first week of the year.
 * It appears on its own at midnight Morocco time (server clock, checked every 15 s, so an open
 * page changes too) and leaves on 8 January. Preview any time with `?greeting=2027`.
 */
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { serverNow } from '../../config/promo';
import './happy-new-year.css';

const STARTS = Date.parse('2027-01-01T00:00:00+01:00');
const ENDS = Date.parse('2027-01-08T00:00:00+01:00');
const LIONS = `${process.env.PUBLIC_URL}/assets/img/Logos/saralowe-lions-crimson.svg`;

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

const HappyNewYear: React.FC = () => {
  const { t } = useTranslation();
  return (
    <section className="sl-ny27" aria-label={t('ny27.aria', 'Happy New Year 2027')}>
      <span className="sl-ny27__spark sl-ny27__spark--a" aria-hidden="true" />
      <span className="sl-ny27__spark sl-ny27__spark--b" aria-hidden="true" />
      <span className="sl-ny27__spark sl-ny27__spark--c" aria-hidden="true" />
      <div className="sl-ny27__in">
        <span className="sl-ny27__crest" style={{ ['--crest' as string]: `url("${LIONS}")` }} aria-hidden="true" />
        <span className="sl-ny27__house">SARALÖWE Academy</span>
        <p className="sl-ny27__script" lang="en">Happy New Year</p>
        <h2 className="sl-ny27__year">2027</h2>
        <span className="sl-ny27__rule" aria-hidden="true" />
        <p className="sl-ny27__wish">{t('ny27.wish', 'Thank you for baking with us. May this year be sweeter still.')}</p>
        <p className="sl-ny27__ar" lang="ar" dir="rtl">سنة سعيدة</p>
      </div>
    </section>
  );
};

export default HappyNewYear;
