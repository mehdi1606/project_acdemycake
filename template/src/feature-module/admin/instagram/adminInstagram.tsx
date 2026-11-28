/**
 * Admin: connect Chef Sara's Instagram to the community (posts + live stories).
 * The token is sent once to the server, checked with Instagram and never shown again.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../../components/LuxuryDashboardLayout';
import { extractApiError } from '../../../services/api/error.utils';
import instagramService, { InstagramStatus } from '../../../services/api/instagram.service';

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');

const AdminInstagram: React.FC = () => {
  const { t } = useTranslation();
  const [st, setSt] = useState<InstagramStatus | null>(null);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState<'' | 'connect' | 'sync' | 'off'>('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(() => {
    instagramService.status().then(setSt).catch((e) => setMsg({ ok: false, text: extractApiError(e) }));
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (kind: 'connect' | 'sync' | 'off') => {
    setBusy(kind); setMsg(null);
    try {
      const r = kind === 'connect' ? await instagramService.connect(token)
        : kind === 'sync' ? await instagramService.sync()
        : await instagramService.disconnect();
      setSt(r);
      if (kind === 'connect') setToken('');
      setMsg({ ok: true, text: kind === 'connect' ? t('adminInstagram.connected', 'Instagram connected. Posts and stories are being copied.') : kind === 'sync' ? t('adminInstagram.synced', 'Instagram checked just now.') : t('adminInstagram.disconnected', 'Instagram disconnected.') });
    } catch (e) {
      setMsg({ ok: false, text: extractApiError(e) });
    } finally {
      setBusy('');
    }
  };

  return (
    <LuxuryDashboardLayout>
      <div className="lx-card" style={{ maxWidth: 820 }}>
        <div className="lx-card-body">
          <h1 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: '1.7rem', margin: '0 0 4px' }}>
            <i className="fa-brands fa-instagram" style={{ marginInlineEnd: 8 }} />{t('adminInstagram.title', 'Instagram in the community')}
          </h1>
          <p style={{ color: 'var(--lx-text-muted)', margin: '0 0 18px' }}>
            {t('adminInstagram.sub', "Chef Sara's new Instagram posts appear in the community feed, and her live stories as circles at the top. The site checks Instagram every 15 minutes.")}
          </p>

          {st && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 18 }}>
              {[
                [t('adminInstagram.status', 'Status'), st.connected ? `${t('adminInstagram.on', 'Connected')}${st.username ? ` · @${st.username}` : ''}` : t('adminInstagram.off', 'Not connected')],
                [t('adminInstagram.lastSync', 'Last check'), fmt(st.lastSyncAt)],
                [t('adminInstagram.posts', 'Posts copied'), String(st.posts)],
                [t('adminInstagram.stories', 'Live stories'), st.storiesAvailable === false ? t('adminInstagram.storiesNo', 'Not available') : String(st.liveStories)],
                [t('adminInstagram.tokenUntil', 'Key valid until'), fmt(st.tokenExpiresAt)],
              ].map(([k, v]) => (
                <div key={k} style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(101,28,50,0.04)', border: '1px solid rgba(101,28,50,0.08)' }}>
                  <div style={{ fontSize: 12, color: 'var(--lx-text-muted)' }}>{k}</div>
                  <div style={{ fontWeight: 700, fontSize: 14.5 }}>{v}</div>
                </div>
              ))}
            </div>
          )}
          {st?.lastError && <p style={{ color: '#A6192E', fontSize: 13 }}>{t('adminInstagram.lastError', 'Last problem:')} {st.lastError}</p>}
          {st?.storiesAvailable === false && st.connected && (
            <p style={{ color: '#7a5a66', fontSize: 13 }}>
              {t('adminInstagram.storiesHelp', 'Instagram did not allow reading stories with this key. Posts still work. Stories need the Instagram account to be a Business or Creator account linked to the app with the instagram_business_basic permission.')}
            </p>
          )}
          {msg && <p role="status" style={{ padding: '10px 14px', borderRadius: 10, background: msg.ok ? 'rgba(26,127,75,0.08)' : '#fdecee', color: msg.ok ? '#1A7F4B' : '#8a1528' }}>{msg.text}</p>}

          <label style={{ display: 'block', fontWeight: 700, fontSize: 13, margin: '6px 0' }}>{t('adminInstagram.tokenLabel', 'Instagram access token')}</label>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input
              type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)}
              placeholder={st?.connected ? t('adminInstagram.tokenReplace', 'Paste a new token to replace the current one') : t('adminInstagram.tokenPh', 'Paste the token from Meta')}
              style={{ flex: '1 1 320px', padding: '10px 14px', borderRadius: 10, border: '1.5px solid rgba(101,28,50,0.15)' }}
            />
            <button type="button" className="lx-btn lx-btn-primary" disabled={!token.trim() || !!busy} onClick={() => run('connect')}>
              {busy === 'connect' ? t('common.loading', 'Loading…') : t('adminInstagram.connect', 'Connect')}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
            <button type="button" className="lx-btn lx-btn-outline" disabled={!st?.connected || !!busy} onClick={() => run('sync')}>
              {busy === 'sync' ? t('common.loading', 'Loading…') : t('adminInstagram.syncNow', 'Check Instagram now')}
            </button>
            <button type="button" className="lx-btn lx-btn-outline" disabled={!st?.connected || !!busy} onClick={() => run('off')}>
              {t('adminInstagram.disconnect', 'Disconnect')}
            </button>
          </div>

          <details style={{ marginTop: 22 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{t('adminInstagram.howTitle', 'How to get the token (one time, about 10 minutes)')}</summary>
            <ol style={{ marginTop: 10, lineHeight: 1.8, fontSize: 14 }}>
              <li>{t('adminInstagram.how1', 'Go to developers.facebook.com, log in, and click My Apps → Create App. Choose "Other", then type "Business". Name it SARALOWE Academy.')}</li>
              <li>{t('adminInstagram.how2', 'In the app, add the product "Instagram" and open "API setup with Instagram login".')}</li>
              <li>{t('adminInstagram.how3', "Under \"Generate access tokens\", click Add account and log in with Chef Sara's Instagram account, then click Generate token.")}</li>
              <li>{t('adminInstagram.how4', 'Copy the token and paste it above, then click Connect. The site keeps it fresh by itself afterwards.')}</li>
            </ol>
          </details>
        </div>
      </div>
    </LuxuryDashboardLayout>
  );
};

export default AdminInstagram;
