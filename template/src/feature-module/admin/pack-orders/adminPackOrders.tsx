/**
 * Admin: New Year box order requests (from the page /nouvelan).
 * Call or WhatsApp each customer, move the request through its statuses, keep a private note,
 * and close the orders when the boxes are all booked.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../../components/LuxuryDashboardLayout';
import { extractApiError } from '../../../services/api/error.utils';
import { coffretService, CoffretOrder, CoffretStatus } from '../../../services/api/coffret.service';
import { all_routes } from '../../router/all_routes';
import '../challenge/adminChallenge.css';
import './adminPackOrders.css';

const STATUSES: CoffretStatus[] = ['NEW', 'CONTACTED', 'CONFIRMED', 'DELIVERED', 'CANCELLED'];

const waNumber = (phone: string) => {
  const d = phone.replace(/[^0-9]/g, '');
  if (d.startsWith('212')) return d;
  if (d.startsWith('0')) return `212${d.slice(1)}`;
  return d;
};

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const AdminPackOrders: React.FC = () => {
  const { t, i18n } = useTranslation();
  const ar = (i18n.language || '').startsWith('ar');
  const [orders, setOrders] = useState<CoffretOrder[] | null>(null);
  const [open, setOpen] = useState<boolean | null>(null);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState<CoffretStatus | 'ALL'>('ALL');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = () => coffretService.adminList()
    .then((r) => { setOrders(r.orders); setOpen(r.open); })
    .catch((e) => setErr(extractApiError(e)));

  useEffect(() => { load(); }, []);

  const label = (s: CoffretStatus) => ({
    NEW: t('packOrders.sNew', 'New'),
    CONTACTED: t('packOrders.sContacted', 'Contacted'),
    CONFIRMED: t('packOrders.sConfirmed', 'Confirmed'),
    DELIVERED: t('packOrders.sDelivered', 'Delivered'),
    CANCELLED: t('packOrders.sCancelled', 'Cancelled'),
  }[s]);

  const stats = useMemo(() => {
    const list = orders || [];
    const live = list.filter((o) => o.status !== 'CANCELLED');
    return {
      requests: list.length,
      fresh: list.filter((o) => o.status === 'NEW').length,
      boxes: live.reduce((n, o) => n + o.quantity, 0),
      confirmed: list.filter((o) => o.status === 'CONFIRMED' || o.status === 'DELIVERED')
        .reduce((n, o) => n + Number(o.total), 0),
    };
  }, [orders]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (orders || []).filter((o) => (filter === 'ALL' || o.status === filter)
      && (!needle || [o.ref, o.name, o.phone, o.city].some((v) => (v || '').toLowerCase().includes(needle))));
  }, [orders, filter, q]);

  const patch = async (o: CoffretOrder, body: { status?: CoffretStatus; adminNote?: string }) => {
    setBusy(o.id);
    setErr('');
    try {
      await coffretService.update(o.id, body);
      setOrders((list) => (list || []).map((x) => (x.id === o.id ? { ...x, ...body } : x)));
    } catch (e) {
      setErr(extractApiError(e));
    } finally {
      setBusy(null);
    }
  };

  const toggleOpen = async () => {
    const next = !open;
    const ok = window.confirm(next
      ? t('packOrders.confirmOpen', 'Open the orders again? The form comes back on /nouvelan and the button on the student dashboard.')
      : t('packOrders.confirmClose', 'Close the orders? The form on /nouvelan is replaced by "orders are closed" and the student button disappears.'));
    if (!ok) return;
    try {
      const r = await coffretService.setOpen(next);
      setOpen(r.open);
    } catch (e) {
      setErr(extractApiError(e));
    }
  };

  const exportCsv = () => {
    const head = ['ref', 'date', 'status', 'name', 'phone', 'city', 'mode', 'address', 'wanted', 'qty', 'total', 'note', 'admin note'];
    const rows = (orders || []).map((o) => [o.ref, o.createdAt, o.status, o.name, o.phone, o.city, o.deliveryMode,
      o.address, o.wantedDate, o.quantity, o.total, o.note, o.adminNote].map(csvCell).join(','));
    const blob = new Blob([`﻿${[head.join(','), ...rows].join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `coffret-nouvel-an-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const fmtDate = (iso?: string | null, withTime = false) => {
    if (!iso) return '';
    const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
    return d.toLocaleString(ar ? 'ar-MA' : i18n.language || 'fr', withTime
      ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
      : { weekday: 'short', day: 'numeric', month: 'short' });
  };

  return (
    <LuxuryDashboardLayout>
      <div className="cha po">
        <div className="cha__head">
          <div>
            <h1>{t('packOrders.title', 'New Year box orders')}</h1>
            <p>{t('packOrders.sub', 'Requests sent from the page /nouvelan. Call each customer, then move the request along.')}</p>
          </div>
          <div className="po-head-actions">
            <a className="po-btn po-btn--ghost" href={all_routes.nouvelAn} target="_blank" rel="noopener noreferrer">
              <i className="isax isax-export-3" /> {t('packOrders.viewPage', 'See the page')}
            </a>
            <button type="button" className="po-btn po-btn--ghost" onClick={exportCsv} disabled={!orders?.length}>
              <i className="isax isax-document-download" /> {t('packOrders.export', 'Export (CSV)')}
            </button>
          </div>
        </div>
        {err && <p className="cha__err" role="alert">{err}</p>}

        <div className={`po-open${open ? '' : ' is-closed'}`}>
          <div>
            <strong>{open == null ? t('common.loading', 'Loading…') : open
              ? t('packOrders.isOpen', 'Orders are open')
              : t('packOrders.isClosed', 'Orders are closed')}</strong>
            <span>{open
              ? t('packOrders.isOpenText', 'Anyone with the link can send a request; students see a button on their dashboard.')
              : t('packOrders.isClosedText', 'The page shows "orders are closed" and the student button is hidden.')}</span>
          </div>
          {open != null && (
            <button type="button" className={`po-btn ${open ? 'po-btn--danger' : 'po-btn--gold'}`} onClick={toggleOpen}>
              {open ? t('packOrders.close', 'Close the orders') : t('packOrders.open', 'Open the orders')}
            </button>
          )}
        </div>

        <div className="po-stats">
          <div><span>{t('packOrders.stRequests', 'Requests')}</span><strong>{stats.requests}</strong></div>
          <div className={stats.fresh ? 'is-hot' : ''}><span>{t('packOrders.stNew', 'To call')}</span><strong>{stats.fresh}</strong></div>
          <div><span>{t('packOrders.stBoxes', 'Boxes asked')}</span><strong>{stats.boxes}</strong></div>
          <div><span>{t('packOrders.stConfirmed', 'Confirmed')}</span><strong>{stats.confirmed} DH</strong></div>
        </div>

        <div className="po-tools">
          <div className="po-chips" role="tablist">
            {(['ALL', ...STATUSES] as const).map((s) => (
              <button key={s} type="button" role="tab" aria-selected={filter === s}
                className={`po-chip${filter === s ? ' is-on' : ''}`} onClick={() => setFilter(s)}>
                {s === 'ALL' ? t('packOrders.all', 'All') : label(s)}
                <em>{s === 'ALL' ? (orders || []).length : (orders || []).filter((o) => o.status === s).length}</em>
              </button>
            ))}
          </div>
          <input className="po-search" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={t('packOrders.search', 'Search a name, phone, city or reference')} />
        </div>

        {orders == null ? (
          <p className="po-empty">{t('common.loading', 'Loading…')}</p>
        ) : shown.length === 0 ? (
          <p className="po-empty">{orders.length ? t('packOrders.noMatch', 'No request matches.') : t('packOrders.none', 'No request yet. Share the link www.saralowe.ma/nouvelan')}</p>
        ) : (
          <div className="po-list">
            {shown.map((o) => (
              <article key={o.id} className={`po-card po-card--${o.status.toLowerCase()}`}>
                <header className="po-card__top">
                  <div>
                    <span className="po-ref">{o.ref}</span>
                    <span className="po-when">{fmtDate(o.createdAt, true)}</span>
                  </div>
                  <select value={o.status} disabled={busy === o.id}
                    onChange={(e) => patch(o, { status: e.target.value as CoffretStatus })}
                    className={`po-status po-status--${o.status.toLowerCase()}`}
                    aria-label={t('packOrders.status', 'Status')}>
                    {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
                  </select>
                </header>

                <div className="po-card__main">
                  <div className="po-who">
                    <h3>{o.name}</h3>
                    <p className="po-phone" dir="ltr">{o.phone}</p>
                    <div className="po-contact">
                      <a href={`tel:${o.phone}`} className="po-btn po-btn--small"><i className="isax isax-call" /> {t('packOrders.call', 'Call')}</a>
                      <a href={`https://wa.me/${waNumber(o.phone)}?text=${encodeURIComponent(t('packOrders.waHello', 'Hello {{name}}, this is Maison SARALÖWE about your New Year box ({{ref}}).', { name: o.name, ref: o.ref }))}`}
                        target="_blank" rel="noopener noreferrer" className="po-btn po-btn--small po-btn--wa">
                        <i className="isax isax-message" /> WhatsApp
                      </a>
                    </div>
                    {o.memberEmail && <p className="po-member"><i className="isax isax-user-tick" /> {t('packOrders.member', 'Member')}: {o.memberEmail}</p>}
                  </div>
                  <dl className="po-facts">
                    <div><dt>{t('packOrders.boxes', 'Boxes')}</dt><dd>{o.quantity} · <strong>{Number(o.total)} DH</strong></dd></div>
                    <div><dt>{t('packOrders.city', 'City')}</dt><dd>{o.city}</dd></div>
                    <div><dt>{t('packOrders.mode', 'Mode')}</dt><dd>{o.deliveryMode === 'PICKUP' ? t('coffret.pickup', 'Pickup') : t('coffret.delivery', 'Delivery')}</dd></div>
                    {o.wantedDate && <div><dt>{t('packOrders.day', 'Day wanted')}</dt><dd>{fmtDate(o.wantedDate)}</dd></div>}
                    {o.address && <div className="po-wide"><dt>{t('packOrders.address', 'Address')}</dt><dd>{o.address}</dd></div>}
                    {o.note && <div className="po-wide"><dt>{t('packOrders.note', 'Customer note')}</dt><dd>{o.note}</dd></div>}
                  </dl>
                </div>

                <label className="po-admin-note">
                  <span>{t('packOrders.adminNote', 'Private note (only admins see it)')}</span>
                  <textarea rows={2} maxLength={600}
                    value={notes[o.id] ?? o.adminNote ?? ''}
                    onChange={(e) => setNotes((n) => ({ ...n, [o.id]: e.target.value }))}
                    onBlur={(e) => { if ((o.adminNote ?? '') !== e.target.value) patch(o, { adminNote: e.target.value }); }} />
                </label>
              </article>
            ))}
          </div>
        )}
      </div>
    </LuxuryDashboardLayout>
  );
};

export default AdminPackOrders;
