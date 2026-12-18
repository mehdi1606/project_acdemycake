/** Quotations (with customers), production planner and shopping lists. */
import React, { useContext, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Customer, Plan, PlanLine, Quote, QuoteLine, planNeeds, quoteTotals, shopping, toBase, baseUnit } from './engine/business';
import { ShoppingList, Workspace, today } from './store';
import { Empty, Fmt, NumField, QtyInput, SectionHead, Search, SelectField, Sheet, Stat, TextField, TrailerMode, match } from './kit';

type P = { ws: Workspace; fmt: Fmt; go: (tab: string) => void };

const STATUSES: NonNullable<Quote['status']>[] = ['draft', 'sent', 'accepted', 'refused'];

const nextNumber = (quotes: Quote[]) => {
  const y = new Date().getFullYear();
  const n = quotes.filter((q) => (q.number || '').startsWith(`${y}-`)).length + 1;
  return `${y}-${String(n).padStart(3, '0')}`;
};

/* ═════════ Customers (inside Quotations) ═════════ */
const CustomerSheet: React.FC<{ ws: Workspace; edit: Partial<Customer>; close: (saved?: Customer) => void }> = ({ ws, edit: start, close }) => {
  const { t } = useTranslation();
  const [edit, setEdit] = useState<Partial<Customer>>(start);
  const ok = !!edit.name?.trim();
  return (
    <Sheet title={edit.id ? edit.name || '' : t('biz.cus.add', 'Add a customer')} onClose={() => close()} canSave={ok} saving={ws.saving}
      onSave={async () => { if (!ok) return; const c = await ws.save('customer', edit); close(c); }}
      onDelete={edit.id ? async () => { await ws.remove('customer', edit.id!); close(); } : undefined}>
      <TextField label={t('biz.name', 'Name')} value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} autoFocus={!edit.id} />
      <div className="bz-row">
        <TextField label={t('biz.set.phone', 'Phone')} type="tel" value={edit.phone} onChange={(v) => setEdit({ ...edit, phone: v })} />
        <TextField label={t('biz.cus.email', 'Email')} type="email" value={edit.email} onChange={(v) => setEdit({ ...edit, email: v })} />
      </div>
      <TextField label={t('biz.cus.address', 'Address')} value={edit.address} onChange={(v) => setEdit({ ...edit, address: v })} />
      <TextField area label={t('biz.cus.notes', 'Notes')} value={edit.notes} placeholder={t('biz.cus.notesPh', 'Allergies, favourite flavours, birthdays…')} onChange={(v) => setEdit({ ...edit, notes: v })} />
    </Sheet>
  );
};

/* ═════════ Quotations ═════════ */
export const Quotes: React.FC<P> = ({ ws, fmt, go }) => {
  const { t } = useTranslation();
  const [view, setView] = useState<'quotes' | 'customers'>('quotes');
  const [q, setQ] = useState('');
  const trailer = useContext(TrailerMode);
  const [edit, setEdit] = useState<Partial<Quote> | null>(() => (trailer ? ws.items.quote[0] || null : null));
  const [cust, setCust] = useState<Partial<Customer> | null>(null);
  const [preview, setPreview] = useState<Quote | null>(null);
  const customers = useMemo(() => new Map(ws.items.customer.map((c) => [c.id, c])), [ws.items.customer]);
  const list = ws.items.quote.filter((x) => match(q, x.number, customers.get(x.customerId || '')?.name))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.number || '').localeCompare(a.number || ''));
  const status = (s?: string) => t(`biz.quote.st.${s || 'draft'}`, s || 'draft');
  const newQuote = () => setEdit({ number: nextNumber(ws.items.quote), date: today(), status: 'draft', lines: [], depositPct: ws.settings.depositPct });
  return (
    <section>
      <SectionHead title={t('biz.nav.quotes', 'Quotations')} lead={t('biz.quote.lead', 'Clear quotations from your own products and prices, ready to send on WhatsApp or print.')}>
        <div className="bz-seg" role="tablist">
          <button type="button" role="tab" aria-selected={view === 'quotes'} className={view === 'quotes' ? 'is-on' : ''} onClick={() => setView('quotes')}>{t('biz.nav.quotes', 'Quotations')}</button>
          <button type="button" role="tab" aria-selected={view === 'customers'} className={view === 'customers' ? 'is-on' : ''} onClick={() => setView('customers')}>{t('biz.cus.title', 'Customers')} <small>{ws.items.customer.length}</small></button>
        </div>
        <Search value={q} onChange={setQ} />
        {view === 'quotes'
          ? <button type="button" className="bz-btn bz-btn--primary" onClick={newQuote}><i className="isax isax-add" /> {t('biz.quote.add', 'New quotation')}</button>
          : <button type="button" className="bz-btn bz-btn--primary" onClick={() => setCust({})}><i className="isax isax-add" /> {t('biz.cus.add', 'Add a customer')}</button>}
      </SectionHead>
      {view === 'customers' ? (
        ws.items.customer.length === 0
          ? <Empty icon="isax-profile-2user" title={t('biz.cus.emptyT', 'No customer yet')} text={t('biz.cus.emptyP', 'Keep your customers’ details and notes in one private place.')} />
          : <ul className="bz-list">
              {ws.items.customer.filter((c) => match(q, c.name, c.phone)).sort((a, b) => a.name.localeCompare(b.name)).map((c) => {
                const n = ws.items.quote.filter((x) => x.customerId === c.id).length;
                return <li key={c.id}><button type="button" onClick={() => setCust({ ...c })}><span>{c.name}{c.phone ? <small dir="ltr"> · {c.phone}</small> : null}</span><b>{t('biz.cus.quotes', '{{n}} quotations', { n })}</b></button></li>;
              })}
            </ul>
      ) : ws.items.quote.length === 0
        ? <Empty icon="isax-receipt-2" title={t('biz.quote.emptyT', 'No quotation yet')} text={t('biz.quote.emptyP', 'Pick your products, the quantities and the date: totals, deposit and balance are done for you.')}
            action={ws.items.product.length === 0 ? <button type="button" className="bz-btn bz-btn--soft" onClick={() => go('products')}>{t('biz.prod.add', 'Add a product')}</button> : undefined} />
        : (
          <div className="bz-table bz-table--quotes" role="table">
            <div className="bz-tr bz-tr--head" role="row"><span>{t('biz.quote.number', 'Number')}</span><span>{t('biz.quote.customer', 'Customer')}</span><span>{t('biz.quote.event', 'Event date')}</span><span>{t('biz.quote.total', 'Total')}</span><span>{t('biz.quote.status', 'Status')}</span></div>
            {list.map((x) => (
              <button type="button" className="bz-tr" role="row" key={x.id} onClick={() => setEdit({ ...x, lines: [...(x.lines || [])] })}>
                <span className="bz-td-main"><b dir="ltr">{x.number}</b><small dir="ltr">{x.date}</small></span>
                <span data-l={t('biz.quote.customer', 'Customer')}>{customers.get(x.customerId || '')?.name || '—'}</span>
                <span data-l={t('biz.quote.event', 'Event date')} dir="ltr">{x.eventDate || '—'}</span>
                <span data-l={t('biz.quote.total', 'Total')} dir="ltr">{fmt.money(quoteTotals(x).total)}</span>
                <span data-l={t('biz.quote.status', 'Status')}><em className={`bz-chip bz-chip--${x.status || 'draft'}`}>{status(x.status)}</em></span>
              </button>
            ))}
          </div>
        )}
      {edit && <QuoteSheet ws={ws} fmt={fmt} edit={edit} setEdit={setEdit} onNewCustomer={() => setCust({})} onPreview={(x) => setPreview(x)} />}
      {cust && <CustomerSheet ws={ws} edit={cust} close={(c) => { setCust(null); if (c && edit) setEdit({ ...edit, customerId: c.id }); }} />}
      {preview && <QuotePreview ws={ws} fmt={fmt} quote={preview} close={() => setPreview(null)} />}
    </section>
  );
};

const QuoteSheet: React.FC<{ ws: Workspace; fmt: Fmt; edit: Partial<Quote>; setEdit: (q: Partial<Quote> | null) => void; onNewCustomer: () => void; onPreview: (q: Quote) => void }> =
  ({ ws, fmt, edit, setEdit, onNewCustomer, onPreview }) => {
    const { t } = useTranslation();
    const lines = edit.lines || [];
    const products = ws.items.product.slice().sort((a, b) => a.name.localeCompare(b.name));
    const setLine = (i: number, p: Partial<QuoteLine>) => setEdit({ ...edit, lines: lines.map((l, j) => (j === i ? { ...l, ...p } : l)) });
    const tot = quoteTotals(edit as Quote);
    const cost = lines.reduce((s, l) => { const p = l.productId ? ws.book.prod.get(l.productId) : undefined; return s + (p ? ws.book.product(p).cost * (l.qty || 0) : 0); }, 0);
    const ok = lines.some((l) => (l.qty || 0) > 0 && (l.productId || l.label));
    const clean = () => ({ ...edit, lines: lines.filter((l) => l.productId || l.label) });
    return (
      <Sheet wide title={`${t('biz.quote.one', 'Quotation')} ${edit.number || ''}`} onClose={() => setEdit(null)} canSave={ok} saving={ws.saving}
        onSave={async () => { if (!ok) return; await ws.save('quote', clean()); setEdit(null); }}
        onDelete={edit.id ? async () => { await ws.remove('quote', edit.id!); setEdit(null); } : undefined}
        aside={(
          <div className="bz-price">
            <ul>
              <li><span>{t('biz.quote.sub', 'Subtotal')}</span><b dir="ltr">{fmt.money(tot.sub)}</b></li>
              {tot.discount > 0 && <li><span>{t('biz.quote.discount', 'Discount')}</span><b dir="ltr">− {fmt.money(tot.discount)}</b></li>}
              {tot.delivery > 0 && <li><span>{t('biz.quote.delivery', 'Delivery')}</span><b dir="ltr">{fmt.money(tot.delivery)}</b></li>}
              <li className="bz-price__total"><span>{t('biz.quote.total', 'Total')}</span><b dir="ltr">{fmt.money(tot.total)}</b></li>
              <li><span>{t('biz.quote.deposit', 'Deposit')}</span><b dir="ltr">{fmt.money(tot.deposit)}</b></li>
              <li><span>{t('biz.quote.rest', 'Balance on delivery')}</span><b dir="ltr">{fmt.money(tot.rest)}</b></li>
            </ul>
            {cost > 0 && <div className={`bz-price__real bz-price__real--${tot.total - tot.delivery - cost >= 0 ? 'good' : 'bad'}`}>
              <span>{t('biz.quote.profit', 'Your estimated profit')}</span><b dir="ltr">{fmt.money(tot.total - tot.delivery - cost)}</b>
              <small>{t('biz.quote.private', 'Only you see this.')}</small></div>}
            {ok && <button type="button" className="bz-btn bz-btn--gold" onClick={() => onPreview(clean() as Quote)}><i className="isax isax-document-text" /> {t('biz.quote.preview', 'Preview, print, share')}</button>}
          </div>
        )}>
        <div className="bz-row">
          <SelectField label={t('biz.quote.customer', 'Customer')} value={edit.customerId} placeholder={t('biz.quote.chooseCustomer', 'Choose a customer')}
            onChange={(v) => setEdit({ ...edit, customerId: v || undefined })} options={ws.items.customer.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ value: c.id, label: c.name }))} />
          <button type="button" className="bz-btn bz-btn--soft bz-btn--inline" onClick={onNewCustomer}><i className="isax isax-user-add" /> {t('biz.cus.new', 'New')}</button>
        </div>
        <div className="bz-row">
          <TextField label={t('biz.quote.date', 'Date')} type="date" value={edit.date} onChange={(v) => setEdit({ ...edit, date: v })} />
          <TextField label={t('biz.quote.event', 'Event date')} type="date" value={edit.eventDate} onChange={(v) => setEdit({ ...edit, eventDate: v })} />
          <SelectField label={t('biz.quote.status', 'Status')} value={edit.status} onChange={(v) => setEdit({ ...edit, status: v as Quote['status'] })}
            options={STATUSES.map((s) => ({ value: s, label: t(`biz.quote.st.${s}`, s) }))} />
        </div>
        <span className="bz-label">{t('biz.quote.lines', 'What the customer orders')}</span>
        <div className="bz-lines">
          {lines.map((l, i) => (
            <div className="bz-line bz-line--quote" key={i}>
              {l.productId !== undefined || !l.label ? (
                <select className={`bz-input${l.productId ? '' : ' is-empty'}`} value={l.productId || ''} aria-label={t('biz.costing.product', 'Product')}
                  onChange={(e) => { const p = ws.book.prod.get(e.target.value); setLine(i, { productId: e.target.value || undefined, label: undefined, unitPrice: p?.price || l.unitPrice }); }}>
                  <option value="">{t('biz.lines.choose', 'Choose…')}</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              ) : <input className="bz-input" value={l.label} onChange={(e) => setLine(i, { label: e.target.value })} aria-label={t('biz.quote.label', 'Description')} />}
              <span className="bz-box bz-box--qty"><QtyInput value={l.qty} onChange={(v) => setLine(i, { qty: v ?? 0 })} label={t('biz.qty', 'Quantity')} /><i>×</i></span>
              <span className="bz-box bz-box--price"><QtyInput value={l.unitPrice} onChange={(v) => setLine(i, { unitPrice: v ?? 0 })} label={t('biz.quote.unitPrice', 'Unit price')} /><i>{fmt.cur}</i></span>
              <b className="bz-line__cost" dir="ltr">{fmt.money((l.qty || 0) * (l.unitPrice || 0))}</b>
              <button type="button" className="bz-icon" onClick={() => setEdit({ ...edit, lines: lines.filter((_, j) => j !== i) })} aria-label={t('biz.remove', 'Remove')}><i className="isax isax-minus-cirlce" /></button>
            </div>
          ))}
          <div className="bz-add-row">
            <button type="button" className="bz-add" onClick={() => setEdit({ ...edit, lines: [...lines, { productId: '', qty: 1, unitPrice: 0 }] })}><i className="isax isax-add-circle" /> {t('biz.quote.addProduct', 'Add a product')}</button>
            <button type="button" className="bz-add" onClick={() => setEdit({ ...edit, lines: [...lines, { label: t('biz.quote.freeLine', 'Extra'), qty: 1, unitPrice: 0 }] })}><i className="isax isax-edit-2" /> {t('biz.quote.addFree', 'Add a free line')}</button>
          </div>
        </div>
        <div className="bz-row">
          <NumField label={t('biz.quote.discount', 'Discount')} suffix="%" value={edit.discountPct} onChange={(v) => setEdit({ ...edit, discountPct: v })} small />
          <NumField label={t('biz.quote.delivery', 'Delivery')} suffix={fmt.cur} value={edit.delivery} onChange={(v) => setEdit({ ...edit, delivery: v })} small />
          <NumField label={t('biz.quote.deposit', 'Deposit')} suffix="%" value={edit.depositPct} onChange={(v) => setEdit({ ...edit, depositPct: v })} small />
        </div>
        <TextField area label={t('biz.cus.notes', 'Notes')} value={edit.notes} onChange={(v) => setEdit({ ...edit, notes: v })} placeholder={t('biz.quote.notesPh', 'Theme, colours, message on the cake…')} />
      </Sheet>
    );
  };

/** The quotation as the customer sees it: print (or save as PDF) and WhatsApp text. */
const QuotePreview: React.FC<{ ws: Workspace; fmt: Fmt; quote: Quote; close: () => void }> = ({ ws, fmt, quote, close }) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  useEffect(() => { document.body.classList.add('bz-noscroll'); return () => { if (!document.querySelector('.bz-sheet__card:not(.bz-doc-wrap)')) document.body.classList.remove('bz-noscroll'); }; }, []);
  const s = ws.settings;
  const c = ws.items.customer.find((x) => x.id === quote.customerId);
  const tot = quoteTotals(quote);
  const name = (l: QuoteLine) => (l.productId ? ws.book.prod.get(l.productId)?.name : l.label) || '';
  const valid = (() => { const d = new Date(quote.date || today()); d.setDate(d.getDate() + (s.quoteValidityDays || 15)); return d.toISOString().slice(0, 10); })();
  const text = [
    `${t('biz.quote.one', 'Quotation')} ${quote.number || ''}${s.businessName ? ` · ${s.businessName}` : ''}`,
    c ? `${t('biz.quote.for', 'For')}: ${c.name}` : '',
    quote.eventDate ? `${t('biz.quote.event', 'Event date')}: ${quote.eventDate}` : '',
    '',
    ...(quote.lines || []).map((l) => `• ${name(l)} × ${fmt.n(l.qty)} = ${fmt.money(l.qty * l.unitPrice)}`),
    '',
    tot.discount > 0 ? `${t('biz.quote.discount', 'Discount')}: − ${fmt.money(tot.discount)}` : '',
    tot.delivery > 0 ? `${t('biz.quote.delivery', 'Delivery')}: ${fmt.money(tot.delivery)}` : '',
    `${t('biz.quote.total', 'Total')}: ${fmt.money(tot.total)}`,
    tot.deposit > 0 ? `${t('biz.quote.deposit', 'Deposit')}: ${fmt.money(tot.deposit)}` : '',
    `${t('biz.quote.valid', 'Valid until')}: ${valid}`,
    s.quoteNote || '',
  ].filter((x, i, a) => x !== '' || (a[i - 1] !== '' && i > 0)).join('\n').trim();
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard refused */ } };
  const phone = (c?.phone || '').replace(/[^\d]/g, '');
  return (
    <div className="bz-sheet bz-sheet--doc" role="dialog" aria-modal="true" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="bz-sheet__card bz-doc-wrap">
        <div className="bz-doc-tools bz-noprint">
          <button type="button" className="bz-btn bz-btn--primary" onClick={() => window.print()}><i className="isax isax-printer" /> {t('biz.quote.print', 'Print or save as PDF')}</button>
          <button type="button" className="bz-btn bz-btn--soft" onClick={copy}><i className="isax isax-copy" /> {copied ? t('biz.copied', 'Copied') : t('biz.quote.copy', 'Copy for WhatsApp')}</button>
          {phone && <a className="bz-btn bz-btn--soft" href={`https://wa.me/${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><i className="isax isax-message" /> WhatsApp</a>}
          <span className="bz-grow" />
          <button type="button" className="bz-icon" onClick={close} aria-label={t('biz.close', 'Close')}><i className="isax isax-close-circle" /></button>
        </div>
        <article className="bz-doc" id="bz-print">
          <header>
            <div><h2>{s.businessName || t('biz.quote.one', 'Quotation')}</h2><p dir="auto">{[s.phone, s.city].filter(Boolean).join(' · ')}</p></div>
            <div className="bz-doc__meta"><b>{t('biz.quote.one', 'Quotation')} <bdi dir="ltr">{quote.number}</bdi></b><span>{t('biz.quote.date', 'Date')}: <bdi dir="ltr">{quote.date}</bdi></span><span>{t('biz.quote.valid', 'Valid until')}: <bdi dir="ltr">{valid}</bdi></span></div>
          </header>
          {c && <p className="bz-doc__to"><span>{t('biz.quote.for', 'For')}</span> <b>{c.name}</b>{c.phone ? <bdi dir="ltr"> · {c.phone}</bdi> : null}{quote.eventDate ? <> · {t('biz.quote.event', 'Event date')}: <bdi dir="ltr">{quote.eventDate}</bdi></> : null}</p>}
          <table>
            <thead><tr><th>{t('biz.quote.label', 'Description')}</th><th>{t('biz.qty', 'Quantity')}</th><th>{t('biz.quote.unitPrice', 'Unit price')}</th><th>{t('biz.quote.total', 'Total')}</th></tr></thead>
            <tbody>{(quote.lines || []).map((l, i) => <tr key={i}><td>{name(l)}</td><td dir="ltr">{fmt.n(l.qty)}</td><td dir="ltr">{fmt.money(l.unitPrice)}</td><td dir="ltr">{fmt.money(l.qty * l.unitPrice)}</td></tr>)}</tbody>
          </table>
          <dl>
            {tot.discount > 0 && <><dt>{t('biz.quote.discount', 'Discount')}</dt><dd dir="ltr">− {fmt.money(tot.discount)}</dd></>}
            {tot.delivery > 0 && <><dt>{t('biz.quote.delivery', 'Delivery')}</dt><dd dir="ltr">{fmt.money(tot.delivery)}</dd></>}
            <dt className="is-total">{t('biz.quote.total', 'Total')}</dt><dd className="is-total" dir="ltr">{fmt.money(tot.total)}</dd>
            {tot.deposit > 0 && <><dt>{t('biz.quote.deposit', 'Deposit')}</dt><dd dir="ltr">{fmt.money(tot.deposit)}</dd><dt>{t('biz.quote.rest', 'Balance on delivery')}</dt><dd dir="ltr">{fmt.money(tot.rest)}</dd></>}
          </dl>
          {(quote.notes || s.quoteNote) && <footer>{quote.notes && <p>{quote.notes}</p>}{s.quoteNote && <p>{s.quoteNote}</p>}</footer>}
        </article>
      </div>
    </div>
  );
};

/* ═════════ Production planner ═════════ */
export const Planner: React.FC<P> = ({ ws, fmt, go }) => {
  const { t } = useTranslation();
  const trailer = useContext(TrailerMode);
  const [edit, setEdit] = useState<Partial<Plan> | null>(() => (trailer ? ws.items.plan[0] || null : null));
  const list = ws.items.plan.slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return (
    <section>
      <SectionHead title={t('biz.nav.planner', 'Production')} lead={t('biz.plan.lead', 'Plan a day or a week of orders: how many recipes to make, every ingredient to weigh, the hours it takes.')}>
        <button type="button" className="bz-btn bz-btn--primary" onClick={() => setEdit({ name: '', date: today(), lines: [], quoteIds: [] })}><i className="isax isax-add" /> {t('biz.plan.add', 'New plan')}</button>
      </SectionHead>
      {ws.items.plan.length === 0
        ? <Empty icon="isax-calendar-1" title={t('biz.plan.emptyT', 'No production plan yet')} text={t('biz.plan.emptyP', 'Add products by hand or bring in your accepted quotations.')}
            action={ws.items.product.length === 0 ? <button type="button" className="bz-btn bz-btn--soft" onClick={() => go('products')}>{t('biz.prod.add', 'Add a product')}</button> : undefined} />
        : (
          <div className="bz-cards">
            {list.map((p) => {
              const n = planNeeds(ws.book, p.lines);
              return (
                <button type="button" className="bz-item" key={p.id} onClick={() => setEdit({ ...p, lines: [...(p.lines || [])] })}>
                  <b>{p.name || p.date}</b>
                  <span dir="ltr">{p.date} · {fmt.minutes(n.minutes)}</span>
                  <em>{t('biz.plan.items', '{{n}} products', { n: p.lines.reduce((s, l) => s + (l.qty || 0), 0) })} · <bdi dir="ltr">{fmt.money0(n.revenue)}</bdi></em>
                </button>
              );
            })}
          </div>
        )}
      {edit && <PlanSheet ws={ws} fmt={fmt} edit={edit} setEdit={setEdit} go={go} />}
    </section>
  );
};

const PlanSheet: React.FC<{ ws: Workspace; fmt: Fmt; edit: Partial<Plan>; setEdit: (p: Partial<Plan> | null) => void; go: (t: string) => void }> = ({ ws, fmt, edit, setEdit, go }) => {
  const { t } = useTranslation();
  const lines = edit.lines || [];
  const n = planNeeds(ws.book, lines);
  const rows = shopping(ws.book, n.needs, false);
  const setLine = (i: number, p: Partial<PlanLine>) => setEdit({ ...edit, lines: lines.map((l, j) => (j === i ? { ...l, ...p } : l)) });
  const accepted = ws.items.quote.filter((q) => q.status === 'accepted' && !(edit.quoteIds || []).includes(q.id));
  const addQuote = (id: string) => {
    const q = ws.items.quote.find((x) => x.id === id);
    if (!q) return;
    const merged = [...lines];
    (q.lines || []).forEach((l) => {
      if (!l.productId) return;
      const at = merged.findIndex((m) => m.productId === l.productId);
      if (at >= 0) merged[at] = { ...merged[at], qty: (merged[at].qty || 0) + (l.qty || 0) };
      else merged.push({ productId: l.productId, qty: l.qty || 0 });
    });
    setEdit({ ...edit, lines: merged, quoteIds: [...(edit.quoteIds || []), id] });
  };
  const ok = lines.some((l) => l.productId && l.qty > 0);
  const makeList = async () => {
    const plan = await ws.save('plan', { ...edit, name: edit.name || edit.date, lines: lines.filter((l) => l.productId) });
    const list: Omit<ShoppingList, 'id'> = { name: plan.name || plan.date, date: today(), planId: plan.id, rows: shopping(ws.book, n.needs, true).filter((r) => r.packs > 0) };
    await ws.save('shopping', list);
    setEdit(null);
    go('shopping');
  };
  return (
    <Sheet wide title={edit.id ? edit.name || edit.date || '' : t('biz.plan.add', 'New plan')} onClose={() => setEdit(null)} canSave={ok} saving={ws.saving}
      onSave={async () => { if (!ok) return; await ws.save('plan', { ...edit, name: edit.name || edit.date, lines: lines.filter((l) => l.productId) }); setEdit(null); }}
      onDelete={edit.id ? async () => { await ws.remove('plan', edit.id!); setEdit(null); } : undefined}
      aside={(
        <div className="bz-plan-out">
          <div className="bz-stats bz-stats--mini">
            <Stat label={t('biz.plan.time', 'Working time')} value={fmt.minutes(n.minutes)} />
            <Stat label={t('biz.cost.total', 'Full cost')} value={fmt.money0(n.cost)} />
            <Stat label={t('biz.plan.revenue', 'Sales')} value={fmt.money0(n.revenue)} tone="gold" />
          </div>
          {Object.keys(n.recipes).length > 0 && <>
            <h4>{t('biz.plan.recipes', 'Recipes to make')}</h4>
            <ul className="bz-mini">{Object.entries(n.recipes).map(([id, q]) => <li key={id}><span>{ws.book.rec.get(id)?.name || '—'}</span><b dir="ltr">× {fmt.n(q)}</b></li>)}</ul>
          </>}
          {rows.length > 0 && <>
            <h4>{t('biz.plan.weigh', 'Ingredients to weigh')}</h4>
            <ul className="bz-mini">{rows.map((r) => <li key={r.ingredientId}><span>{r.name}</span><b dir="ltr">{fmt.qty(r.need, r.unit)}</b></li>)}</ul>
            <button type="button" className="bz-btn bz-btn--gold" onClick={makeList} disabled={ws.saving}><i className="isax isax-shopping-cart" /> {t('biz.plan.toList', 'Make the shopping list')}</button>
          </>}
        </div>
      )}>
      <div className="bz-row">
        <TextField label={t('biz.name', 'Name')} value={edit.name} placeholder={t('biz.plan.namePh', 'Saturday orders')} onChange={(v) => setEdit({ ...edit, name: v })} />
        <TextField label={t('biz.quote.date', 'Date')} type="date" value={edit.date} onChange={(v) => setEdit({ ...edit, date: v })} />
      </div>
      {accepted.length > 0 && (
        <SelectField label={t('biz.plan.fromQuote', 'Bring in an accepted quotation')} value="" placeholder={t('biz.lines.choose', 'Choose…')} onChange={addQuote}
          options={accepted.map((q) => ({ value: q.id, label: `${q.number} · ${ws.items.customer.find((c) => c.id === q.customerId)?.name || ''} ${q.eventDate ? `· ${q.eventDate}` : ''}` }))} />
      )}
      <span className="bz-label">{t('biz.plan.lines', 'Products to make')}</span>
      <div className="bz-lines">
        {lines.map((l, i) => (
          <div className="bz-line bz-line--plan" key={i}>
            <select className={`bz-input${l.productId ? '' : ' is-empty'}`} value={l.productId} onChange={(e) => setLine(i, { productId: e.target.value })} aria-label={t('biz.costing.product', 'Product')}>
              <option value="">{t('biz.lines.choose', 'Choose…')}</option>
              {ws.items.product.slice().sort((a, b) => a.name.localeCompare(b.name)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <span className="bz-box bz-box--qty"><QtyInput value={l.qty} onChange={(v) => setLine(i, { qty: v ?? 0 })} label={t('biz.qty', 'Quantity')} /><i>×</i></span>
            <button type="button" className="bz-icon" onClick={() => setEdit({ ...edit, lines: lines.filter((_, j) => j !== i) })} aria-label={t('biz.remove', 'Remove')}><i className="isax isax-minus-cirlce" /></button>
          </div>
        ))}
        <button type="button" className="bz-add" onClick={() => setEdit({ ...edit, lines: [...lines, { productId: '', qty: 1 }] })}><i className="isax isax-add-circle" /> {t('biz.quote.addProduct', 'Add a product')}</button>
      </div>
    </Sheet>
  );
};

/* ═════════ Shopping lists ═════════ */
export const Shopping: React.FC<P> = ({ ws, fmt, go }) => {
  const { t } = useTranslation();
  const trailer = useContext(TrailerMode);
  const [open, setOpen] = useState<string | null>(() => (trailer ? ws.items.shopping[0]?.id || null : null));
  const lists = ws.items.shopping.slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const saved = lists.find((l) => l.id === open);
  // ticks show at once; the list is saved in the background
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const cur = saved ? { ...saved, rows: saved.rows.map((r) => (r.ingredientId in ticks ? { ...r, checked: ticks[r.ingredientId] } : r)) } : undefined;
  const toggle = (i: number) => {
    if (!cur) return;
    const rows = cur.rows.map((r, j) => (j === i ? { ...r, checked: !r.checked } : r));
    setTicks(Object.fromEntries(rows.map((r) => [r.ingredientId, !!r.checked])));
    ws.save('shopping', { ...saved, rows }).catch(() => setTicks({}));
  };
  const addToStock = async () => {
    if (!cur) return;
    for (const r of cur.rows.filter((x) => x.checked)) {
      const ing = ws.book.ing.get(r.ingredientId);
      if (!ing) continue;
      await ws.save('ingredient', { ...ing, stock: (ing.stock || 0) + r.packs * toBase(ing.packSize, ing.packUnit) });
    }
    await ws.save('shopping', { ...cur, stockAdded: true });
  };
  const bySupplier = useMemo(() => {
    const g = new Map<string, { r: ShoppingList['rows'][number]; i: number }[]>();
    (cur?.rows || []).forEach((r, i) => { const k = r.supplier || ''; g.set(k, [...(g.get(k) || []), { r, i }]); });
    return Array.from(g.entries());
  }, [cur]);
  return (
    <section>
      <SectionHead title={t('biz.nav.shopping', 'Shopping lists')} lead={t('biz.shop.lead', 'Made from your production plans: what you need, minus your stock, in whole packs, grouped by supplier.')} />
      {lists.length === 0
        ? <Empty icon="isax-shopping-cart" title={t('biz.shop.emptyT', 'No shopping list yet')} text={t('biz.shop.emptyP', 'Open a production plan and tap “Make the shopping list”.')}
            action={<button type="button" className="bz-btn bz-btn--soft" onClick={() => go('planner')}>{t('biz.nav.planner', 'Production')}</button>} />
        : (
          <div className="bz-cards">
            {lists.map((l) => {
              const done = l.rows.filter((r) => r.checked).length;
              return (
                <button type="button" className="bz-item" key={l.id} onClick={() => { setTicks({}); setOpen(l.id); }}>
                  <b>{l.name}</b>
                  <span dir="ltr">{l.date} · {fmt.money0(l.rows.reduce((s, r) => s + r.cost, 0))}</span>
                  <em>{t('biz.shop.progress', '{{d}} of {{n}} bought', { d: done, n: l.rows.length })}</em>
                </button>
              );
            })}
          </div>
        )}
      {cur && (
        <Sheet wide title={cur.name} onClose={() => setOpen(null)} saving={ws.saving}
          onDelete={async () => { await ws.remove('shopping', cur.id); setOpen(null); }}>
          {cur.rows.length === 0 && <p className="bz-ok"><i className="isax isax-tick-circle" /> {t('biz.shop.nothing', 'Your stock already covers everything.')}</p>}
          {bySupplier.map(([sup, rows]) => (
            <div key={sup} className="bz-shop-group">
              <h4>{sup || t('biz.shop.anywhere', 'Any supplier')}</h4>
              <ul className="bz-check">
                {rows.map(({ r, i }) => {
                  const ing = ws.book.ing.get(r.ingredientId);
                  const size = ing ? toBase(ing.packSize, ing.packUnit) : 0;
                  return (
                    <li key={r.ingredientId} className={r.checked ? 'is-done' : ''}>
                      <label>
                        <input type="checkbox" checked={!!r.checked} onChange={() => toggle(i)} />
                        <span><b>{r.name}</b><small dir="ltr">{t('biz.shop.need', 'Need')} {fmt.qty(r.toBuy, r.unit)}{size ? ` · ${r.packs} × ${fmt.qty(size, ing ? baseUnit(ing.packUnit) : r.unit)}` : ''}</small></span>
                        <em dir="ltr">{fmt.money(r.cost)}</em>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <div className="bz-shop-foot">
            <b>{t('biz.quote.total', 'Total')} <bdi dir="ltr">{fmt.money(cur.rows.reduce((s, r) => s + r.cost, 0))}</bdi></b>
            {cur.stockAdded
              ? <span className="bz-ok"><i className="isax isax-tick-circle" /> {t('biz.shop.added', 'Added to your stock')}</span>
              : <button type="button" className="bz-btn bz-btn--gold" disabled={!cur.rows.some((r) => r.checked) || ws.saving} onClick={addToStock}>
                  <i className="isax isax-box-add" /> {t('biz.shop.toStock', 'Add what I bought to my stock')}</button>}
          </div>
        </Sheet>
      )}
    </section>
  );
};
