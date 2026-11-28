/**
 * The official "Academy updates" post, pinned at the top of the community for everyone
 * (visitors included). It lists the updates the admin publishes (Admin → Updates) and the
 * site's patch notes, newest first, with the "turn on notifications" button underneath.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../../../../core/redux/hooks';
import { RELEASES, PatchItem } from '../../../../config/whatsNew';
import pushService, { AcademyUpdate } from '../../../../services/api/push.service';
import PushOptIn from '../../../../components/PushOptIn';

type Entry =
  | { kind: 'update'; id: string; date: string; item: AcademyUpdate }
  | { kind: 'release'; id: string; date: string; version: string; nameKey: string; name: string; items: PatchItem[] };

const AcademyUpdatesCard: React.FC = () => {
  const { t, i18n } = useTranslation();
  const ar = i18n.language.startsWith('ar');
  const role = useAppSelector((s) => s.auth.user?.role) as string | undefined;
  const { search } = useLocation();
  const wanted = useMemo(() => new URLSearchParams(search).get('update'), [search]);
  const [updates, setUpdates] = useState<AcademyUpdate[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [allItems, setAllItems] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    pushService.updates(20).then(setUpdates).catch(() => setUpdates([]));
  }, []);

  const entries: Entry[] = useMemo(() => {
    const list: Entry[] = [
      ...updates.map((u) => ({ kind: 'update' as const, id: u.id, date: u.createdAt, item: u })),
      ...RELEASES.map((r) => ({
        kind: 'release' as const, id: r.id, date: `${r.date}T12:00:00`, version: r.version, nameKey: r.nameKey, name: r.name,
        items: r.items.filter((it) => !it.audience || (role && it.audience.includes(role as any))),
      })),
    ];
    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [updates, role]);

  useEffect(() => {
    if (!wanted || !entries.some((e) => e.id === wanted)) return;
    setOpenId(wanted);
    if (entries[0]?.id !== wanted) setShowAll(true);
    window.setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
  }, [wanted, entries]);

  if (entries.length === 0) return null;
  const fmt = (d: string) => new Date(d).toLocaleDateString(ar ? 'ar-MA' : i18n.language, { day: 'numeric', month: 'long', year: 'numeric' });
  const [latest, ...older] = entries;

  const titleOf = (e: Entry) => e.kind === 'update'
    ? (ar && e.item.titleAr ? e.item.titleAr : e.item.title)
    : `${t(e.nameKey, e.name)} · ${t('whatsNew.patch', 'Patch')} ${e.version}`;

  const renderBody = (e: Entry, fold = false) => {
    if (e.kind === 'update') {
      const body = ar && e.item.bodyAr ? e.item.bodyAr : e.item.body;
      const link = e.item.linkUrl;
      return (
        <div className="cf-upd__body">
          <p dir="auto">{body}</p>
          {link && (link.startsWith('/')
            ? <Link to={link} className="cf-upd__cta">{t('academyUpdates.open', 'Open')} <i className="isax isax-arrow-right-3" aria-hidden="true" /></Link>
            : <a href={link} target="_blank" rel="noopener noreferrer" className="cf-upd__cta">{t('academyUpdates.open', 'Open')} <i className="isax isax-arrow-right-3" aria-hidden="true" /></a>)}
        </div>
      );
    }
    const shown = fold && !allItems ? e.items.slice(0, 3) : e.items;
    return (
      <>
      <ul className="cf-upd__items">
        {shown.map((it) => (
          <li key={it.titleKey}>
            <i className={`isax ${it.icon}`} aria-hidden="true" />
            <div><strong>{t(it.titleKey, it.title)}</strong><span>{t(it.textKey, it.text)}</span></div>
          </li>
        ))}
      </ul>
      {shown.length < e.items.length && (
        <button type="button" className="cf-link" onClick={() => setAllItems(true)}>
          {t('academyUpdates.allChanges', { count: e.items.length, defaultValue: 'See all {{count}} changes' })}
        </button>
      )}
      </>
    );
  };

  return (
    <div className="cf-post cf-upd" ref={ref} id="academy-updates">
      <div className="cf-post__head">
        <span className="cf-upd__avatar"><img src="/assets/img/brand-icon/icon-192.png" alt="" /></span>
        <div className="cf-post__who">
          <span className="cf-post__name">SARALÖWE Academy <span className="cf-upd__official">{t('academyUpdates.official', 'Official')}</span></span>
          <span className="cf-post__meta"><i className="fa-solid fa-thumbtack" aria-hidden="true" /> {t('academyUpdates.title', 'Academy updates')} · {fmt(latest.date)}</span>
        </div>
      </div>

      <div className="cf-upd__latest">
        <h3 dir="auto">{titleOf(latest)}</h3>
        {renderBody(latest, true)}
      </div>

      {older.length > 0 && (
        <div className="cf-upd__older">
          <button type="button" className="cf-link cf-link--muted" onClick={() => setShowAll((s) => !s)} aria-expanded={showAll}>
            {showAll ? t('academyUpdates.hideEarlier', 'Hide earlier updates') : t('academyUpdates.seeEarlier', { count: older.length, defaultValue: 'See earlier updates ({{count}})' })}
          </button>
          {showAll && (
            <ul>
              {older.map((e) => (
                <li key={e.id}>
                  <button type="button" className="cf-upd__row" onClick={() => setOpenId(openId === e.id ? null : e.id)} aria-expanded={openId === e.id}>
                    <span dir="auto">{titleOf(e)}</span>
                    <time>{fmt(e.date)}</time>
                  </button>
                  {openId === e.id && renderBody(e)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="cf-upd__push"><PushOptIn variant="inline" /></div>
    </div>
  );
};

export default AcademyUpdatesCard;
