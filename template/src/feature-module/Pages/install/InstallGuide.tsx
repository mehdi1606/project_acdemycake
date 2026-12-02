/**
 * What the Install button opens where a website is not allowed to install itself (iPhone, some
 * Android browsers): a small phone that plays the taps one by one, the sentence for each tap, and
 * the page's big arrow still pointing at the real button underneath.
 */
import React, { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

type Words = { share: string; more: string; addHome: string; add: string; install: string; rtl: boolean };

export const DownloadIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M5 20h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Share = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 10.5H5a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8.5a1 1 0 0 0-1-1h-1" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Plus = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M12 8v8M8 12h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
);
const Chevron: React.FC<{ back?: boolean }> = ({ back }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={back ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Finger = () => <span className="sl-guide__finger" aria-hidden="true" />;

interface Props { android: boolean; moreFirst: boolean; top: boolean; words: Words; onClose: () => void }

const InstallGuide: React.FC<Props> = ({ android, moreFirst, top, words, onClose }) => {
  const { t } = useTranslation();
  const steps = android ? 2 : 3;
  const [step, setStep] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setStep((s) => (s + 1) % steps), 2600);
    return () => window.clearInterval(id);
  }, [steps]);

  const b = { b: <b className="sl-inst__word" /> };
  const captions = android
    ? [
        <Trans key="a1" i18nKey="install.guideAndroid1" defaults="Tap the <b>⋮</b> menu at the top right" components={b} />,
        <Trans key="a2" i18nKey="install.guideAndroid2" defaults="Tap <b>{{a}}</b>, then confirm" values={{ a: words.install }} components={b} />,
      ]
    : [
        moreFirst
          ? <Trans key="i1" i18nKey="install.guideIos1More" defaults="Tap <b>{{a}}</b> where the arrow points, then <b>{{b}}</b>" values={{ a: words.more, b: words.share }} components={b} />
          : <Trans key="i1" i18nKey="install.guideIos1" defaults="Tap <b>{{a}}</b> where the arrow points" values={{ a: words.share }} components={b} />,
        <Trans key="i2" i18nKey="install.guideIos2" defaults="Scroll down and tap <b>{{a}}</b>" values={{ a: words.addHome }} components={b} />,
        <Trans key="i3" i18nKey="install.guideIos3" defaults="Tap <b>{{a}}</b>: the logo appears on your home screen" values={{ a: words.add }} components={b} />,
      ];

  return (
    <div className={`sl-guide${top ? ' is-top' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sl-guide-title">
      <div className="sl-guide__card">
        <h2 id="sl-guide-title">{t('install.guideTitle', 'Follow these taps')}</h2>

        <div className={`sl-guide__phone${top ? ' is-top' : ''}`} aria-hidden="true" dir={words.rtl ? 'rtl' : 'ltr'}>
          <div className="sl-guide__screen">
            {/* 1 — the browser bar with the button to tap */}
            <div className={`sl-guide__scene${step === 0 ? ' is-on' : ''}`}>
              <div className="sl-guide__page"><span /><span /><span /></div>
              <div className={`sl-guide__bar${top ? ' is-top' : ''}`}>
                {android ? (
                  <><i className="sl-guide__url" /><span className="sl-guide__key is-hit">⋮<Finger /></span></>
                ) : moreFirst ? (
                  <><span className="sl-guide__key"><Chevron back /></span><i className="sl-guide__url" /><span className="sl-guide__key is-hit">•••<Finger /></span></>
                ) : (
                  <><span className="sl-guide__key"><Chevron back /></span><span className="sl-guide__key"><Chevron /></span><span className="sl-guide__key is-hit"><Share /><Finger /></span><span className="sl-guide__key">▢</span></>
                )}
              </div>
            </div>
            {/* 2 — the menu, with the row to tap */}
            <div className={`sl-guide__scene${step === 1 ? ' is-on' : ''}`}>
              <div className="sl-guide__page is-dim"><span /><span /><span /></div>
              <div className="sl-guide__sheet">
                <div className="sl-guide__row"><i /></div>
                <div className="sl-guide__row"><i /></div>
                <div className="sl-guide__row is-hit"><Plus /><em>{android ? words.install : words.addHome}</em><Finger /></div>
                <div className="sl-guide__row"><i /></div>
              </div>
            </div>
            {/* 3 — the confirmation */}
            {!android && (
              <div className={`sl-guide__scene${step === 2 ? ' is-on' : ''}`}>
                <div className="sl-guide__confirm">
                  <div className="sl-guide__confirm-bar"><span>✕</span><span className="is-hit">{words.add}<Finger /></span></div>
                  <img src="/assets/img/brand-icon/icon-192.png" alt="" />
                  <em>SARALÖWE</em>
                </div>
              </div>
            )}
          </div>
        </div>

        <ol className="sl-guide__caps">
          {captions.map((c, i) => (
            <li key={i} className={i === step ? 'is-on' : ''}><span>{i + 1}</span><p>{c}</p></li>
          ))}
        </ol>

        <button type="button" className="sl-inst__btn" onClick={onClose}>{t('install.guideGo', 'Got it, I’ll do it now')}</button>
      </div>
    </div>
  );
};

export default InstallGuide;
