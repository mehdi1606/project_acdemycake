/**
 * Admin: publish an Academy update. It appears pinned at the top of the community for
 * everyone and, if ticked, is sent as a notification to every phone/computer that turned
 * notifications on (each device in its own language when an Arabic version is written).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import LuxuryDashboardLayout from '../../../components/LuxuryDashboardLayout';
import PushOptIn from '../../../components/PushOptIn';
import { extractApiError } from '../../../services/api/error.utils';
import pushService, { AdminUpdates as Data } from '../../../services/api/push.service';

const box: React.CSSProperties = { padding: '12px 14px', borderRadius: 12, background: 'rgba(101,28,50,0.04)', border: '1px solid rgba(101,28,50,0.08)' };
const input: React.CSSProperties = { width: '100%', padding: '10px 14px', borderRadius: 10, border: '1.5px solid rgba(101,28,50,0.15)', fontSize: 14 };
const label: React.CSSProperties = { display: 'block', fontWeight: 700, fontSize: 13, margin: '12px 0 6px' };

const AdminUpdates: React.FC = () => {
  const { t } = useTranslation();
  const [data, setData] = useState<Data | null>(null);
  const [f, setF] = useState({ title: '', body: '', titleAr: '', bodyAr: '', linkUrl: '', sendNotification: true });
  const [busy, setBusy] = useState<'' | 'publish' | 'test' | string>('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(() => {
    pushService.admin.list().then(setData).catch((e) => setMsg({ ok: false, text: extractApiError(e) }));
  }, []);
  useEffect(() => { load(); }, [load]);

  const publish = async () => {
    if (f.sendNotification && !window.confirm(t('adminUpdates.confirm', { count: data?.devices ?? 0, defaultValue: 'Publish this update and send it to {{count}} device(s) now?' }))) return;
    setBusy('publish'); setMsg(null);
    try {
      await pushService.admin.publish(f);
      setF({ title: '', body: '', titleAr: '', bodyAr: '', linkUrl: '', sendNotification: true });
      setMsg({ ok: true, text: f.sendNotification ? t('adminUpdates.publishedSent', 'Published. Notifications are being sent now.') : t('adminUpdates.published', 'Published in the community.') });
      load();
      window.setTimeout(load, 6000);
    } catch (e) {
      setMsg({ ok: false, text: extractApiError(e) });
    } finally { setBusy(''); }
  };

  const test = async () => {
    setBusy('test'); setMsg(null);
    try {
      const r = await pushService.admin.test();
      setMsg(r.sent > 0
        ? { ok: true, text: t('adminUpdates.testOk', { count: r.sent, defaultValue: 'Sample sent to {{count}} of your devices.' }) }
        : { ok: false, text: t('adminUpdates.testNone', 'None of your devices has notifications on. Turn them on above, then try again.') });
    } catch (e) {
      setMsg({ ok: false, text: extractApiError(e) });
    } finally { setBusy(''); }
  };

  const remove = async (id: string) => {
    if (!window.confirm(t('adminUpdates.deleteConfirm', 'Remove this update from the community? Notifications already sent stay on phones.'))) return;
    setBusy(id);
    try { await pushService.admin.remove(id); load(); } catch (e) { setMsg({ ok: false, text: extractApiError(e) }); } finally { setBusy(''); }
  };

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((s) => ({ ...s, [k]: k === 'sendNotification' ? (e.target as HTMLInputElement).checked : e.target.value }));

  return (
    <LuxuryDashboardLayout>
      <div className="lx-card" style={{ maxWidth: 860 }}>
        <div className="lx-card-body">
          <h1 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: '1.7rem', margin: '0 0 4px' }}>
            <i className="isax isax-notification-bing" style={{ marginInlineEnd: 8 }} />{t('adminUpdates.title', 'Updates & notifications')}
          </h1>
          <p style={{ color: 'var(--lx-text-muted)', margin: '0 0 16px' }}>
            {t('adminUpdates.sub', 'Write an update: it is pinned at the top of the community for everyone, and sent as a notification to every phone and computer that turned notifications on.')}
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 14 }}>
            <div style={box}><div style={{ fontSize: 12, color: 'var(--lx-text-muted)' }}>{t('adminUpdates.devices', 'Devices with notifications on')}</div><div style={{ fontWeight: 700, fontSize: 20 }}>{data ? data.devices : '—'}</div></div>
            <div style={box}><div style={{ fontSize: 12, color: 'var(--lx-text-muted)' }}>{t('adminUpdates.members', 'Members among them')}</div><div style={{ fontWeight: 700, fontSize: 20 }}>{data ? data.members : '—'}</div></div>
          </div>

          <div style={{ ...box, marginBottom: 8 }}>
            <PushOptIn variant="inline" />
            <button type="button" className="lx-btn lx-btn-outline" style={{ marginTop: 10 }} onClick={test} disabled={!!busy}>
              {busy === 'test' ? t('common.loading', 'Loading…') : t('adminUpdates.test', 'Send a sample to my devices')}
            </button>
          </div>

          {msg && <p role="status" style={{ padding: '10px 14px', borderRadius: 10, background: msg.ok ? 'rgba(26,127,75,0.08)' : '#fdecee', color: msg.ok ? '#1A7F4B' : '#8a1528' }}>{msg.text}</p>}

          <h2 style={{ fontSize: '1.15rem', margin: '20px 0 0' }}>{t('adminUpdates.new', 'New update')}</h2>
          <label style={label}>{t('adminUpdates.fTitle', 'Title (English)')}</label>
          <input style={input} maxLength={160} value={f.title} onChange={set('title')} placeholder={t('adminUpdates.fTitlePh', 'New course: Wedding cake essentials')} />
          <label style={label}>{t('adminUpdates.fBody', 'Text (English)')}</label>
          <textarea style={{ ...input, minHeight: 110 }} maxLength={4000} value={f.body} onChange={set('body')} />
          <label style={label}>{t('adminUpdates.fTitleAr', 'Title (Arabic, optional)')}</label>
          <input style={input} dir="rtl" maxLength={160} value={f.titleAr} onChange={set('titleAr')} />
          <label style={label}>{t('adminUpdates.fBodyAr', 'Text (Arabic, optional)')}</label>
          <textarea style={{ ...input, minHeight: 110 }} dir="rtl" maxLength={4000} value={f.bodyAr} onChange={set('bodyAr')} />
          <p style={{ fontSize: 12.5, color: 'var(--lx-text-muted)', margin: '4px 0 0' }}>{t('adminUpdates.arHelp', 'Members who use the site in Arabic get the Arabic version; if it is empty, they get the English one.')}</p>
          <label style={label}>{t('adminUpdates.fLink', 'Link (optional)')}</label>
          <input style={input} value={f.linkUrl} onChange={set('linkUrl')} placeholder="/course/course-details/… or https://…" />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '14px 0', fontSize: 14 }}>
            <input type="checkbox" checked={f.sendNotification} onChange={set('sendNotification')} />
            {t('adminUpdates.fNotify', 'Also send it as a notification')}
          </label>
          <button type="button" className="lx-btn lx-btn-primary" disabled={!f.title.trim() || !f.body.trim() || !!busy} onClick={publish}>
            {busy === 'publish' ? t('common.loading', 'Loading…') : t('adminUpdates.publish', 'Publish')}
          </button>

          <h2 style={{ fontSize: '1.15rem', margin: '28px 0 10px' }}>{t('adminUpdates.past', 'Published updates')}</h2>
          {data && data.updates.length === 0 && <p style={{ color: 'var(--lx-text-muted)' }}>{t('adminUpdates.none', 'Nothing published yet. The site patch notes are already shown in the community.')}</p>}
          <div style={{ display: 'grid', gap: 10 }}>
            {data?.updates.map((u) => (
              <div key={u.id} style={{ ...box, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700 }} dir="auto">{u.title}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--lx-text-muted)' }}>
                    {new Date(u.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} · {t('adminUpdates.sentCount', { sent: u.pushSent ?? 0, failed: u.pushFailed ?? 0, defaultValue: '{{sent}} delivered, {{failed}} failed' })}
                  </div>
                  <div style={{ fontSize: 13.5, marginTop: 4, whiteSpace: 'pre-line' }} dir="auto">{u.body}</div>
                </div>
                <button type="button" className="lx-btn lx-btn-outline" disabled={!!busy} onClick={() => remove(u.id)}>{t('common.delete', 'Delete')}</button>
              </div>
            ))}
          </div>
          <p style={{ marginTop: 16, fontSize: 13 }}><Link to="/blog/blog-grid">{t('adminUpdates.seeCommunity', 'See it in the community')}</Link></p>
        </div>
      </div>
    </LuxuryDashboardLayout>
  );
};

export default AdminUpdates;
