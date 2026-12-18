import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

const IMG = '/assets/img/coffret';

type Group = 'cake' | 'ginger' | 'madeleines';
const GROUPS: Group[] = ['cake', 'ginger', 'madeleines'];
const SLIDES: { group: Group; file: string }[] = [
  { group: 'cake', file: 'ny-1' },
  { group: 'cake', file: 'ny-2' },
  { group: 'ginger', file: 'ny-3' },
  { group: 'madeleines', file: 'ny-4' },
];

/** Photo slider of the New Year box: the cake, the gingerbread and the madeleines. */
const CoffretGallery: React.FC<{ badge?: React.ReactNode }> = ({ badge }) => {
  const { t } = useTranslation();
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const current = useRef(0);
  const lockUntil = useRef(0); // ignore the observer while a button-driven scroll runs
  const show = (n: number) => { current.current = n; setActive(n); };

  const label: Record<Group, string> = {
    cake: t('coffret.galCake', 'The cake'),
    ginger: t('coffret.ginger', 'Gingerbread XL'),
    madeleines: t('coffret.madeleines', '6 Madeleines'),
  };

  // Follow the slide in view while the visitor swipes.
  useEffect(() => {
    const el = track.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting && Date.now() > lockUntil.current) show(Number((e.target as HTMLElement).dataset.i));
      }),
      { root: el, threshold: 0.6 },
    );
    el.querySelectorAll('[data-i]').forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  const go = (i: number) => {
    const n = (i + SLIDES.length) % SLIDES.length;
    const el = track.current;
    const slide = el?.querySelector<HTMLElement>(`[data-i="${n}"]`);
    if (!el || !slide) return;
    // Scroll the track only (never the page), in both reading directions.
    const left = slide.offsetLeft - (el.clientWidth - slide.clientWidth) / 2;
    const rtl = getComputedStyle(el).direction === 'rtl';
    lockUntil.current = Date.now() + 700;
    el.scrollTo({ left: rtl ? -(el.scrollWidth - el.clientWidth - left) : left, behavior: 'smooth' });
    show(n);
  };

  const group = SLIDES[active].group;

  return (
    <div className="ny-gal">
      <div className="ny-gal__tabs" role="tablist">
        {GROUPS.map((g) => (
          <button key={g} type="button" role="tab" aria-selected={group === g}
            className={`ny-gal__tab${group === g ? ' is-on' : ''}`}
            onClick={() => go(SLIDES.findIndex((s) => s.group === g))}>
            {label[g]}
          </button>
        ))}
      </div>

      <div className="ny-gal__frame">
        <div className="ny-gal__track" ref={track}>
          {SLIDES.map((s, i) => (
            <figure key={s.file} className="ny-gal__slide" data-i={i}>
              <img
                src={`${IMG}/${s.file}.webp`}
                srcSet={`${IMG}/${s.file}-sm.webp 640w, ${IMG}/${s.file}.webp 1200w`}
                sizes="(max-width: 560px) 92vw, 480px"
                alt={`${label[s.group]} · ${i + 1}/${SLIDES.length}`}
                loading={i === 0 ? 'eager' : 'lazy'}
                decoding="async"
                width={1200}
                height={1500}
              />
            </figure>
          ))}
        </div>
        <button type="button" className="ny-gal__nav ny-gal__nav--prev" onClick={() => go(current.current - 1)}
          aria-label={t('coffret.galPrev', 'Previous photo')}>
          <i className="isax isax-arrow-left-2" />
        </button>
        <button type="button" className="ny-gal__nav ny-gal__nav--next" onClick={() => go(current.current + 1)}
          aria-label={t('coffret.galNext', 'Next photo')}>
          <i className="isax isax-arrow-right-3" />
        </button>
        {badge}
      </div>

      <div className="ny-gal__dots">
        {SLIDES.map((s, i) => (
          <button key={s.file} type="button" className={`ny-gal__dot${i === active ? ' is-on' : ''}`}
            onClick={() => go(i)} aria-label={`${label[s.group]} · ${i + 1}/${SLIDES.length}`} />
        ))}
      </div>
    </div>
  );
};

export default CoffretGallery;
