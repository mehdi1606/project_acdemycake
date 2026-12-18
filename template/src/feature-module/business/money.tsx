/** Smart costing & pricing, profitability dashboard and business settings. */
import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Book, Expense, Product, Settings, breakEven, monthlyExpenses, quoteTotals } from './engine/business';
import { Workspace } from './store';
import { Empty, Fmt, NumField, SectionHead, SelectField, Sheet, Stat, TextField } from './kit';
import { PriceCard, ProductSheet } from './catalog';

type P = { ws: Workspace; fmt: Fmt; go: (tab: string) => void };

/* ═════════ Smart costing & pricing ═════════ */
export const Costing: React.FC<P> = ({ ws, fmt, go }) => {
  const { t } = useTranslation();
  const [pick, setPick] = useState('');
  const [margin, setMargin] = useState<number>(ws.settings.marginPct ?? 60);
  const [edit, setEdit] = useState<Partial<Product> | null>(null);
  useEffect(() => { setMargin(ws.settings.marginPct ?? 60); }, [ws.settings.marginPct]);
  const rows = useMemo(() => ws.items.product.map((p) => ({ p, c: ws.book.product(p) })).sort((a, b) => a.p.name.localeCompare(b.p.name)), [ws.items.product, ws.book]);
  const chosen = rows.find((r) => r.p.id === pick) || rows[0];
  const sim = chosen ? simulate(ws, chosen.p, margin) : null;
  return (
    <section>
      <SectionHead title={t('biz.nav.costing', 'Costing & pricing')} lead={t('biz.costing.lead', 'The real cost of each product: ingredients, your time, overheads and packaging. Then the price that pays you properly.')} />
      {rows.length === 0
        ? <Empty icon="isax-calculator" title={t('biz.costing.emptyT', 'Nothing to price yet')} text={t('biz.costing.emptyP', 'Add a product built on a recipe and its full cost appears here.')}
            action={<button type="button" className="bz-btn bz-btn--primary" onClick={() => go('products')}>{t('biz.prod.add', 'Add a product')}</button>} />
        : (
          <>
            <div className="bz-sim">
              <div className="bz-sim__controls">
                <SelectField label={t('biz.costing.product', 'Product')} value={chosen?.p.id} onChange={setPick} options={rows.map((r) => ({ value: r.p.id, label: r.p.name }))} />
                <label className="bz-field">
                  <span className="bz-label">{t('biz.costing.margin', 'Margin I want')}: <b dir="ltr">{margin} %</b></span>
                  <input type="range" min={0} max={85} step={1} value={margin} onChange={(e) => setMargin(Number(e.target.value))} className="bz-range" />
                  <span className="bz-help">{t('biz.costing.marginHelp', 'The share of the price (before tax) that stays with you after every cost.')}</span>
                </label>
                {(ws.settings.labourRate || 0) === 0 && <p className="bz-hint"><i className="isax isax-warning-2" /> {t('biz.costing.noLabour', 'Your hourly rate is 0: your time is not paid in these prices.')} <button type="button" onClick={() => go('settings')}>{t('biz.nav.settings', 'Settings')}</button></p>}
              </div>
              {chosen && sim && <PriceCard fmt={fmt} c={sim} marginTarget={margin}
                onUse={() => ws.save('product', { ...chosen.p, price: sim.suggested })} />}
            </div>
            <div className="bz-table bz-table--price" role="table">
              <div className="bz-tr bz-tr--head" role="row">
                <span>{t('biz.costing.product', 'Product')}</span><span>{t('biz.cost.total', 'Full cost')}</span><span>{t('biz.cost.suggested', 'Suggested price')}</span>
                <span>{t('biz.prod.price', 'My selling price')}</span><span>{t('biz.costing.profit', 'Profit')}</span>
              </div>
              {rows.map(({ p, c }) => (
                <button type="button" className="bz-tr" role="row" key={p.id} onClick={() => setEdit({ ...p })}>
                  <span className="bz-td-main"><b>{p.name}</b>{c.missing.length > 0 && <small className="bz-warn">{t('biz.cost.missingShort', 'Missing links')}</small>}</span>
                  <span data-l={t('biz.cost.total', 'Full cost')} dir="ltr">{fmt.money(c.cost)}</span>
                  <span data-l={t('biz.cost.suggested', 'Suggested price')} dir="ltr">{fmt.money(c.suggested)}</span>
                  <span data-l={t('biz.prod.price', 'My selling price')} dir="ltr">{c.price ? fmt.money(c.price) : '—'}</span>
                  <span data-l={t('biz.costing.profit', 'Profit')} dir="ltr" className={!c.price ? '' : c.profit < 0 ? 'is-bad' : 'is-good'}>{c.price ? `${fmt.money(c.profit)} · ${fmt.pct(c.marginReal)}` : '—'}</span>
                </button>
              ))}
            </div>
            <p className="bz-note">{t('biz.costing.how', 'Full cost = ingredients (loss included) + your time × hourly rate + overheads % + packaging + other costs. Suggested price = full cost ÷ (1 − margin), plus VAT, rounded up.')}</p>
          </>
        )}
      {edit && <ProductSheet ws={ws} fmt={fmt} edit={edit} setEdit={setEdit} />}
    </section>
  );
};

const simulate = (ws: Workspace, p: Product, margin: number) => {
  const b = new Book({ ingredients: ws.items.ingredient, preparations: ws.items.preparation, recipes: ws.items.recipe, products: ws.items.product,
    settings: { ...ws.settings, marginPct: margin } });
  return b.product(p);
};

/* ═════════ Profitability dashboard ═════════ */
export const Dashboard: React.FC<P> = ({ ws, fmt, go }) => {
  const { t } = useTranslation();
  const rows = ws.items.product.map((p) => ({ p, c: ws.book.product(p) }));
  const priced = rows.filter((r) => r.c.price > 0);
  const avgMargin = priced.length ? priced.reduce((s, r) => s + r.c.marginReal, 0) / priced.length : 0;
  const avgProfit = priced.length ? priced.reduce((s, r) => s + r.c.profit, 0) / priced.length : 0;
  const monthly = monthlyExpenses(ws.items.expense);
  const be = breakEven(monthly, avgProfit);
  const month = new Date().toISOString().slice(0, 7);
  const accepted = ws.items.quote.filter((q) => q.status === 'accepted' && (q.eventDate || q.date || '').slice(0, 7) === month);
  const revenue = accepted.reduce((s, q) => s + quoteTotals(q).total, 0);
  const openQuotes = ws.items.quote.filter((q) => q.status === 'sent' || q.status === 'draft').length;
  const target = (ws.settings.marginPct || 0) / 100;
  const alerts: { tone: 'bad' | 'warn'; text: string; tab: string }[] = [];
  rows.forEach(({ p, c }) => {
    if (c.price > 0 && c.profit < 0) alerts.push({ tone: 'bad', text: t('biz.dash.loss', '{{n}} is sold below its cost.', { n: p.name }), tab: 'costing' });
    else if (c.price > 0 && c.marginReal + 0.0005 < target) alerts.push({ tone: 'warn', text: t('biz.dash.low', '{{n}} is under your target margin.', { n: p.name }), tab: 'costing' });
    if (!c.price) alerts.push({ tone: 'warn', text: t('biz.dash.noPrice', '{{n}} has no selling price.', { n: p.name }), tab: 'products' });
    if (c.missing.length) alerts.push({ tone: 'warn', text: t('biz.dash.missing', '{{n}} uses an item that was deleted.', { n: p.name }), tab: 'products' });
  });
  const zeroPrice = ws.items.ingredient.filter((i) => !i.packPrice);
  if (zeroPrice.length) alerts.push({ tone: 'warn', text: t('biz.dash.zeroIng', '{{c}} ingredients have no price.', { c: zeroPrice.length }), tab: 'pantry' });
  if (!ws.settings.labourRate) alerts.push({ tone: 'warn', text: t('biz.dash.noRate', 'Set your hourly rate so your time is paid.'), tab: 'settings' });
  const top = priced.slice().sort((a, b) => b.c.profit - a.c.profit).slice(0, 6);
  const maxProfit = Math.max(1, ...top.map((r) => Math.abs(r.c.profit)));
  const counts: [string, number, string, string][] = [
    [t('biz.nav.pantry', 'Pantry'), ws.items.ingredient.length, 'pantry', 'isax-box'],
    [t('biz.nav.preparations', 'Preparations'), ws.items.preparation.length, 'preparations', 'isax-glass'],
    [t('biz.nav.recipes', 'Recipes'), ws.items.recipe.length, 'recipes', 'isax-book-1'],
    [t('biz.nav.products', 'My products'), ws.items.product.length, 'products', 'isax-cake'],
  ];
  return (
    <section>
      <SectionHead title={t('biz.nav.dashboard', 'Profitability')} lead={t('biz.dash.lead', 'Where your money comes from and where it goes, from your own prices and recipes.')} />
      <div className="bz-stats">
        <Stat label={t('biz.dash.avgMargin', 'Average margin')} value={priced.length ? fmt.pct(avgMargin) : '—'} sub={t('biz.dash.target', 'Target {{m}} %', { m: ws.settings.marginPct || 0 })}
          tone={!priced.length ? undefined : avgMargin + 0.0005 >= target ? 'good' : 'bad'} />
        <Stat label={t('biz.dash.monthly', 'Fixed costs per month')} value={fmt.money0(monthly)} sub={be ? t('biz.dash.breakEven', '{{n}} sales a month to cover them', { n: be }) : t('biz.dash.addExpenses', 'Add your expenses in Settings')} />
        <Stat label={t('biz.dash.revenue', 'Accepted this month')} value={fmt.money0(revenue)} sub={t('biz.dash.quotes', '{{n}} quotations waiting', { n: openQuotes })} tone="gold" />
      </div>
      <div className="bz-dash">
        <div className="bz-panel">
          <h3>{t('biz.dash.top', 'Most profitable products')}</h3>
          {top.length === 0 ? <p className="bz-help">{t('biz.dash.topEmpty', 'Give your products a selling price to compare them.')}</p> : (
            <ul className="bz-bars">
              {top.map(({ p, c }) => (
                <li key={p.id}>
                  <span>{p.name}</span>
                  <i><em className={c.profit < 0 ? 'is-bad' : ''} style={{ width: `${(Math.abs(c.profit) / maxProfit) * 100}%` }} /></i>
                  <b dir="ltr">{fmt.money0(c.profit)}</b>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="bz-panel">
          <h3>{t('biz.dash.todo', 'To look at')}</h3>
          {alerts.length === 0 ? <p className="bz-ok"><i className="isax isax-tick-circle" /> {t('biz.dash.allGood', 'Everything is priced and above your target margin.')}</p> : (
            <ul className="bz-alerts">
              {alerts.slice(0, 8).map((a, i) => (
                <li key={i} className={`is-${a.tone}`}><button type="button" onClick={() => go(a.tab)}><i className={`isax ${a.tone === 'bad' ? 'isax-danger' : 'isax-info-circle'}`} /> {a.text}</button></li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="bz-counts">
        {counts.map(([l, n, tab, icon]) => (
          <button type="button" key={tab} onClick={() => go(tab)}><i className={`isax ${icon}`} /><b>{n}</b><span>{l}</span></button>
        ))}
      </div>
    </section>
  );
};

/* ═════════ Business settings + fixed expenses ═════════ */
export const SettingsSection: React.FC<P> = ({ ws, fmt }) => {
  const { t } = useTranslation();
  const [s, setS] = useState<Settings>(ws.settings);
  const [saved, setSaved] = useState(false);
  const [edit, setEdit] = useState<Partial<Expense> | null>(null);
  useEffect(() => { setS(ws.settings); }, [ws.settings]);
  const set = (p: Partial<Settings>) => { setS({ ...s, ...p }); setSaved(false); };
  const dirty = JSON.stringify(s) !== JSON.stringify(ws.settings);
  const monthly = monthlyExpenses(ws.items.expense);
  const freq = (f: string) => t(`biz.freq.${f}`, f);
  const okExp = !!edit && !!edit.name?.trim() && (edit.amount || 0) > 0;
  return (
    <section>
      <SectionHead title={t('biz.nav.settings', 'Business settings')} lead={t('biz.set.lead', 'The numbers behind every price: your time, your overheads, your margin.')}>
        <button type="button" className="bz-btn bz-btn--primary" disabled={!dirty || ws.saving}
          onClick={async () => { await ws.saveSettings(s); setSaved(true); }}>{saved && !dirty ? <><i className="isax isax-tick-circle" /> {t('biz.saved', 'Saved')}</> : t('biz.save', 'Save')}</button>
      </SectionHead>
      <div className="bz-settings">
        <div className="bz-panel">
          <h3>{t('biz.set.pricing', 'Pricing')}</h3>
          <div className="bz-row">
            <NumField label={t('biz.set.rate', 'My hourly rate')} suffix={fmt.cur} value={s.labourRate} onChange={(v) => set({ labourRate: v })} help={t('biz.set.rateHelp', 'What one hour of your work is worth. Count it, even when you work alone.')} />
            <NumField label={t('biz.set.overhead', 'Overheads')} suffix="%" value={s.overheadPct} onChange={(v) => set({ overheadPct: v })} help={t('biz.set.overheadHelp', 'Gas, electricity, water, cleaning: a share of ingredients + labour. 10 to 15 % is common.')} />
          </div>
          <div className="bz-row">
            <NumField label={t('biz.set.margin', 'Target margin')} suffix="%" value={s.marginPct} onChange={(v) => set({ marginPct: v })} help={t('biz.set.marginHelp', 'What stays with you out of the price before tax.')} />
            <NumField label={t('biz.set.vat', 'VAT')} suffix="%" value={s.vatPct} onChange={(v) => set({ vatPct: v })} help={t('biz.set.vatHelp', 'Leave 0 if you don’t charge VAT.')} />
            <NumField label={t('biz.set.round', 'Round prices to')} suffix={fmt.cur} value={s.roundTo} onChange={(v) => set({ roundTo: v })} />
          </div>
          <SelectField label={t('biz.set.currency', 'Currency')} value={s.currency} onChange={(v) => set({ currency: v })}
            options={['MAD', 'EUR', 'USD', 'SAR', 'AED', 'TND', 'DZD', 'EGP', 'QAR', 'KWD', 'GBP', 'CAD'].map((c) => ({ value: c, label: c }))} />
        </div>
        <div className="bz-panel">
          <h3>{t('biz.set.business', 'My business, on quotations')}</h3>
          <TextField label={t('biz.set.name', 'Business name')} value={s.businessName} onChange={(v) => set({ businessName: v })} />
          <div className="bz-row">
            <TextField label={t('biz.set.phone', 'Phone')} value={s.phone} onChange={(v) => set({ phone: v })} type="tel" />
            <TextField label={t('biz.set.city', 'City')} value={s.city} onChange={(v) => set({ city: v })} />
          </div>
          <div className="bz-row">
            <NumField label={t('biz.set.validity', 'Quotation valid for')} suffix={t('biz.days', 'days')} value={s.quoteValidityDays} onChange={(v) => set({ quoteValidityDays: v })} />
            <NumField label={t('biz.set.deposit', 'Usual deposit')} suffix="%" value={s.depositPct} onChange={(v) => set({ depositPct: v })} />
          </div>
          <TextField area label={t('biz.set.note', 'Note printed on quotations')} value={s.quoteNote} onChange={(v) => set({ quoteNote: v })}
            placeholder={t('biz.set.notePh', 'Order confirmed on receipt of the deposit. Delivery in Tangier only.')} />
        </div>
      </div>
      <div className="bz-panel">
        <div className="bz-panel__head">
          <h3>{t('biz.exp.title', 'Fixed expenses')} <small dir="ltr">{fmt.money0(monthly)} / {t('biz.freq.month', 'month')}</small></h3>
          <button type="button" className="bz-btn bz-btn--soft" onClick={() => setEdit({ frequency: 'month' })}><i className="isax isax-add" /> {t('biz.exp.add', 'Add an expense')}</button>
        </div>
        <p className="bz-help">{t('biz.exp.help', 'Rent, internet, phone, equipment, advertising: the dashboard tells you how many sales cover them.')}</p>
        {ws.items.expense.length > 0 && (
          <ul className="bz-list">
            {ws.items.expense.map((e) => (
              <li key={e.id}><button type="button" onClick={() => setEdit({ ...e })}><span>{e.name}{e.category ? <small> · {e.category}</small> : null}</span><b dir="ltr">{fmt.money(e.amount)} / {freq(e.frequency)}</b></button></li>
            ))}
          </ul>
        )}
      </div>
      {edit && (
        <Sheet title={edit.id ? edit.name || '' : t('biz.exp.add', 'Add an expense')} onClose={() => setEdit(null)} canSave={okExp} saving={ws.saving}
          onSave={async () => { if (!okExp) return; await ws.save('expense', edit); setEdit(null); }}
          onDelete={edit.id ? async () => { await ws.remove('expense', edit.id!); setEdit(null); } : undefined}>
          <TextField label={t('biz.name', 'Name')} value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} autoFocus={!edit.id} />
          <div className="bz-row">
            <NumField label={t('biz.exp.amount', 'Amount')} suffix={fmt.cur} value={edit.amount} onChange={(v) => setEdit({ ...edit, amount: v })} />
            <SelectField label={t('biz.exp.every', 'Every')} value={edit.frequency} onChange={(v) => setEdit({ ...edit, frequency: v as Expense['frequency'] })}
              options={['week', 'month', 'year'].map((f) => ({ value: f, label: freq(f) }))} />
          </div>
          <TextField label={t('biz.category', 'Category')} value={edit.category} onChange={(v) => setEdit({ ...edit, category: v })} />
        </Sheet>
      )}
    </section>
  );
};
