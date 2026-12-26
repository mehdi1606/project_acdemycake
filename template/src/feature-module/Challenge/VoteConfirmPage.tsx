/**
 * /challenge/vote/confirm?token=… — the link in a guest's vote email.
 * One click makes the vote count; opening the link again is harmless.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { all_routes } from '../router/all_routes';
import { challengeService, ConfirmVoteResult } from '../../services/api/challenge.service';
import { rememberGuestVote, voteErrorText } from './ChallengeParts';
import './challenge.css';
import './cake-page.css';

const VoteConfirmPage: React.FC = () => {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [res, setRes] = useState<ConfirmVoteResult | null>(null);
  const [err, setErr] = useState('');
  const sent = useRef(false); // StrictMode runs effects twice in development

  useEffect(() => {
    document.title = `${t('challenge.confirm.title', 'Confirm your vote')} · SARALÖWE`;
    if (sent.current) return;
    sent.current = true;
    if (!token) { setErr(t('challenge.confirm.noToken', 'This link is not complete. Open the button in the email again.')); return; }
    challengeService.confirmVote(token)
      .then((r) => { setRes(r); rememberGuestVote(r.entryId, 'confirmed'); })
      .catch((e) => setErr(voteErrorText(e, t)));
  }, [token, t]);

  return (
    <div className="ch-page cp">
      <section className="cp-missing ch-wrap ch-confirm">
        {!res && !err && <p>{t('challenge.confirm.working', 'Confirming your vote…')}</p>}
        {res && (
          <>
            <div className="ch-gv__icon" aria-hidden="true">★</div>
            <h1>{res.status === 'ALREADY_CONFIRMED'
              ? t('challenge.confirm.already', 'Your vote was already confirmed')
              : t('challenge.confirm.done', 'Thank you, your vote counts!')}</h1>
            <p>{t('challenge.confirm.for', { title: res.cakeTitle, defaultValue: 'Your vote for “{{title}}” is in the live ranking.' })}</p>
            <div className="ch-cta">
              <Link to={`/challenge/cake/${res.entryId}`} className="ch-btn ch-btn--gold">{t('challenge.confirm.seeCake', 'See the cake')}</Link>
              <Link to={`${all_routes.challenge}#ch-gallery`} className="ch-btn ch-btn--line ch-confirm__line">{t('challenge.cake.backAll', 'See all the cakes')}</Link>
            </div>
          </>
        )}
        {err && (
          <>
            <h1>{t('challenge.confirm.failTitle', 'This vote could not be confirmed')}</h1>
            <p className="ch-alert" role="alert">{err}</p>
            <Link to={`${all_routes.challenge}#ch-gallery`} className="ch-btn ch-btn--gold">{t('challenge.cake.backAll', 'See all the cakes')}</Link>
          </>
        )}
      </section>
    </div>
  );
};

export default VoteConfirmPage;
