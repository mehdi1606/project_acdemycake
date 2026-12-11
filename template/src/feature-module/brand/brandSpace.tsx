/**
 * Brand space (/brand/space): a boutique brand's orders (cash on delivery), reservations and products,
 * plus "add an order" for orders taken by phone or in person.
 * A brand login sees its own brand; the admin picks any brand at the top.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../components/LuxuryDashboardLayout';
import LxEmptyState from '../../components/LxEmptyState';
import { useAppSelector } from '../../core/redux/hooks';
import { extractApiError } from '../../services/api/error.utils';
import boutiqueService, {
  BrandOverview, MAX_PRODUCT_IMAGES, OrderStatus, ProductForm, SaleMode, ShopBrand, ShopOrder, ShopProduct,
} from '../../services/api/boutique.service';
import { prepareShopImage, ShopImagePrepareError } from '../../components/boutique/shopImage';
import { all_routes } from '../router/all_routes';
import '../admin/challenge/adminChallenge.css';
import './brandSpace.css';

type Tab = 'COD' | 'RESERVATION' | 'PRODUCTS' | 'NEW_ORDER';

const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');
const money = (n: number) => `${Number(n).toLocaleString('fr-MA', { maximumFractionDigits: 2 })} DH`;
const waLink = (phone: string) => {
  let d = phone.replace(/[^0-9]/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = `212${d.slice(1)}`;
  return `https://wa.me/${d}`;
};

/** Error key from the picture preparation → message. */
const useImageError = () => {
  const { t } = useTranslation();
  return (e: unknown) => {
    if (e instanceof ShopImagePrepareError) {
      return e.key === 'notImage' ? t('brandSpace.imgNotImage', 'This file is not a picture.')
        : e.key === 'tooLarge' ? t('brandSpace.imgTooLarge', 'This picture could not be reduced to 1 MB.')
        : t('brandSpace.imgUnreadable', 'This picture could not be read.');
    }
    return extractApiError(e);
  };
};

// ── one order ──────────────────────────────────────────────────────────────
const OrderRow: React.FC<{ o: ShopOrder; busy: boolean; onStatus: (o: ShopOrder, s: OrderStatus) => void }> = ({ o, busy, onStatus }) => {
  const { t } = useTranslation();
  const resv = o.mode === 'RESERVATION';
  const label: Record<OrderStatus, string> = {
    NEW: resv ? t('brandSpace.stNewResv', 'To accept') : t('brandSpace.stNew', 'New'),
    CONFIRMED: resv ? t('brandSpace.stAccepted', 'Accepted') : t('brandSpace.stConfirmed', 'Confirmed'),
    REFUSED: t('brandSpace.stRefused', 'Refused'),
    DELIVERED: t('brandSpace.stDelivered', 'Delivered'),
    CANCELLED: t('brandSpace.stCancelled', 'Cancelled'),
  };
  const pill = { NEW: 'cha-pill--pending', CONFIRMED: 'cha-pill--approved', DELIVERED: 'cha-pill--none', REFUSED: 'cha-pill--rejected', CANCELLED: 'cha-pill--rejected' }[o.status];
  return (
    <article className={`cha-row bs-order${o.status === 'NEW' ? ' is-new' : ''}`}>
      <div>
        <div className="cha-row__top">
          <h3>{o.customerName}</h3>
          <span className={`cha-pill ${pill}`}>{label[o.status]}</span>
          {o.source === 'MANUAL' && <span className="cha-flag">{t('brandSpace.manual', 'Added by hand')}</span>}
          {o.member && <span className="cha-flag">{t('brandSpace.member', 'Member')}</span>}
        </div>
        <p className="cha-row__who">{o.ref} · {fmtDate(o.createdAt)}</p>
        {o.items && o.items.length > 0 ? (
          <div className="cha-row__desc bs-lines">
            {o.items.map((l, i) => (
              <p key={i}>
                <b>{l.name}</b>{l.reference ? ` (${l.reference})` : ''} × {l.quantity}
                {' · '}{money(l.total)}
              </p>
            ))}
            <p>{t('brandSpace.orderTotal', 'Total')}: <b>{money(o.total)}</b></p>
          </div>
        ) : (
          <p className="cha-row__desc">
            <b>{o.productName}</b>{o.productReference ? ` (${o.productReference})` : ''} × {o.quantity}
            {' · '}<b>{money(o.total)}</b>
          </p>
        )}
        <div className="bs-contact">
          <a href={`tel:${o.customerPhone}`} className="bs-contact__phone" dir="ltr"><i className="isax isax-call" /> {o.customerPhone}</a>
          <a href={waLink(o.customerPhone)} target="_blank" rel="noopener noreferrer" className="bs-contact__wa"><i className="fa-brands fa-whatsapp" /> WhatsApp</a>
          <span><i className="isax isax-location" /> {o.customerCity} — {o.customerAddress}</span>
        </div>
        {o.note && <p className="cha-row__note">{o.note}</p>}
      </div>
      <div className="cha-row__actions bs-order__actions">
        {o.status === 'NEW' && (
          <>
            <button type="button" className="cha-btn cha-btn--ok" disabled={busy} onClick={() => onStatus(o, 'CONFIRMED')}>
              {resv ? t('brandSpace.accept', 'Accept') : t('brandSpace.confirm', 'Confirm')}
            </button>
            {resv
              ? <button type="button" className="cha-btn cha-btn--warn" disabled={busy} onClick={() => onStatus(o, 'REFUSED')}>{t('brandSpace.refuse', 'Refuse')}</button>
              : <button type="button" className="cha-btn cha-btn--warn" disabled={busy} onClick={() => onStatus(o, 'CANCELLED')}>{t('brandSpace.cancel', 'Cancel')}</button>}
          </>
        )}
        {o.status === 'CONFIRMED' && (
          <>
            <button type="button" className="cha-btn cha-btn--ok" disabled={busy} onClick={() => onStatus(o, 'DELIVERED')}>{t('brandSpace.delivered', 'Mark delivered')}</button>
            <button type="button" className="cha-btn cha-btn--warn" disabled={busy} onClick={() => onStatus(o, 'CANCELLED')}>{t('brandSpace.cancel', 'Cancel')}</button>
          </>
        )}
        {(o.status === 'DELIVERED' || o.status === 'CANCELLED' || o.status === 'REFUSED') && (
          <button type="button" className="cha-btn cha-btn--line" disabled={busy} onClick={() => onStatus(o, 'CONFIRMED')}>{t('brandSpace.reopen', 'Reopen')}</button>
        )}
      </div>
    </article>
  );
};

// ── product editor ─────────────────────────────────────────────────────────
const emptyProduct: ProductForm = { name: '', reference: '', description: '', price: 0, mode: 'COD', images: [], active: true, options: [] };

const ProductEditor: React.FC<{ initial?: ShopProduct | null; brandId?: string; onClose: () => void; onSaved: () => void }> = ({ initial, brandId, onClose, onSaved }) => {
  const { t } = useTranslation();
  const imgError = useImageError();
  const [f, setF] = useState<ProductForm>(initial ? {
    name: initial.name, reference: initial.reference || '', description: initial.description, price: Number(initial.price),
    mode: initial.mode, images: initial.images, active: initial.active, options: initial.options || [],
  } : emptyProduct);
  const [priceText, setPriceText] = useState(initial ? String(initial.price) : '');
  // Options are edited as text so a half-typed price ("12,") stays as typed.
  const [opts, setOpts] = useState<{ label: string; price: string }[]>(
    (initial?.options || []).map((o) => ({ label: o.label, price: String(o.price) })));
  const hasOptions = opts.length > 0;
  const setOpt = (i: number, k: 'label' | 'price', v: string) => setOpts((cur) => cur.map((o, j) => (j === i ? { ...o, [k]: v } : o)));
  const [uploading, setUploading] = useState(0);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const addFiles = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setErr('');
    const room = MAX_PRODUCT_IMAGES - f.images.length;
    const files = Array.from(list).slice(0, room);
    if (list.length > room) setErr(t('brandSpace.maxPictures', 'Five pictures at most.'));
    setUploading((n) => n + files.length);
    for (const file of files) {
      try {
        const ready = await prepareShopImage(file);
        const url = await boutiqueService.uploadImage(ready, brandId);
        setF((cur) => (cur.images.length < MAX_PRODUCT_IMAGES ? { ...cur, images: [...cur.images, url] } : cur));
      } catch (e) {
        setErr(imgError(e));
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (input.current) input.current.value = '';
  };

  const move = (i: number) => setF((cur) => {
    const images = [...cur.images];
    const [img] = images.splice(i, 1);
    images.unshift(img);
    return { ...cur, images };
  });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const options = opts.map((o) => ({ label: o.label.trim(), price: Number(o.price.replace(',', '.')) }));
    if (options.length === 1) { setErr(t('brandSpace.errOptionsTwo', 'Add at least two options, or none.')); return; }
    if (options.some((o) => !o.label || !Number.isFinite(o.price) || o.price < 0)) { setErr(t('brandSpace.errOptions', 'Each option needs a name and a price.')); return; }
    const price = hasOptions ? Math.min(...options.map((o) => o.price)) : Number(priceText.replace(',', '.'));
    if (!Number.isFinite(price) || price < 0) { setErr(t('brandSpace.errPrice', 'Check the price.')); return; }
    if (f.images.length === 0) { setErr(t('brandSpace.errPictures', 'Add at least one picture.')); return; }
    setSaving(true);
    try {
      await boutiqueService.saveProduct({ ...f, price, options }, initial?.id, brandId);
      onSaved();
    } catch (ex) {
      setErr(extractApiError(ex));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="cha-drawer" role="dialog" aria-modal="true" onClick={onClose}>
      <form className="cha-drawer__box bs-editor" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <div className="cha-drawer__head">
          <h2>{initial ? t('brandSpace.editProduct', 'Edit the product') : t('brandSpace.newProduct', 'New product')}</h2>
          <button type="button" onClick={onClose} aria-label={t('common.close', 'Close')}><i className="isax isax-close-circle" /></button>
        </div>

        <div className="bs-grid">
          <label className="bs-field bs-field--wide"><span>{t('brandSpace.fName', 'Product name')} *</span>
            <input className="bs-input" required minLength={2} maxLength={160} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="bs-field"><span>{t('brandSpace.fReference', 'Reference (optional)')}</span>
            <input className="bs-input" maxLength={80} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></label>
          {hasOptions ? (
            <div className="bs-field"><span>{t('brandSpace.fPrice', 'Price (DH)')}</span>
              <p className="bs-options__note">{t('brandSpace.priceFromOptions', 'Set by the options below.')}</p></div>
          ) : (
            <label className="bs-field"><span>{t('brandSpace.fPrice', 'Price (DH)')} *</span>
              <input className="bs-input" required inputMode="decimal" value={priceText} onChange={(e) => setPriceText(e.target.value)} dir="ltr" /></label>
          )}
          <label className="bs-field bs-field--wide"><span>{t('brandSpace.fDescription', 'Description')} *</span>
            <textarea className="bs-input" required minLength={5} maxLength={4000} rows={5} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        </div>

        <div className="bs-options">
          <p className="bs-pictures__title">
            {t('brandSpace.fOptions', 'Options (optional)')}
            <small>{t('brandSpace.optionsHelp', 'Sizes or types the customer chooses from, each with its own price. For example 0.3 mm and 0.6 mm.')}</small>
          </p>
          {opts.map((o, i) => (
            <div key={i} className="bs-options__row">
              <input className="bs-input" maxLength={40} placeholder={t('brandSpace.optionName', 'Option name')} value={o.label}
                     onChange={(e) => setOpt(i, 'label', e.target.value)} aria-label={t('brandSpace.optionName', 'Option name')} />
              <input className="bs-input" inputMode="decimal" placeholder={t('brandSpace.optionPrice', 'Price (DH)')} value={o.price} dir="ltr"
                     onChange={(e) => setOpt(i, 'price', e.target.value)} aria-label={t('brandSpace.optionPrice', 'Price (DH)')} />
              <button type="button" className="bs-options__del" aria-label={t('brandSpace.removeOption', 'Remove the option')}
                      onClick={() => setOpts((cur) => cur.filter((_, j) => j !== i))}><i className="isax isax-trash" /></button>
            </div>
          ))}
          {opts.length < 10 && (
            <button type="button" className="cha-btn cha-btn--line bs-options__add"
                    onClick={() => setOpts((cur) => (cur.length === 0 ? [{ label: '', price: priceText }, { label: '', price: '' }] : [...cur, { label: '', price: '' }]))}>
              <i className="isax isax-add" /> {t('brandSpace.addOption', 'Add an option')}
            </button>
          )}
        </div>

        <fieldset className="bs-modes">
          <legend>{t('brandSpace.fMode', 'How is it sold?')} *</legend>
          {(['COD', 'RESERVATION'] as SaleMode[]).map((m) => (
            <label key={m} className={`bs-mode${f.mode === m ? ' is-on' : ''}`}>
              <input type="radio" name="mode" checked={f.mode === m} onChange={() => setF({ ...f, mode: m })} />
              <b>{m === 'COD' ? t('brandSpace.modeCod', 'Cash on delivery') : t('brandSpace.modeResv', 'Reservation')}</b>
              <small>{m === 'COD'
                ? t('brandSpace.modeCodHelp', 'The customer orders, you call to confirm and deliver within 1 to 5 working days.')
                : t('brandSpace.modeResvHelp', 'The customer reserves, you accept or refuse, then deliver within 1 to 5 working days.')}</small>
            </label>
          ))}
        </fieldset>

        <div className="bs-pictures">
          <p className="bs-pictures__title">
            {t('brandSpace.fPictures', 'Pictures')} * <small>{t('brandSpace.picturesHelp', '1 to 5 pictures. They are reduced to 1 MB automatically. The first one is the cover.')}</small>
          </p>
          <div className="bs-pictures__grid">
            {f.images.map((src, i) => (
              <div key={src} className={`bs-pic${i === 0 ? ' is-cover' : ''}`}>
                <img src={src} alt="" />
                {i === 0 ? <span className="bs-pic__tag">{t('brandSpace.cover', 'Cover')}</span> : (
                  <button type="button" className="bs-pic__cover" onClick={() => move(i)}>{t('brandSpace.makeCover', 'Make cover')}</button>
                )}
                <button type="button" className="bs-pic__del" aria-label={t('brandSpace.removePicture', 'Remove the picture')}
                        onClick={() => setF({ ...f, images: f.images.filter((x) => x !== src) })}><i className="isax isax-trash" /></button>
              </div>
            ))}
            {Array.from({ length: uploading }).map((_, i) => <div key={`u${i}`} className="bs-pic bs-pic--loading" />)}
            {f.images.length + uploading < MAX_PRODUCT_IMAGES && (
              <button type="button" className="bs-pic bs-pic--add" onClick={() => input.current?.click()}>
                <i className="isax isax-gallery-add" /> <span>{t('brandSpace.addPictures', 'Add pictures')}</span>
              </button>
            )}
          </div>
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => addFiles(e.target.files)} />
        </div>

        <label className="bs-check">
          <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
          {t('brandSpace.fActive', 'Visible in the boutique')}
        </label>

        {err && <p className="cha__err" role="alert">{err}</p>}
        <div className="cha-row__actions">
          <button type="submit" className="cha-btn cha-btn--ok" disabled={saving || uploading > 0}>
            {saving ? t('brandSpace.saving', 'Saving…') : t('brandSpace.save', 'Save the product')}
          </button>
          <button type="button" className="cha-btn cha-btn--line" onClick={onClose}>{t('common.cancel', 'Cancel')}</button>
        </div>
      </form>
    </div>
  );
};

// ── order taken by phone ───────────────────────────────────────────────────
const NewOrder: React.FC<{ products: ShopProduct[]; brandId?: string; onDone: (o: ShopOrder) => void }> = ({ products, brandId, onDone }) => {
  const { t } = useTranslation();
  const [productId, setProductId] = useState('');
  const [other, setOther] = useState({ name: '', price: '' });
  const [mode, setMode] = useState<SaleMode>('COD');
  const [qty, setQty] = useState(1);
  const [c, setC] = useState({ name: '', phone: '', city: '', address: '', note: '' });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const chosen = products.find((p) => p.id === productId);
  const [option, setOption] = useState('');

  useEffect(() => { if (chosen) setMode(chosen.mode); setOption(chosen?.options?.[0]?.label || ''); }, [chosen]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setSaving(true);
    try {
      const o = await boutiqueService.addOrder({
        productId: productId || undefined,
        productName: productId ? undefined : other.name,
        unitPrice: productId ? undefined : Number(other.price.replace(',', '.')),
        quantity: qty, mode, ...c,
        option: productId && option ? option : undefined,
      }, brandId);
      setC({ name: '', phone: '', city: '', address: '', note: '' });
      setQty(1);
      onDone(o);
    } catch (ex) {
      setErr(extractApiError(ex));
    } finally {
      setSaving(false);
    }
  };

  const set = (k: keyof typeof c) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setC({ ...c, [k]: e.target.value });

  return (
    <form className="cmp bs-new" onSubmit={submit}>
      <div className="cmp__head">
        <h2>{t('brandSpace.newOrderTitle', 'Add an order')}</h2>
        <p>{t('brandSpace.newOrderHelp', 'For an order taken by phone, Instagram or in person. It is saved as confirmed.')}</p>
      </div>
      <div className="bs-grid">
        <label className="bs-field bs-field--wide"><span>{t('brandSpace.fProduct', 'Product')}</span>
          <select className="bs-input" value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">{t('brandSpace.otherProduct', 'Another product (type it below)')}</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name} — {money(p.price)}</option>)}
          </select></label>
        {chosen?.options && chosen.options.length > 0 && (
          <label className="bs-field bs-field--wide"><span>{t('brandSpace.fOption', 'Option')}</span>
            <select className="bs-input" value={option} onChange={(e) => setOption(e.target.value)}>
              {chosen.options.map((o) => <option key={o.label} value={o.label}>{o.label} — {money(o.price)}</option>)}
            </select></label>
        )}
        {!productId && (
          <>
            <label className="bs-field"><span>{t('brandSpace.fName', 'Product name')} *</span>
              <input className="bs-input" required minLength={2} maxLength={160} value={other.name} onChange={(e) => setOther({ ...other, name: e.target.value })} /></label>
            <label className="bs-field"><span>{t('brandSpace.fPrice', 'Price (DH)')} *</span>
              <input className="bs-input" required inputMode="decimal" value={other.price} onChange={(e) => setOther({ ...other, price: e.target.value })} dir="ltr" /></label>
          </>
        )}
        <label className="bs-field"><span>{t('brandSpace.fQuantity', 'Quantity')}</span>
          <input className="bs-input" type="number" min={1} max={99} value={qty} onChange={(e) => setQty(Math.max(1, Math.min(99, Number(e.target.value) || 1)))} /></label>
        <label className="bs-field"><span>{t('brandSpace.fModeShort', 'Type')}</span>
          <select className="bs-input" value={mode} onChange={(e) => setMode(e.target.value as SaleMode)}>
            <option value="COD">{t('brandSpace.modeCod', 'Cash on delivery')}</option>
            <option value="RESERVATION">{t('brandSpace.modeResv', 'Reservation')}</option>
          </select></label>
        <label className="bs-field"><span>{t('boutique.fName', 'Full name')} *</span>
          <input className="bs-input" required minLength={2} maxLength={120} value={c.name} onChange={set('name')} /></label>
        <label className="bs-field"><span>{t('boutique.fPhone', 'Phone')} *</span>
          <input className="bs-input" required type="tel" maxLength={20} value={c.phone} onChange={set('phone')} dir="ltr" /></label>
        <label className="bs-field"><span>{t('boutique.fCity', 'City')} *</span>
          <input className="bs-input" required minLength={2} maxLength={80} value={c.city} onChange={set('city')} /></label>
        <label className="bs-field"><span>{t('boutique.fAddress', 'Delivery address')} *</span>
          <input className="bs-input" required minLength={5} maxLength={400} value={c.address} onChange={set('address')} /></label>
        <label className="bs-field bs-field--wide"><span>{t('brandSpace.fNote', 'Note')}</span>
          <textarea className="bs-input" rows={2} maxLength={600} value={c.note} onChange={set('note')} /></label>
      </div>
      {err && <p className="cha__err" role="alert">{err}</p>}
      <div className="cha-row__actions">
        <button type="submit" className="cha-btn cha-btn--ok" disabled={saving}>{saving ? t('brandSpace.saving', 'Saving…') : t('brandSpace.addOrder', 'Add the order')}</button>
      </div>
    </form>
  );
};

// ── page ───────────────────────────────────────────────────────────────────
const BrandSpace: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useAppSelector((s) => s.auth);
  const isAdmin = user?.role === 'ADMIN';
  const [brands, setBrands] = useState<ShopBrand[]>([]);
  const [brandId, setBrandId] = useState<string | undefined>(() => new URLSearchParams(window.location.search).get('brand') || undefined);
  const [me, setMe] = useState<BrandOverview | null>(null);
  const [tab, setTab] = useState<Tab>('COD');
  const [status, setStatus] = useState('OPEN');
  const [search, setSearch] = useState('');
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<ShopProduct | null | 'new'>(null);

  useEffect(() => {
    if (isAdmin) boutiqueService.adminBrands().then(setBrands).catch(() => undefined);
  }, [isAdmin]);

  const loadOverview = useCallback(async () => {
    try {
      const [o, p] = await Promise.all([boutiqueService.me(brandId), boutiqueService.myProducts(brandId)]);
      setMe(o);
      setProducts(p);
      if (isAdmin && !brandId) setBrandId(o.id);
    } catch (e) {
      setErr(extractApiError(e));
    }
  }, [brandId, isAdmin]);

  const loadOrders = useCallback(async () => {
    if (tab !== 'COD' && tab !== 'RESERVATION') return;
    setLoading(true);
    try {
      const r = await boutiqueService.orders({ mode: tab, status, search }, brandId);
      setOrders(r.content || []);
    } catch (e) {
      setErr(extractApiError(e));
    } finally {
      setLoading(false);
    }
  }, [tab, status, search, brandId]);

  useEffect(() => { loadOverview(); }, [loadOverview]);
  useEffect(() => {
    const h = window.setTimeout(loadOrders, search ? 300 : 0);
    return () => window.clearTimeout(h);
  }, [loadOrders, search]);

  const count = (mode: SaleMode, ...st: OrderStatus[]) => st.reduce((n, s) => n + (me?.counts?.[`${mode}_${s}`] || 0), 0);

  const onStatus = async (o: ShopOrder, s: OrderStatus) => {
    setBusy(o.id);
    setErr('');
    try {
      const updated = await boutiqueService.setStatus(o.id, s, brandId);
      setOrders((list) => list.map((x) => (x.id === o.id ? updated : x)));
      loadOverview();
    } catch (e) {
      setErr(extractApiError(e));
    } finally {
      setBusy(null);
    }
  };

  const removeProduct = async (p: ShopProduct) => {
    if (!window.confirm(t('brandSpace.confirmDelete', 'Delete "{{name}}"? Its past orders are kept.', { name: p.name }))) return;
    try {
      await boutiqueService.deleteProduct(p.id, brandId);
      setMsg(t('brandSpace.deleted', 'Product deleted.'));
      loadOverview();
    } catch (e) {
      setErr(extractApiError(e));
    }
  };

  const statusFilters = useMemo(() => [
    { k: 'OPEN', l: t('brandSpace.fOpen', 'To handle') },
    { k: 'NEW', l: tab === 'RESERVATION' ? t('brandSpace.stNewResv', 'To accept') : t('brandSpace.stNew', 'New') },
    { k: 'CONFIRMED', l: tab === 'RESERVATION' ? t('brandSpace.stAccepted', 'Accepted') : t('brandSpace.stConfirmed', 'Confirmed') },
    { k: 'DELIVERED', l: t('brandSpace.stDelivered', 'Delivered') },
    { k: tab === 'RESERVATION' ? 'REFUSED' : 'CANCELLED', l: tab === 'RESERVATION' ? t('brandSpace.stRefused', 'Refused') : t('brandSpace.stCancelled', 'Cancelled') },
    { k: 'ALL', l: t('brandSpace.fAll', 'All') },
  ], [t, tab]);

  return (
    <LuxuryDashboardLayout>
      <div className="cha bs">
        <div className="cha__head">
          <div className="bs-head">
            {me && (
              <span className="bs-logo">{me.logoUrl ? <img src={me.logoUrl} alt="" /> : <b>{me.name.slice(0, 1)}</b>}</span>
            )}
            <div>
              <h1>{me?.name || t('brandSpace.title', 'My brand')}</h1>
              <p>{t('brandSpace.sub', 'Your orders, reservations and products in the SARALÖWE boutique. Payment is always cash on delivery.')}</p>
            </div>
          </div>
          <div className="bs-head__side">
            {isAdmin && brands.length > 0 && (
              <select className="bs-input bs-picker" value={brandId || ''} onChange={(e) => { setBrandId(e.target.value); setMe(null); }}
                      aria-label={t('brandSpace.pickBrand', 'Brand')}>
                {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            )}
            {me && <Link to={all_routes.boutiqueBrand.replace(':brand', me.slug)} className="cha-btn cha-btn--line" target="_blank">{t('brandSpace.seePage', 'See my page')}</Link>}
          </div>
        </div>

        {me?.onHold && (
          <p className="cha-row__note" style={{ margin: 0 }}>
            {t('brandSpace.onHold', 'The boutique is not open yet: customers see "coming soon". Add your products now; they appear as soon as the admin opens the boutique.')}
          </p>
        )}

        <div className="cha__tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'COD'} className={tab === 'COD' ? 'is-on' : ''} onClick={() => { setTab('COD'); setStatus('OPEN'); }}>
            <i className="isax isax-bag-2" /> {t('brandSpace.tabOrders', 'Orders')}<span>{count('COD', 'NEW', 'CONFIRMED')}</span>
          </button>
          <button role="tab" aria-selected={tab === 'RESERVATION'} className={tab === 'RESERVATION' ? 'is-on' : ''} onClick={() => { setTab('RESERVATION'); setStatus('OPEN'); }}>
            <i className="isax isax-calendar-tick" /> {t('brandSpace.tabReservations', 'Reservations')}<span>{count('RESERVATION', 'NEW', 'CONFIRMED')}</span>
          </button>
          <button role="tab" aria-selected={tab === 'PRODUCTS'} className={tab === 'PRODUCTS' ? 'is-on' : ''} onClick={() => setTab('PRODUCTS')}>
            <i className="isax isax-shopping-cart" /> {t('brandSpace.tabProducts', 'Products')}<span>{products.length}</span>
          </button>
          <button role="tab" aria-selected={tab === 'NEW_ORDER'} className={tab === 'NEW_ORDER' ? 'is-on' : ''} onClick={() => setTab('NEW_ORDER')}>
            <i className="isax isax-add-circle" /> {t('brandSpace.tabNewOrder', 'Add an order')}
          </button>
        </div>

        {err && <p className="cha__err" role="alert">{err}</p>}
        {msg && <p className="cha-row__note" role="status" style={{ margin: 0 }}>{msg}</p>}

        {(tab === 'COD' || tab === 'RESERVATION') && (
          <>
            <div className="bs-filters">
              <div className="bs-status">
                {statusFilters.map((s) => (
                  <button key={s.k} type="button" className={status === s.k ? 'is-on' : ''} onClick={() => setStatus(s.k)}>{s.l}</button>
                ))}
              </div>
              <input type="search" className="form-control bs-search" value={search} onChange={(e) => setSearch(e.target.value)}
                     placeholder={t('brandSpace.search', 'Name, phone, reference, city…')} />
            </div>
            {loading ? <p className="cha__empty">{t('common.loading', 'Loading…')}</p> : orders.length === 0 ? (
              <div className="lx-card">
                <LxEmptyState
                  icon={tab === 'COD' ? 'isax-bag-2' : 'isax-calendar-tick'}
                  title={tab === 'COD' ? t('brandSpace.emptyOrders', 'No orders here.') : t('brandSpace.emptyResv', 'No reservations here.')}
                  text={t('brandSpace.emptyText', 'New orders arrive here, and by email and notification.')}
                />
              </div>
            ) : (
              <div className="cha__list">
                {orders.map((o) => <OrderRow key={o.id} o={o} busy={busy === o.id} onStatus={onStatus} />)}
              </div>
            )}
          </>
        )}

        {tab === 'PRODUCTS' && (
          <>
            <div>
              <button type="button" className="cha-btn cha-btn--ok" onClick={() => { setMsg(''); setEditing('new'); }}>
                <i className="isax isax-add" /> {t('brandSpace.addProduct', 'Add a product')}
              </button>
            </div>
            {products.length === 0 ? (
              <div className="lx-card">
                <LxEmptyState icon="isax-shopping-cart" title={t('brandSpace.noProducts', 'No products yet.')}
                              text={t('brandSpace.noProductsText', 'Add your first product: a name, a price, a description and 1 to 5 pictures.')} />
              </div>
            ) : (
              <div className="bs-products">
                {products.map((p) => (
                  <article key={p.id} className={`bs-product${p.active ? '' : ' is-hidden'}`}>
                    <span className="bs-product__img">{p.images[0] && <img src={p.images[0]} alt="" loading="lazy" />}</span>
                    <div className="bs-product__body">
                      <h3>{p.name}</h3>
                      <p>{money(p.price)} · {p.mode === 'RESERVATION' ? t('brandSpace.modeResv', 'Reservation') : t('brandSpace.modeCod', 'Cash on delivery')}</p>
                      <p className="cha-row__meta">
                        {p.reference ? `${p.reference} · ` : ''}{t('brandSpace.pictureCount', '{{count}} pictures', { count: p.images.length })}
                        {' · '}{t('brandSpace.orderCount', '{{count}} orders', { count: p.orderCount || 0 })}
                        {!p.active && <> · <b>{t('brandSpace.hidden', 'Hidden')}</b></>}
                      </p>
                      <div className="cha-row__actions">
                        <button type="button" className="cha-btn cha-btn--line" onClick={() => { setMsg(''); setEditing(p); }}>{t('brandSpace.edit', 'Edit')}</button>
                        <button type="button" className="cha-btn cha-btn--warn" onClick={() => removeProduct(p)}>{t('brandSpace.delete', 'Delete')}</button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}

        {tab === 'NEW_ORDER' && (
          <NewOrder products={products} brandId={brandId} onDone={(o) => {
            setMsg(t('brandSpace.orderAdded', 'Order {{ref}} added.', { ref: o.ref }));
            setTab(o.mode);
            setStatus('OPEN');
            loadOverview();
          }} />
        )}

        {editing && (
          <ProductEditor initial={editing === 'new' ? null : editing} brandId={brandId}
                         onClose={() => setEditing(null)}
                         onSaved={() => { setEditing(null); setMsg(t('brandSpace.productSaved', 'Product saved.')); loadOverview(); }} />
        )}
      </div>
    </LuxuryDashboardLayout>
  );
};

export default BrandSpace;
