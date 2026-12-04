/**
 * Admin: the boutique's brands. Add a brand (name, logo, tagline, email for order alerts),
 * create its logins (their password is emailed), and open its space to see its orders.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../../components/LuxuryDashboardLayout';
import LxEmptyState from '../../../components/LxEmptyState';
import { extractApiError } from '../../../services/api/error.utils';
import boutiqueService, { PlatformStatus, ShopBrand } from '../../../services/api/boutique.service';
import { prepareShopImage, ShopImagePrepareError } from '../../../components/boutique/shopImage';
import { all_routes } from '../../router/all_routes';
import '../challenge/adminChallenge.css';
import '../../brand/brandSpace.css';

interface BrandDraft { id?: string; name: string; tagline: string; email: string; phone: string; logoUrl: string | null; active: boolean; sortOrder: number }
const emptyDraft: BrandDraft = { name: '', tagline: '', email: '', phone: '', logoUrl: null, active: true, sortOrder: 0 };

const AdminBoutique: React.FC = () => {
  const { t } = useTranslation();
  const [brands, setBrands] = useState<ShopBrand[]>([]);
  const [status, setStatus] = useState<PlatformStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [draft, setDraft] = useState<BrandDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [login, setLogin] = useState<Record<string, { fullName: string; email: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const logoInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [b, s] = await Promise.all([boutiqueService.adminBrands(), boutiqueService.status()]);
      setBrands(b);
      setStatus(s);
    } catch (e) {
      setErr(extractApiError(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const edit = (b?: ShopBrand) => {
    setErr(''); setMsg('');
    setDraft(b ? { id: b.id, name: b.name, tagline: b.tagline || '', email: b.email || '', phone: b.phone || '', logoUrl: b.logoUrl || null, active: b.active !== false, sortOrder: b.sortOrder || 0 } : { ...emptyDraft, sortOrder: brands.length });
  };

  const pickLogo = async (file?: File) => {
    if (!file || !draft) return;
    setUploading(true);
    setErr('');
    try {
      const ready = await prepareShopImage(file, { transparent: true, trim: true });
      const url = await boutiqueService.uploadImage(ready, undefined, true);
      setDraft((d) => (d ? { ...d, logoUrl: url } : d));
    } catch (e) {
      setErr(e instanceof ShopImagePrepareError ? t('brandSpace.imgUnreadable', 'This picture could not be read.') : extractApiError(e));
    } finally {
      setUploading(false);
      if (logoInput.current) logoInput.current.value = '';
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    setErr('');
    try {
      await boutiqueService.saveBrand({
        name: draft.name, tagline: draft.tagline, email: draft.email, phone: draft.phone,
        logoUrl: draft.logoUrl, active: draft.active, sortOrder: draft.sortOrder,
      }, draft.id);
      setDraft(null);
      setMsg(t('adminBoutique.saved', 'Brand saved.'));
      load();
    } catch (ex) {
      setErr(extractApiError(ex));
    } finally {
      setSaving(false);
    }
  };

  const addLogin = async (b: ShopBrand) => {
    const v = login[b.id];
    if (!v?.email || !v?.fullName) return;
    setBusy(b.id);
    setErr(''); setMsg('');
    try {
      await boutiqueService.addAccount(b.id, v);
      setLogin({ ...login, [b.id]: { fullName: '', email: '' } });
      setMsg(t('adminBoutique.loginAdded', 'Login created for {{email}}. Its password was sent by email.', { email: v.email }));
      load();
    } catch (ex) {
      setErr(extractApiError(ex));
    } finally {
      setBusy(null);
    }
  };

  const removeLogin = async (b: ShopBrand, userId: string, email: string) => {
    if (!window.confirm(t('adminBoutique.confirmRemove', 'Remove {{email}} from {{brand}}? This login will no longer open the brand space.', { email, brand: b.name }))) return;
    setBusy(b.id);
    try {
      await boutiqueService.removeAccount(b.id, userId);
      load();
    } catch (ex) {
      setErr(extractApiError(ex));
    } finally {
      setBusy(null);
    }
  };

  return (
    <LuxuryDashboardLayout>
      <div className="cha">
        <div className="cha__head">
          <div>
            <h1>{t('adminBoutique.title', 'Boutique & brands')}</h1>
            <p style={{ maxWidth: 760 }}>{t('adminBoutique.sub', 'Each brand has its own space where it adds its products and handles its orders and reservations. No online payment: customers pay cash on delivery.')}</p>
          </div>
          <div className="bs-head__side">
            <Link to={all_routes.adminPlatform} className="cha-btn cha-btn--line">
              {status?.boutiqueOnHold ? t('adminBoutique.statusHold', 'Boutique on hold') : t('adminBoutique.statusOpen', 'Boutique open')}
            </Link>
            <button type="button" className="cha-btn cha-btn--ok" onClick={() => edit()}><i className="isax isax-add" /> {t('adminBoutique.add', 'Add a brand')}</button>
          </div>
        </div>

        {err && <p className="cha__err" role="alert">{err}</p>}
        {msg && <p className="cha-row__note" role="status" style={{ margin: 0 }}>{msg}</p>}

        {loading ? <p className="cha__empty">{t('common.loading', 'Loading…')}</p> : brands.length === 0 ? (
          <div className="lx-card">
            <LxEmptyState icon="isax-shopping-cart" title={t('adminBoutique.empty', 'No brands yet.')} text={t('adminBoutique.emptyText', 'Add your first brand with its logo, then create its login.')} />
          </div>
        ) : (
          <div className="cha__list">
            {brands.map((b) => (
              <article key={b.id} className="cha-row" style={{ gridTemplateColumns: '1fr' }}>
                <div>
                  <div className="cha-row__top">
                    <span className="bs-logo" style={{ width: 48, height: 48, borderRadius: 14 }}>
                      {b.logoUrl ? <img src={b.logoUrl} alt="" /> : <b>{b.name.slice(0, 1)}</b>}
                    </span>
                    <h3>{b.name}</h3>
                    {b.active === false && <span className="cha-pill cha-pill--none">{t('adminBoutique.hidden', 'Hidden')}</span>}
                    {(b.newCount || 0) > 0 && <span className="cha-pill cha-pill--pending">{t('adminBoutique.newOrders', '{{count}} new orders', { count: b.newCount })}</span>}
                  </div>
                  {b.tagline && <p className="cha-row__desc">{b.tagline}</p>}
                  <p className="cha-row__meta">
                    {t('adminBoutique.stats', '{{products}} products · {{orders}} orders', { products: b.productCount || 0, orders: b.orderCount || 0 })}
                    {b.email ? ` · ${b.email}` : ''}{b.phone ? ` · ${b.phone}` : ''}
                  </p>

                  <div className="ab-logins">
                    <p className="ab-logins__title">{t('adminBoutique.logins', 'Logins')}</p>
                    {(b.accounts || []).length === 0 && <p className="cha-row__meta">{t('adminBoutique.noLogin', 'No login yet: create one so the brand can add its products.')}</p>}
                    {(b.accounts || []).map((a) => (
                      <div key={a.userId} className="ab-login">
                        <span><b>{a.name}</b> · {a.email}</span>
                        <button type="button" className="cha-btn cha-btn--warn" disabled={busy === b.id} onClick={() => removeLogin(b, a.userId, a.email)}>{t('adminBoutique.remove', 'Remove')}</button>
                      </div>
                    ))}
                    <form className="ab-login ab-login--new" onSubmit={(e) => { e.preventDefault(); addLogin(b); }}>
                      <input className="bs-input" required minLength={2} placeholder={t('adminBoutique.loginName', 'Full name')}
                             value={login[b.id]?.fullName || ''} onChange={(e) => setLogin({ ...login, [b.id]: { ...(login[b.id] || { email: '' }), fullName: e.target.value } })} />
                      <input className="bs-input" required type="email" placeholder={t('adminBoutique.loginEmail', 'Email')}
                             value={login[b.id]?.email || ''} onChange={(e) => setLogin({ ...login, [b.id]: { ...(login[b.id] || { fullName: '' }), email: e.target.value } })} />
                      <button type="submit" className="cha-btn cha-btn--line" disabled={busy === b.id}>{t('adminBoutique.createLogin', 'Create the login')}</button>
                    </form>
                  </div>

                  <div className="cha-row__actions">
                    <Link to={`${all_routes.brandSpace}?brand=${b.id}`} className="cha-btn cha-btn--ok">{t('adminBoutique.openSpace', 'Orders & products')}</Link>
                    <button type="button" className="cha-btn cha-btn--line" onClick={() => edit(b)}>{t('adminBoutique.edit', 'Edit the brand')}</button>
                    <Link to={all_routes.boutiqueBrand.replace(':brand', b.slug)} className="cha-btn cha-btn--line" target="_blank">{t('adminBoutique.seePage', 'See its page')}</Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {draft && (
          <div className="cha-drawer" role="dialog" aria-modal="true" onClick={() => setDraft(null)}>
            <form className="cha-drawer__box" style={{ width: 'min(620px, 100%)' }} onClick={(e) => e.stopPropagation()} onSubmit={save}>
              <div className="cha-drawer__head">
                <h2>{draft.id ? t('adminBoutique.editTitle', 'Edit the brand') : t('adminBoutique.addTitle', 'New brand')}</h2>
                <button type="button" onClick={() => setDraft(null)} aria-label={t('common.close', 'Close')}><i className="isax isax-close-circle" /></button>
              </div>
              <div className="ab-logo-pick">
                <span className="bs-logo" style={{ width: 96, height: 96, borderRadius: 24 }}>
                  {draft.logoUrl ? <img src={draft.logoUrl} alt="" /> : <i className="isax isax-gallery-add" style={{ fontSize: 28, color: '#651C32' }} />}
                </span>
                <div>
                  <button type="button" className="cha-btn cha-btn--line" disabled={uploading} onClick={() => logoInput.current?.click()}>
                    {uploading ? t('brandSpace.saving', 'Saving…') : draft.logoUrl ? t('adminBoutique.changeLogo', 'Change the logo') : t('adminBoutique.addLogo', 'Add the logo')}
                  </button>
                  <p className="cha-drawer__help">{t('adminBoutique.logoHelp', 'A square PNG with a transparent background looks best. It is reduced to 1 MB automatically.')}</p>
                </div>
                <input ref={logoInput} type="file" accept="image/*" hidden onChange={(e) => pickLogo(e.target.files?.[0])} />
              </div>
              <div className="bs-grid">
                <label className="bs-field bs-field--wide"><span>{t('adminBoutique.fName', 'Brand name')} *</span>
                  <input className="bs-input" required minLength={2} maxLength={120} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
                <label className="bs-field bs-field--wide"><span>{t('adminBoutique.fTagline', 'Short line under the name')}</span>
                  <input className="bs-input" maxLength={300} value={draft.tagline} onChange={(e) => setDraft({ ...draft, tagline: e.target.value })} /></label>
                <label className="bs-field"><span>{t('adminBoutique.fEmail', 'Email for order alerts')}</span>
                  <input className="bs-input" type="email" maxLength={255} value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} /></label>
                <label className="bs-field"><span>{t('adminBoutique.fPhone', 'Phone')}</span>
                  <input className="bs-input" maxLength={40} value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} dir="ltr" /></label>
                <label className="bs-field"><span>{t('adminBoutique.fOrder', 'Position')}</span>
                  <input className="bs-input" type="number" min={0} max={999} value={draft.sortOrder} onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) || 0 })} /></label>
              </div>
              <label className="bs-check">
                <input type="checkbox" checked={draft.active} onChange={(e) => setDraft({ ...draft, active: e.target.checked })} />
                {t('adminBoutique.fActive', 'Show this brand in the boutique')}
              </label>
              <div className="cha-row__actions">
                <button type="submit" className="cha-btn cha-btn--ok" disabled={saving || uploading}>{saving ? t('brandSpace.saving', 'Saving…') : t('adminBoutique.save', 'Save the brand')}</button>
                <button type="button" className="cha-btn cha-btn--line" onClick={() => setDraft(null)}>{t('common.cancel', 'Cancel')}</button>
              </div>
            </form>
          </div>
        )}
      </div>
    </LuxuryDashboardLayout>
  );
};

export default AdminBoutique;
