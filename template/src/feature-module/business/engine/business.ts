/**
 * My Business engine: every cost, price and plan is computed here, from the member's own data.
 * Pure functions, no rounding of intermediate values (display rounds), unknown links cost 0 and
 * are reported in `missing`, loops between preparations are cut and reported.
 *
 *   Pantry ingredient ─┐
 *                      ├─> Preparation (base, e.g. ganache) ─┐
 *                      └────────────────────────────────────┴─> Recipe ─> Product ─> Price, Profit
 *   Product ─> Quotation ─> Production plan ─> Shopping list (needs minus stock, in packs)
 */

export type BaseUnit = 'g' | 'ml' | 'pc';
export type PackUnit = 'g' | 'kg' | 'ml' | 'l' | 'pc';

export interface Ingredient {
  id: string;
  name: string;
  packSize: number;      // e.g. 1 (kg)
  packUnit: PackUnit;    // e.g. 'kg'
  packPrice: number;     // price of one pack
  stock?: number;        // in base unit (g, ml, pc)
  wastePct?: number;     // trimming / loss, 0-90
  supplier?: string;
  category?: string;
}

export interface Line { kind: 'ingredient' | 'preparation'; refId: string; qty: number } // qty in g/ml/pc (preparations in g)

export interface Preparation { id: string; name: string; yieldQty: number; minutes?: number; lines: Line[] } // yield in g
export interface Recipe { id: string; name: string; yieldCount: number; yieldLabel?: string; minutes?: number; lines: Line[] }

export interface Product {
  id: string;
  name: string;
  recipeId?: string;
  recipeQty?: number;      // how many recipes one product uses (0.5, 1, 2...)
  packaging?: number;      // box, board, ribbon... per product
  extraCost?: number;      // decoration bought, delivery share...
  extraMinutes?: number;   // finishing / decoration time per product
  price?: number;          // the member's selling price (taxes included if VAT is set)
  category?: string;
}

export interface Settings {
  currency?: string;
  labourRate?: number;     // per hour
  overheadPct?: number;    // electricity, gas, rent share... as % of materials + labour
  marginPct?: number;      // target profit margin on the price before tax (0-95)
  vatPct?: number;
  roundTo?: number;        // round suggested prices up to this step (e.g. 5)
  businessName?: string;
  phone?: string;
  city?: string;
  quoteValidityDays?: number;
  depositPct?: number;
  quoteNote?: string;
}

export interface Expense { id: string; name: string; amount: number; frequency: 'month' | 'year' | 'week'; category?: string }
export interface Customer { id: string; name: string; phone?: string; email?: string; address?: string; notes?: string }

export interface QuoteLine { productId?: string; label?: string; qty: number; unitPrice: number }
export interface Quote {
  id: string;
  number?: string;
  customerId?: string;
  date?: string;
  eventDate?: string;
  status?: 'draft' | 'sent' | 'accepted' | 'refused';
  lines: QuoteLine[];
  discountPct?: number;
  delivery?: number;
  depositPct?: number;
  notes?: string;
}

export interface PlanLine { productId: string; qty: number }
export interface Plan { id: string; name: string; date?: string; quoteIds?: string[]; lines: PlanLine[] }

export interface Data {
  ingredients: Ingredient[];
  preparations: Preparation[];
  recipes: Recipe[];
  products: Product[];
  settings: Settings;
}

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : 0;
};
const pos = (v: unknown) => Math.max(0, num(v));
const pct = (v: unknown, max = 95) => Math.min(max, pos(v)) / 100;

export const baseUnit = (u: PackUnit): BaseUnit => (u === 'kg' || u === 'g' ? 'g' : u === 'l' || u === 'ml' ? 'ml' : 'pc');
export const toBase = (qty: number, u: PackUnit) => (u === 'kg' || u === 'l' ? qty * 1000 : qty);

/** Price of one g / ml / piece, waste included (buying 1 kg with 10 % waste gives 900 g usable). */
export const unitCost = (i: Ingredient): number => {
  const size = toBase(pos(i.packSize), i.packUnit);
  if (size <= 0) return 0;
  const usable = 1 - pct(i.wastePct, 90);
  return pos(i.packPrice) / size / usable;
};

export interface Breakdown {
  materials: number;
  minutes: number;
  /** ingredient id -> quantity in base unit, waste included (what has to be bought) */
  needs: Record<string, number>;
  missing: string[];
  loops: string[];
}

const empty = (): Breakdown => ({ materials: 0, minutes: 0, needs: {}, missing: [], loops: [] });

const index = <T extends { id: string }>(list: T[]) => {
  const m = new Map<string, T>();
  list.forEach((x) => m.set(x.id, x));
  return m;
};

export class Book {
  readonly ing: Map<string, Ingredient>;
  readonly prep: Map<string, Preparation>;
  readonly rec: Map<string, Recipe>;
  readonly prod: Map<string, Product>;
  readonly settings: Settings;

  constructor(d: Data) {
    this.ing = index(d.ingredients || []);
    this.prep = index(d.preparations || []);
    this.rec = index(d.recipes || []);
    this.prod = index(d.products || []);
    this.settings = d.settings || {};
  }

  /** Cost and needs of some lines, scaled by `factor`. */
  lines(lines: Line[], factor: number, out: Breakdown = empty(), path: string[] = []): Breakdown {
    for (const l of lines || []) {
      const q = pos(l.qty) * factor;
      if (q === 0) continue;
      if (l.kind === 'ingredient') {
        const i = this.ing.get(l.refId);
        if (!i) { out.missing.push(l.refId); continue; }
        out.materials += q * unitCost(i);
        const bought = q / (1 - pct(i.wastePct, 90));
        out.needs[i.id] = (out.needs[i.id] || 0) + bought;
      } else {
        const p = this.prep.get(l.refId);
        if (!p) { out.missing.push(l.refId); continue; }
        if (path.includes(p.id)) { out.loops.push(p.id); continue; }
        const y = pos(p.yieldQty);
        if (y <= 0) { out.missing.push(p.id); continue; }
        const f = q / y;
        out.minutes += pos(p.minutes) * f;
        this.lines(p.lines, f, out, [...path, p.id]);
      }
    }
    return out;
  }

  preparation(p: Preparation) {
    const b = this.lines(p.lines, 1, empty(), [p.id]);
    b.minutes += pos(p.minutes);
    const y = pos(p.yieldQty);
    return { ...b, perUnit: y > 0 ? b.materials / y : 0 };
  }

  recipe(r: Recipe, factor = 1) {
    const b = this.lines(r.lines, factor);
    b.minutes += pos(r.minutes) * factor;
    return b;
  }

  /** Full cost of one product and the price that reaches the target margin. */
  product(p: Product) {
    const s = this.settings;
    const r = p.recipeId ? this.rec.get(p.recipeId) : undefined;
    const qty = p.recipeQty === undefined || p.recipeQty === null ? 1 : pos(p.recipeQty);
    const b = r ? this.recipe(r, qty) : empty();
    if (p.recipeId && !r) b.missing.push(p.recipeId);
    const minutes = b.minutes + pos(p.extraMinutes);
    const materials = b.materials;
    const labour = (minutes / 60) * pos(s.labourRate);
    const overhead = (materials + labour) * pct(s.overheadPct, 300);
    const packaging = pos(p.packaging);
    const extra = pos(p.extraCost);
    const cost = materials + labour + overhead + packaging + extra;
    const vat = pct(s.vatPct, 100);
    const margin = pct(s.marginPct);
    const suggestedNet = margin < 1 ? cost / (1 - margin) : cost;
    const suggested = roundUp(suggestedNet * (1 + vat), pos(s.roundTo));
    const price = pos(p.price);
    const net = price / (1 + vat);
    const profit = price > 0 ? net - cost : 0;
    const marginReal = price > 0 && net > 0 ? profit / net : 0;
    return { materials, labour, overhead, packaging, extra, cost, minutes, suggested, price, net, profit,
      marginReal, needs: b.needs, missing: b.missing, loops: b.loops };
  }
}

export const roundUp = (v: number, step: number) => (step > 0 ? Math.ceil(v / step - 1e-9) * step : v);

/** Monthly amount of the fixed business expenses. */
export const monthlyExpenses = (list: Expense[]) =>
  (list || []).reduce((s, e) => s + pos(e.amount) * (e.frequency === 'year' ? 1 / 12 : e.frequency === 'week' ? 52 / 12 : 1), 0);

export const quoteTotals = (q: Quote) => {
  const sub = (q.lines || []).reduce((s, l) => s + pos(l.qty) * pos(l.unitPrice), 0);
  const discount = sub * pct(q.discountPct, 100);
  const delivery = pos(q.delivery);
  const total = sub - discount + delivery;
  const deposit = total * pct(q.depositPct, 100);
  return { sub, discount, delivery, total, deposit, rest: total - deposit };
};

/** Everything a production plan needs: ingredients (waste included), working time and cost. */
export const planNeeds = (book: Book, lines: PlanLine[]) => {
  const needs: Record<string, number> = {};
  let minutes = 0;
  let cost = 0;
  let revenue = 0;
  const missing: string[] = [];
  const recipes: Record<string, number> = {};
  for (const l of lines || []) {
    const p = book.prod.get(l.productId);
    const n = pos(l.qty);
    if (!p) { missing.push(l.productId); continue; }
    if (n === 0) continue;
    const c = book.product(p);
    minutes += c.minutes * n;
    cost += c.cost * n;
    revenue += c.price * n;
    missing.push(...c.missing);
    if (p.recipeId) recipes[p.recipeId] = (recipes[p.recipeId] || 0) + (p.recipeQty === undefined ? 1 : pos(p.recipeQty)) * n;
    Object.entries(c.needs).forEach(([id, q]) => { needs[id] = (needs[id] || 0) + q * n; });
  }
  return { needs, minutes, cost, revenue, recipes, missing };
};

export interface ShoppingRow { ingredientId: string; name: string; unit: BaseUnit; need: number; stock: number; toBuy: number; packs: number; cost: number; supplier?: string }

/** What to buy: needs minus stock, in whole packs. */
export const shopping = (book: Book, needs: Record<string, number>, useStock = true): ShoppingRow[] => {
  const rows: ShoppingRow[] = [];
  Object.entries(needs).forEach(([id, need]) => {
    const i = book.ing.get(id);
    if (!i) return;
    const stock = useStock ? pos(i.stock) : 0;
    const toBuy = Math.max(0, need - stock);
    const size = toBase(pos(i.packSize), i.packUnit);
    const packs = toBuy > 0 && size > 0 ? Math.ceil(toBuy / size - 1e-9) : 0;
    rows.push({ ingredientId: id, name: i.name, unit: baseUnit(i.packUnit), need, stock, toBuy, packs,
      cost: packs * pos(i.packPrice), supplier: i.supplier });
  });
  return rows.sort((a, b) => (a.supplier || '').localeCompare(b.supplier || '') || a.name.localeCompare(b.name));
};

/** Units to sell each month to pay the fixed expenses, with the average profit per unit. */
export const breakEven = (monthly: number, avgProfit: number) => (avgProfit > 0 ? Math.ceil(monthly / avgProfit - 1e-9) : null);

/** Display a quantity in a readable unit: 1500 g -> 1.5 kg. */
export const fmtQty = (q: number, u: BaseUnit) => {
  if (u === 'g' && q >= 1000) return { v: q / 1000, u: 'kg' };
  if (u === 'ml' && q >= 1000) return { v: q / 1000, u: 'l' };
  return { v: q, u };
};
