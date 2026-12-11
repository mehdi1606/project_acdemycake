/**
 * Recipe Scaling Calculator — the engine.
 *
 * Pure functions, no network: a scale factor from one of four questions (multiply, servings,
 * mould, "the ingredient I have"), then every quantity times that factor, rounded the way a
 * pastry chef would weigh it. Also reads a recipe pasted as text ("250 g flour", "Farine : 250g").
 */
import { CakeDimensions, CakeSettings, CakeShape, DEFAULT_SETTINGS, cakeArea } from './cakeServings';

export type Unit = 'g' | 'kg' | 'ml' | 'cl' | 'l' | 'egg' | 'pcs' | 'tsp' | 'tbsp' | 'pinch';
export const UNITS: Unit[] = ['g', 'kg', 'ml', 'cl', 'l', 'egg', 'pcs', 'tsp', 'tbsp', 'pinch'];

export interface Ingredient {
  id: number;
  name: string;
  /** As typed; may be empty while editing. */
  qty: string;
  unit: Unit;
}

export type ScaleMode = 'multiply' | 'servings' | 'mould' | 'ingredient';

/** Whole egg without its shell, in grams: used to turn half eggs into something you can weigh. */
export const EGG_GRAMS = 50;

/** Below ×0.5 or above ×3 the page reminds that baking time and oven do not scale like the batter. */
export const FACTOR_NOTE = { low: 0.5, high: 3 };
export const FACTOR_LIMITS = { min: 0.05, max: 50 };

/** "1,5", "1.5", "1/2", "½", "١٫٥" → number (NaN when it is not a quantity). */
export function parseQty(text: string): number {
  const t = toLatinDigits(text).trim().replace(/\s+/g, ' ');
  if (!t) return NaN;
  const frac: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
  // "1 ½" or "1½"
  const mixedU = t.match(/^(\d+)\s?([½¼¾⅓⅔])$/);
  if (mixedU) return Number(mixedU[1]) + frac[mixedU[2]];
  if (frac[t] !== undefined) return frac[t];
  // "1 1/2"
  const mixed = t.match(/^(\d+) (\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3] || 1);
  const f = t.match(/^(\d+)\/(\d+)$/);
  if (f) return Number(f[2]) ? Number(f[1]) / Number(f[2]) : NaN;
  const n = t.replace(',', '.').replace('٫', '.');
  return /^\d*\.?\d+$/.test(n) ? Number(n) : NaN;
}

export function toLatinDigits(s: string): string {
  return s
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
}

// ── scale factors ─────────────────────────────────────────────────────────────

export const clampFactor = (f: number) =>
  Number.isFinite(f) && f > 0 ? Math.min(FACTOR_LIMITS.max, Math.max(FACTOR_LIMITS.min, f)) : 1;

export const factorFromServings = (from: number, to: number) => (from > 0 && to > 0 ? to / from : 1);

/** Batter needed scales with the mould's volume: top area × height. */
export function factorFromMould(
  fromShape: CakeShape, from: CakeDimensions, toShape: CakeShape, to: CakeDimensions, s: CakeSettings = DEFAULT_SETTINGS,
): number {
  const a = cakeArea(fromShape, from, s) * from.height;
  const b = cakeArea(toShape, to, s) * to.height;
  return a > 0 && b > 0 ? b / a : 1;
}

export const factorFromIngredient = (recipeQty: number, have: number) =>
  recipeQty > 0 && have > 0 ? have / recipeQty : 1;

// ── amounts ───────────────────────────────────────────────────────────────────

export interface Amount {
  /** Display text, Latin digits ("1.25", "2½", "380"). */
  text: string;
  /** The unit after switching g → kg or ml → l for big amounts. */
  unit: Unit;
  /** For eggs that are not whole: the weight to use, in grams of beaten egg. */
  eggGrams?: number;
}

const trim = (n: number, decimals: number) => String(Number(n.toFixed(decimals)));

function spoonText(n: number): string {
  const q = Math.round(n * 4) / 4; // nearest quarter spoon
  const whole = Math.floor(q);
  const rest = q - whole;
  const sym = rest === 0.25 ? '¼' : rest === 0.5 ? '½' : rest === 0.75 ? '¾' : '';
  if (!whole && !sym) return '¼'; // never show 0 for a pinch of something
  return `${whole || ''}${sym}` || '0';
}

/** A quantity rounded for the kitchen: grams to the gram, small amounts to 0.1, spoons to ¼. */
export function formatAmount(qty: number, unit: Unit): Amount {
  if (!Number.isFinite(qty) || qty <= 0) return { text: '0', unit };
  switch (unit) {
    case 'g':
    case 'ml': {
      if (qty >= 1000) return { text: trim(qty / 1000, 2), unit: unit === 'g' ? 'kg' : 'l' };
      return { text: qty < 10 ? trim(qty, 1) : String(Math.round(qty)), unit };
    }
    case 'kg':
    case 'l':
      if (qty < 1) return formatAmount(qty * 1000, unit === 'kg' ? 'g' : 'ml');
      return { text: trim(qty, 2), unit };
    case 'cl':
      return { text: qty < 10 ? trim(qty, 1) : String(Math.round(qty)), unit };
    case 'egg': {
      const half = Math.round(qty * 2) / 2;
      const whole = Math.abs(qty - Math.round(qty)) < 0.08;
      return {
        text: whole ? String(Math.max(1, Math.round(qty))) : `${Math.floor(half) || ''}${half % 1 ? '½' : ''}` || '½',
        unit,
        eggGrams: whole ? undefined : Math.round(qty * EGG_GRAMS),
      };
    }
    case 'pcs': {
      const half = Math.round(qty * 2) / 2 || 0.5;
      return { text: `${Math.floor(half) || ''}${half % 1 ? '½' : ''}` || '½', unit };
    }
    case 'tsp':
    case 'tbsp':
      return { text: spoonText(qty), unit };
    case 'pinch':
      return { text: String(Math.max(1, Math.round(qty))), unit };
    default:
      return { text: trim(qty, 2), unit };
  }
}

// ── pasted recipes ────────────────────────────────────────────────────────────

const UNIT_ALIASES: [RegExp, Unit][] = [
  [/^(kg|kgs|kilo|kilos|كلغ|كغ|كيلو)$/i, 'kg'],
  [/^(g|gr|grs|gramm?e?s?|grams?|غ|غرام|غرامات|ج)$/i, 'g'],
  [/^(ml|millilitres?|milliliters?|مل)$/i, 'ml'],
  [/^(cl|centilitres?|سل)$/i, 'cl'],
  [/^(l|litres?|liters?|لتر|ل)$/i, 'l'],
  [/^(tsp|teaspoons?|cac|c\.?à\.?c\.?|c\.?a\.?c\.?|cc)$/i, 'tsp'],
  [/^(tbsp|tablespoons?|cas|c\.?à\.?s\.?|c\.?a\.?s\.?|cs)$/i, 'tbsp'],
  [/^(pinch(es)?|pinc[ée]es?|رشة|رشات)$/i, 'pinch'],
  [/^(pcs?|pi[eè]ces?|pieces?|حبة|حبات)$/i, 'pcs'],
  [/^(eggs?|[œo]e?ufs?|بيض|بيضة|بيضات)$/i, 'egg'],
];
const ARABIC_SPOONS: [RegExp, Unit][] = [
  [/^ملعقة صغيرة|^ملاعق صغيرة|^م\.?ص\.?/, 'tsp'],
  [/^ملعقة كبيرة|^ملاعق كبيرة|^م\.?ك\.?/, 'tbsp'],
];
const EGG_NAME = /^(eggs?|whole eggs?|[œo]e?ufs?( entiers?)?|بيض|بيضة|بيضات)$/i;
// fractions first, so "1/2" is not read as "1"
const QTY = '(\\d+\\s\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:[.,]\\d+)?(?:\\s?[½¼¾⅓⅔])?|[½¼¾⅓⅔])';
/** Oven temperatures and times are steps, not ingredients. */
const NOT_AN_AMOUNT = /^\s*(°|º|degr|min|h\b|heures?|hours?|sec|درجة|دقيقة|دقائق|ساعة)/i;

function unitOf(word: string): Unit | null {
  const w = word.trim().replace(/[.:]$/, '');
  for (const [re, u] of UNIT_ALIASES) if (re.test(w)) return u;
  return null;
}

/** Splits "g flour" / "c.à.s de sucre" / "ملعقة صغيرة ملح" into a unit and the rest. */
function splitUnit(rest: string): { unit: Unit | null; name: string } {
  const r = rest.trim();
  for (const [re, u] of ARABIC_SPOONS) {
    const m = r.match(re);
    if (m) return { unit: u, name: r.slice(m[0].length) };
  }
  // "250g" leaves "g flour"; "250 g." ; "1 c.à.s de sucre"
  const m = r.match(/^(\S+)(?:\s+(?:de |d'|of )?)?(.*)$/i);
  if (m) {
    const u = unitOf(m[1]);
    if (u) return { unit: u, name: m[2] };
  }
  return { unit: null, name: r };
}

const cleanName = (s: string) => s.replace(/^[\s\-–—•*·:,()]+|[\s\-–—•*·:,()]+$/g, '').replace(/\s+/g, ' ');

/**
 * Reads one ingredient per line. Understands "250 g flour", "250g farine", "3 eggs",
 * "1/2 c.à.c de sel", "Farine : 250 g", "flour 250g", "سكر 120 غ". Lines without a quantity
 * (titles, steps) are skipped.
 */
export function parseRecipe(text: string): Omit<Ingredient, 'id'>[] {
  const out: Omit<Ingredient, 'id'>[] = [];
  for (const raw of toLatinDigits(text).split(/\r?\n/)) {
    // drop bullets and list numbers ("- ", "• ", "1. ", "2) "), never a quantity like "1.5"
    const line = raw.replace(/^\s*(?:[-–—•*·]+\s*|\d+[.)]\s+)/, '').trim();
    if (!line || line.length > 120) continue;
    let qty = NaN, unit: Unit | null = null, name = '';
    const lead = line.match(new RegExp(`^${QTY}\\s*(.*)$`));
    if (lead) {
      if (NOT_AN_AMOUNT.test(lead[2])) continue;
      qty = parseQty(lead[1]);
      const s = splitUnit(lead[2]);
      unit = s.unit; name = s.name;
    } else {
      const tail = line.match(new RegExp(`^(.*?)[\\s:=\\-–]+${QTY}\\s*(.*)$`));
      // a sentence ending in a number ("preheat the oven to 180") is a step
      if (tail && !unitOf(tail[3].split(/\s+/)[0] || '') && tail[1].trim().split(/\s+/).length > 3) continue;
      if (tail) {
        if (NOT_AN_AMOUNT.test(tail[3])) continue;
        qty = parseQty(tail[2]);
        const s = splitUnit(tail[3]);
        unit = s.unit; name = s.unit ? `${tail[1]} ${s.name}` : `${tail[1]} ${tail[3]}`;
      }
    }
    if (!Number.isFinite(qty) || qty <= 0) continue;
    name = cleanName(name);
    if (!unit && EGG_NAME.test(name)) unit = 'egg';
    // whole eggs only: yolks and whites are counted as pieces (they do not weigh 50 g)
    if (!unit) unit = /egg|œuf|oeuf|بيض/i.test(name) && !/yolk|white|jaune|blanc|صفار|بياض/i.test(name) ? 'egg' : 'pcs';
    out.push({ name, qty: String(Number(qty.toFixed(3))), unit });
  }
  return out;
}

/** Example recipe for the "try an example" button: a classic sponge for a 20 cm round mould. */
export const EXAMPLE_RECIPE: { key: string; qty: string; unit: Unit }[] = [
  { key: 'eggs', qty: '4', unit: 'egg' },
  { key: 'sugar', qty: '120', unit: 'g' },
  { key: 'flour', qty: '120', unit: 'g' },
  { key: 'butter', qty: '20', unit: 'g' },
  { key: 'vanilla', qty: '1', unit: 'tsp' },
  { key: 'salt', qty: '1', unit: 'pinch' },
];
/** The example is made for this mould. */
export const EXAMPLE_MOULD = { shape: 'round' as CakeShape, size: 20, height: 5 };
