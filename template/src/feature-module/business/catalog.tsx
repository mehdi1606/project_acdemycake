/** Pantry, Preparations, Recipes and Products: the member's catalogue, linked to each other. */
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ingredient, Preparation, Product, Recipe, PackUnit, unitCost, baseUnit } from './engine/business';
import { Workspace } from './store';
import { Empty, Fmt, LinesEditor, NumField, SectionHead, Search, SelectField, Sheet, TextField, match } from './kit';

type P = { ws: Workspace; fmt: Fmt; go: (tab: string) => void };

const PACK_UNITS: PackUnit[] = ['kg', 'g', 'l', 'ml', 'pc'];

/* ═════════ Pantry ═════════ */
export const Pantry: React.FC<P> = ({ ws, fmt }) => {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Partial<Ingredient> | null>(null);
  const list = ws.items.ingredient.filter((i) => match(q, i.name, i.category, i.supplier)).sort((a, b) => a.name.localeCompare(b.name));
  const unitLabel = (u: PackUnit) => t(`biz.unit.${u}`, u);
  const ok = !!edit && !!edit.name?.trim() && (edit.packSize || 0) > 0 && (edit.packPrice ?? -1) >= 0;
  const save = async () => { if (!edit || !ok) return; await ws.save('ingredient', edit); setEdit(null); };
  return (
    <section>
      <SectionHead title={t('biz.nav.pantry', 'Pantry')} lead={t('biz.pantry.lead', 'Every ingredient you buy, with the price you pay. Change a price here and every recipe, product and quotation follows.')}>
        <Search value={q} onChange={setQ} />
        <button type="button" className="bz-btn bz-btn--primary" onClick={() => setEdit({ packUnit: 'kg', packSize: 1 })}><i className="isax isax-add" /> {t('biz.pantry.add', 'Add an ingredient')}</button>
      </SectionHead>
      {ws.items.ingredient.length === 0
        ? <Empty icon="isax-box" title={t('biz.pantry.emptyT', 'Your pantry is empty')} text={t('biz.pantry.emptyP', 'Start with the ingredients you use most: flour, butter, sugar, eggs, chocolate, cream.')} />
        : (
          <div className="bz-table" role="table">
            <div className="bz-tr bz-tr--head" role="row">
              <span>{t('biz.name', 'Name')}</span><span>{t('biz.pantry.pack', 'Pack')}</span><span>{t('biz.pantry.unitCost', 'Cost per unit')}</span><span>{t('biz.pantry.stock', 'In stock')}</span>
            </div>
            {list.map((i) => {
              const u = baseUnit(i.packUnit);
              return (
                <button type="button" className="bz-tr" role="row" key={i.id} onClick={() => setEdit({ ...i })}>
                  <span className="bz-td-main"><b>{i.name}</b>{(i.category || i.supplier) && <small>{[i.category, i.supplier].filter(Boolean).join(' · ')}</small>}</span>
                  <span data-l={t('biz.pantry.pack', 'Pack')} dir="ltr">{fmt.n(i.packSize)} {unitLabel(i.packUnit)} · {fmt.money(i.packPrice)}</span>
                  <span data-l={t('biz.pantry.unitCost', 'Cost per unit')} dir="ltr">{u === 'pc' ? fmt.money(unitCost(i)) : fmt.money(unitCost(i) * 1000)} / {u === 'pc' ? unitLabel('pc') : u === 'g' ? 'kg' : 'l'}</span>
                  <span data-l={t('biz.pantry.stock', 'In stock')} dir="ltr">{i.stock ? fmt.qty(i.stock, u) : '—'}</span>
                </button>
              );
            })}
          </div>
        )}
      {edit && (
        <Sheet title={edit.id ? edit.name || '' : t('biz.pantry.add', 'Add an ingredient')} onClose={() => setEdit(null)} onSave={save} canSave={ok} saving={ws.saving}
          onDelete={edit.id ? async () => { await ws.remove('ingredient', edit.id!); setEdit(null); } : undefined}
          aside={edit.packSize && edit.packPrice !== undefined ? (
            <div className="bz-aside-card">
              <span>{t('biz.pantry.unitCost', 'Cost per unit')}</span>
              <b dir="ltr">{fmt.small(unitCost(edit as Ingredient))} / {baseUnit((edit.packUnit || 'kg') as PackUnit) === 'pc' ? unitLabel('pc') : baseUnit((edit.packUnit || 'kg') as PackUnit)}</b>
              {(edit.wastePct || 0) > 0 && <small>{t('biz.pantry.wasteNote', 'Loss included: you pay for what you throw away too.')}</small>}
            </div>) : undefined}>
          <TextField label={t('biz.name', 'Name')} value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} autoFocus={!edit.id} id="bz-ing-name" />
          <div className="bz-row">
            <NumField label={t('biz.pantry.packSize', 'Pack size')} value={edit.packSize} onChange={(v) => setEdit({ ...edit, packSize: v })} id="bz-ing-size" />
            <SelectField label={t('biz.unit.label', 'Unit')} value={edit.packUnit} onChange={(v) => setEdit({ ...edit, packUnit: v as PackUnit })}
              options={PACK_UNITS.map((u) => ({ value: u, label: unitLabel(u) }))} />
            <NumField label={t('biz.pantry.packPrice', 'Price of the pack')} value={edit.packPrice} suffix={fmt.cur} onChange={(v) => setEdit({ ...edit, packPrice: v })} id="bz-ing-price" />
          </div>
          <div className="bz-row">
            <NumField label={t('biz.pantry.stock', 'In stock')} value={edit.stock} suffix={baseUnit((edit.packUnit || 'kg') as PackUnit)} onChange={(v) => setEdit({ ...edit, stock: v })}
              help={t('biz.pantry.stockHelp', 'In g, ml or pieces. Shopping lists take it off.')} />
            <NumField label={t('biz.pantry.waste', 'Loss')} value={edit.wastePct} suffix="%" onChange={(v) => setEdit({ ...edit, wastePct: v })}
              help={t('biz.pantry.wasteHelp', 'Peel, stems, trimmings: strawberries often lose 20 to 25 %.')} />
          </div>
          <div className="bz-row">
            <TextField label={t('biz.category', 'Category')} value={edit.category} onChange={(v) => setEdit({ ...edit, category: v })} />
            <TextField label={t('biz.pantry.supplier', 'Supplier')} value={edit.supplier} onChange={(v) => setEdit({ ...edit, supplier: v })} />
          </div>
        </Sheet>
      )}
    </section>
  );
};

/* ═════════ Preparations & Recipes share one editor ═════════ */
const CostAside: React.FC<{ fmt: Fmt; materials: number; minutes: number; per?: string; perValue?: number; missing: number; loops: number }> =
  ({ fmt, materials, minutes, per, perValue, missing, loops }) => {
    const { t } = useTranslation();
    return (
      <div className="bz-aside-card">
        <span>{t('biz.cost.materials', 'Ingredients cost')}</span>
        <b dir="ltr">{fmt.money(materials)}</b>
        {per && perValue !== undefined && <small dir="auto">{per}: <bdi dir="ltr">{fmt.money(perValue)}</bdi></small>}
        <small>{t('biz.cost.time', 'Working time')}: <bdi dir="ltr">{fmt.minutes(minutes)}</bdi></small>
        {missing > 0 && <small className="bz-warn">{t('biz.cost.missing', 'Some lines point to an item that no longer exists.')}</small>}
        {loops > 0 && <small className="bz-warn">{t('biz.cost.loop', 'A base uses itself: that line is ignored.')}</small>}
      </div>
    );
  };

export const Preparations: React.FC<P> = ({ ws, fmt, go }) => {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Partial<Preparation> | null>(null);
  const list = ws.items.preparation.filter((p) => match(q, p.name)).sort((a, b) => a.name.localeCompare(b.name));
  const ok = !!edit && !!edit.name?.trim() && (edit.yieldQty || 0) > 0;
  const live = edit ? ws.book.preparation({ id: edit.id || '__new', name: '', yieldQty: edit.yieldQty || 0, minutes: edit.minutes, lines: edit.lines || [] }) : null;
  return (
    <section>
      <SectionHead title={t('biz.nav.preparations', 'Preparations')} lead={t('biz.prep.lead', 'Your bases, made once and used in many recipes: ganache, crème pâtissière, sponge, buttercream, syrup.')}>
        <Search value={q} onChange={setQ} />
        <button type="button" className="bz-btn bz-btn--primary" onClick={() => setEdit({ lines: [], yieldQty: undefined })}><i className="isax isax-add" /> {t('biz.prep.add', 'Add a preparation')}</button>
      </SectionHead>
      {ws.items.ingredient.length === 0 && <p className="bz-hint"><i className="isax isax-info-circle" /> {t('biz.needPantry', 'Add your ingredients in the pantry first.')} <button type="button" onClick={() => go('pantry')}>{t('biz.nav.pantry', 'Pantry')}</button></p>}
      {ws.items.preparation.length === 0
        ? <Empty icon="isax-glass" title={t('biz.prep.emptyT', 'No preparation yet')} text={t('biz.prep.emptyP', 'A preparation has a yield in grams, so a recipe can use 200 g of it and pay exactly its share.')} />
        : (
          <div className="bz-cards">
            {list.map((p) => {
              const c = ws.book.preparation(p);
              return (
                <button type="button" className="bz-item" key={p.id} onClick={() => setEdit({ ...p, lines: [...(p.lines || [])] })}>
                  <b>{p.name}</b>
                  <span dir="ltr">{fmt.qty(p.yieldQty, 'g')} · {fmt.money(c.materials)}</span>
                  <em dir="ltr">{fmt.money(c.perUnit * 1000)} / kg</em>
                </button>
              );
            })}
          </div>
        )}
      {edit && live && (
        <Sheet wide title={edit.id ? edit.name || '' : t('biz.prep.add', 'Add a preparation')} onClose={() => setEdit(null)} canSave={ok} saving={ws.saving}
          onSave={async () => { if (!ok) return; await ws.save('preparation', { ...edit, lines: (edit.lines || []).filter((l) => l.refId) }); setEdit(null); }}
          onDelete={edit.id ? async () => { await ws.remove('preparation', edit.id!); setEdit(null); } : undefined}
          aside={<CostAside fmt={fmt} materials={live.materials} minutes={live.minutes} per={t('biz.prep.perKg', 'Per kg')} perValue={live.perUnit * 1000} missing={live.missing.length} loops={live.loops.length} />}>
          <TextField label={t('biz.name', 'Name')} value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} autoFocus={!edit.id} />
          <div className="bz-row">
            <NumField label={t('biz.prep.yield', 'Yield')} suffix="g" value={edit.yieldQty} onChange={(v) => setEdit({ ...edit, yieldQty: v })}
              help={t('biz.prep.yieldHelp', 'Weigh what you get at the end.')} />
            <NumField label={t('biz.minutes', 'Working time')} suffix="min" value={edit.minutes} onChange={(v) => setEdit({ ...edit, minutes: v })} />
          </div>
          <span className="bz-label">{t('biz.lines.title', 'What goes in')}</span>
          <LinesEditor book={ws.book} lines={edit.lines || []} onChange={(l) => setEdit({ ...edit, lines: l })} fmt={fmt} selfId={edit.id} />
        </Sheet>
      )}
    </section>
  );
};

export const Recipes: React.FC<P> = ({ ws, fmt, go }) => {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Partial<Recipe> | null>(null);
  const list = ws.items.recipe.filter((r) => match(q, r.name)).sort((a, b) => a.name.localeCompare(b.name));
  const ok = !!edit && !!edit.name?.trim() && (edit.yieldCount || 0) > 0;
  const live = edit ? ws.book.recipe({ id: edit.id || '__new', name: '', yieldCount: edit.yieldCount || 1, minutes: edit.minutes, lines: edit.lines || [] }) : null;
  return (
    <section>
      <SectionHead title={t('biz.nav.recipes', 'Recipes')} lead={t('biz.rec.lead', 'Your recipes with real quantities. Each one knows its cost, line by line, and its working time.')}>
        <Search value={q} onChange={setQ} />
        <button type="button" className="bz-btn bz-btn--primary" onClick={() => setEdit({ lines: [], yieldCount: 1 })}><i className="isax isax-add" /> {t('biz.rec.add', 'Add a recipe')}</button>
      </SectionHead>
      {ws.items.ingredient.length === 0 && <p className="bz-hint"><i className="isax isax-info-circle" /> {t('biz.needPantry', 'Add your ingredients in the pantry first.')} <button type="button" onClick={() => go('pantry')}>{t('biz.nav.pantry', 'Pantry')}</button></p>}
      {ws.items.recipe.length === 0
        ? <Empty icon="isax-book-1" title={t('biz.rec.emptyT', 'No recipe yet')} text={t('biz.rec.emptyP', 'Write a recipe once with its quantities: its cost updates by itself when a price changes.')} />
        : (
          <div className="bz-cards">
            {list.map((r) => {
              const c = ws.book.recipe(r);
              const n = r.yieldCount || 1;
              return (
                <button type="button" className="bz-item" key={r.id} onClick={() => setEdit({ ...r, lines: [...(r.lines || [])] })}>
                  <b>{r.name}</b>
                  <span dir="ltr">{fmt.money(c.materials)} · {fmt.minutes(c.minutes)}</span>
                  <em>{n} {r.yieldLabel || t('biz.rec.portions', 'portions')} · <bdi dir="ltr">{fmt.money(c.materials / n)}</bdi></em>
                </button>
              );
            })}
          </div>
        )}
      {edit && live && (
        <Sheet wide title={edit.id ? edit.name || '' : t('biz.rec.add', 'Add a recipe')} onClose={() => setEdit(null)} canSave={ok} saving={ws.saving}
          onSave={async () => { if (!ok) return; await ws.save('recipe', { ...edit, lines: (edit.lines || []).filter((l) => l.refId) }); setEdit(null); }}
          onDelete={edit.id ? async () => { await ws.remove('recipe', edit.id!); setEdit(null); } : undefined}
          aside={<CostAside fmt={fmt} materials={live.materials} minutes={live.minutes} per={t('biz.rec.perPortion', 'Per portion')}
            perValue={live.materials / (edit.yieldCount || 1)} missing={live.missing.length} loops={live.loops.length} />}>
          <TextField label={t('biz.name', 'Name')} value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} autoFocus={!edit.id} />
          <div className="bz-row">
            <NumField label={t('biz.rec.yield', 'It makes')} value={edit.yieldCount} onChange={(v) => setEdit({ ...edit, yieldCount: v })} />
            <TextField label={t('biz.rec.yieldLabel', 'Of what')} value={edit.yieldLabel} placeholder={t('biz.rec.yieldPh', 'portions, pieces, cake…')} onChange={(v) => setEdit({ ...edit, yieldLabel: v })} />
            <NumField label={t('biz.minutes', 'Working time')} suffix="min" value={edit.minutes} onChange={(v) => setEdit({ ...edit, minutes: v })}
              help={t('biz.rec.minutesHelp', 'Your hands-on time, without the bases (they bring their own).')} />
          </div>
          <span className="bz-label">{t('biz.lines.title', 'What goes in')}</span>
          <LinesEditor book={ws.book} lines={edit.lines || []} onChange={(l) => setEdit({ ...edit, lines: l })} fmt={fmt} />
        </Sheet>
      )}
    </section>
  );
};

/* ═════════ Products ═════════ */
export const ProductSheet: React.FC<{ ws: Workspace; fmt: Fmt; edit: Partial<Product>; setEdit: (p: Partial<Product> | null) => void }> = ({ ws, fmt, edit, setEdit }) => {
  const { t } = useTranslation();
  const ok = !!edit.name?.trim();
  const c = ws.book.product({ id: edit.id || '__new', name: edit.name || '', ...edit } as Product);
  const recipes = ws.items.recipe.slice().sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Sheet wide title={edit.id ? edit.name || '' : t('biz.prod.add', 'Add a product')} onClose={() => setEdit(null)} canSave={ok} saving={ws.saving}
      onSave={async () => { if (!ok) return; await ws.save('product', edit); setEdit(null); }}
      onDelete={edit.id ? async () => { await ws.remove('product', edit.id!); setEdit(null); } : undefined}
      aside={<PriceCard fmt={fmt} c={c} onUse={() => setEdit({ ...edit, price: c.suggested })} marginTarget={ws.settings.marginPct || 0} />}>
      <TextField label={t('biz.name', 'Name')} value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} autoFocus={!edit.id} placeholder={t('biz.prod.namePh', 'Lemon tart 8 people')} />
      <div className="bz-row">
        <SelectField label={t('biz.prod.recipe', 'Recipe')} value={edit.recipeId} placeholder={t('biz.prod.noRecipe', 'No recipe')} onChange={(v) => setEdit({ ...edit, recipeId: v || undefined })}
          options={recipes.map((r) => ({ value: r.id, label: r.name }))} />
        <NumField label={t('biz.prod.recipeQty', 'Recipes per product')} value={edit.recipeQty ?? 1} onChange={(v) => setEdit({ ...edit, recipeQty: v })}
          help={t('biz.prod.recipeQtyHelp', '0.5 = half a recipe, 2 = a double recipe.')} />
      </div>
      <div className="bz-row">
        <NumField label={t('biz.prod.packaging', 'Packaging')} suffix={fmt.cur} value={edit.packaging} onChange={(v) => setEdit({ ...edit, packaging: v })} help={t('biz.prod.packagingHelp', 'Box, board, ribbon, label.')} />
        <NumField label={t('biz.prod.extra', 'Other costs')} suffix={fmt.cur} value={edit.extraCost} onChange={(v) => setEdit({ ...edit, extraCost: v })} help={t('biz.prod.extraHelp', 'Decorations bought, toppers, delivery share.')} />
        <NumField label={t('biz.prod.extraMinutes', 'Finishing time')} suffix="min" value={edit.extraMinutes} onChange={(v) => setEdit({ ...edit, extraMinutes: v })} />
      </div>
      <div className="bz-row">
        <NumField label={t('biz.prod.price', 'My selling price')} suffix={fmt.cur} value={edit.price} onChange={(v) => setEdit({ ...edit, price: v })} />
        <TextField label={t('biz.category', 'Category')} value={edit.category} onChange={(v) => setEdit({ ...edit, category: v })} />
      </div>
    </Sheet>
  );
};

export const PriceCard: React.FC<{ fmt: Fmt; c: ReturnType<Workspace['book']['product']>; onUse?: () => void; marginTarget: number }> = ({ fmt, c, onUse, marginTarget }) => {
  const { t } = useTranslation();
  const rows: [string, number][] = [
    [t('biz.cost.materials', 'Ingredients cost'), c.materials],
    [t('biz.cost.labour', 'Labour'), c.labour],
    [t('biz.cost.overhead', 'Overheads'), c.overhead],
    [t('biz.prod.packaging', 'Packaging'), c.packaging],
    [t('biz.prod.extra', 'Other costs'), c.extra],
  ];
  const tone = c.price <= 0 ? '' : c.profit < 0 ? 'bad' : c.marginReal * 100 + 0.05 < marginTarget ? 'warn' : 'good';
  return (
    <div className="bz-price">
      <ul>
        {rows.map(([l, v]) => <li key={l}><span>{l}</span><b dir="ltr">{fmt.money(v)}</b></li>)}
        <li className="bz-price__total"><span>{t('biz.cost.total', 'Full cost')}</span><b dir="ltr">{fmt.money(c.cost)}</b></li>
      </ul>
      <div className="bz-price__sug">
        <span>{t('biz.cost.suggested', 'Suggested price')}</span>
        <b dir="ltr">{fmt.money(c.suggested)}</b>
        <small>{t('biz.cost.suggestedHelp', 'Your target margin of {{m}} %, taxes and rounding included.', { m: marginTarget })}</small>
        {onUse && c.suggested > 0 && c.price !== c.suggested && <button type="button" className="bz-btn bz-btn--gold" onClick={onUse}>{t('biz.cost.use', 'Use this price')}</button>}
      </div>
      {c.price > 0 && (
        <div className={`bz-price__real bz-price__real--${tone}`}>
          <span>{t('biz.cost.profitAt', 'Profit at your price')}</span>
          <b dir="ltr">{fmt.money(c.profit)}</b>
          <small dir="ltr">{fmt.pct(c.marginReal)}</small>
        </div>
      )}
    </div>
  );
};

export const Products: React.FC<P> = ({ ws, fmt, go }) => {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Partial<Product> | null>(null);
  const list = useMemo(() => ws.items.product.filter((p) => match(q, p.name, p.category)).sort((a, b) => a.name.localeCompare(b.name)), [ws.items.product, q]);
  return (
    <section>
      <SectionHead title={t('biz.nav.products', 'My products')} lead={t('biz.prod.lead', 'What you sell: a recipe, its packaging and finishing, and your price.')}>
        <Search value={q} onChange={setQ} />
        <button type="button" className="bz-btn bz-btn--primary" onClick={() => setEdit({ recipeQty: 1 })}><i className="isax isax-add" /> {t('biz.prod.add', 'Add a product')}</button>
      </SectionHead>
      {ws.items.recipe.length === 0 && <p className="bz-hint"><i className="isax isax-info-circle" /> {t('biz.needRecipe', 'A product is built on a recipe: add one first.')} <button type="button" onClick={() => go('recipes')}>{t('biz.nav.recipes', 'Recipes')}</button></p>}
      {ws.items.product.length === 0
        ? <Empty icon="isax-cake" title={t('biz.prod.emptyT', 'No product yet')} text={t('biz.prod.emptyP', 'Turn a recipe into something you sell, and see straight away what it really costs you.')} />
        : (
          <div className="bz-cards">
            {list.map((p) => {
              const c = ws.book.product(p);
              const tone = !c.price ? '' : c.profit < 0 ? 'bad' : 'good';
              return (
                <button type="button" className="bz-item" key={p.id} onClick={() => setEdit({ ...p })}>
                  <b>{p.name}</b>
                  <span>{t('biz.cost.total', 'Full cost')} <bdi dir="ltr">{fmt.money(c.cost)}</bdi></span>
                  <em className={tone ? `is-${tone}` : ''}>{c.price ? <bdi dir="ltr">{fmt.money(c.price)} · {fmt.pct(c.marginReal)}</bdi> : t('biz.prod.noPrice', 'No price yet')}</em>
                </button>
              );
            })}
          </div>
        )}
      {edit && <ProductSheet ws={ws} fmt={fmt} edit={edit} setEdit={setEdit} />}
    </section>
  );
};
