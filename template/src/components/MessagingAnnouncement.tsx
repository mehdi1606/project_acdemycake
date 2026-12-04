/**
 * MessagingAnnouncement — a slim note at the top of every dashboard telling members
 * that they can now message each other. Each person closes it once (remembered on
 * this device); it is not shown on the messages pages themselves.
 */
import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../core/redux/hooks';
import { all_routes } from '../feature-module/router/all_routes';
import './messaging-announcement.css';

const KEY = 'sl_msg_announce_closed_';

const MessagingAnnouncement: React.FC = () => {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const user = useAppSelector((s) => s.auth.user);
  const key = user ? `${KEY}${user.id}` : '';
  const [closed, setClosed] = useState(() => {
    try { return !key || !!localStorage.getItem(key); } catch { return false; }
  });

  if (!user || closed || user.role === 'BRAND') return null;
  const messagesPath = user.role === 'INSTRUCTOR' || user.role === 'ADMIN' ? all_routes.instructorMessage : all_routes.studentMessage;
  if (pathname.startsWith(messagesPath) || pathname.startsWith('/admin/messages')) return null;

  const close = () => {
    try { localStorage.setItem(key, '1'); } catch { /* storage blocked */ }
    setClosed(true);
  };

  return (
    <div className="sl-msgann" role="status">
      <span className="sl-msgann__icon" aria-hidden="true"><i className="isax isax-messages-3" /></span>
      <p className="sl-msgann__text">
        <strong>{t('msgAnnounce.title', 'Messaging is here')}</strong>
        <span>{t('msgAnnounce.text', "You can now message any member: open their profile and tap Message. Tap a photo in the community to find them.")}</span>
      </p>
      <Link to={messagesPath} className="sl-msgann__btn" onClick={close}>
        {t('msgAnnounce.open', 'Open my messages')}
      </Link>
      <button type="button" className="sl-msgann__close" onClick={close} aria-label={t('common.close', 'Close')}>
        <i className="isax isax-close-circle" aria-hidden="true" />
      </button>
    </div>
  );
};

export default MessagingAnnouncement;
