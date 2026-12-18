/**
 * Gelatin Converter engine | محوّل الجيلاتين.
 *
 * Every quantity is turned into DRY gelatin grams first, then converted between Bloom
 * strengths with the culinary square-root approximation:
 *
 *   targetDry = sourceDry × √(sourceBloom / targetBloom)
 *
 * Pure functions, no rounding inside: round only when displaying (formatGrams).
 */

export type SourceType = 'POWDER' | 'SHEETS' | 'GELATIN_MASS';
export type TargetType = 'POWDER' | 'SHEETS';
export type SourceUnit = 'GRAMS' | 'SHEET_COUNT';

export interface GelatinInput {
  sourceQuantity: number;
  sourceType: SourceType;
  sourceUnit?: SourceUnit;
  sourceBloom: number;
  /** grams per sheet, needed with SHEET_COUNT */
  sourceSheetWeight?: number | null;
  /** grams of water per gram of dry gelatin, needed with GELATIN_MASS */
  sourceHydrationRatio?: number | null;
  targetType: TargetType;
  targetBloom: number;
  /** grams per sheet; without it no sheet count is given */
  targetSheetWeight?: number | null;
  /** grams of water per gram of dry gelatin (powder); SARALÖWE default 6 */
  targetHydrationRatio?: number;
}

export interface GelatinResult {
  sourceDryWeight: number;
  targetDryWeight: number;
  hydrationWater: number | null;
  gelatinMass: number | null;
  sheetCount: number | null;
  /** new hydration water − the recipe's hydration water (only when it is known) */
  waterDifference: number | null;
}

/** Error codes, translated by the page (tools.gelatin.err.<code>). */
export type GelatinErrorCode =
  | 'quantity' | 'bloom' | 'sourceType' | 'targetType' | 'unit' | 'sheetCountNeedsSheets'
  | 'sourceSheetWeight' | 'targetSheetWeight' | 'sourceRatio' | 'targetRatio' | 'range';

export class GelatinError extends Error {
  code: GelatinErrorCode;
  constructor(code: GelatinErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'GelatinError';
  }
}

export const BLOOMS = [80, 100, 120, 125, 130, 140, 150, 160, 170, 180, 190, 200, 210, 220, 230, 240, 250, 260, 270, 280, 300];
export const DEFAULT_RATIO = 6;
export const RATIOS = [5, 6, 7];

/** Indicative grades only: the packaging always wins. */
export const SHEET_GRADES = [
  { key: 'bronze', bloom: '125–155', bloomValue: 140, sheet: 3.3 },
  { key: 'silver', bloom: '160', bloomValue: 160, sheet: 2.5 },
  { key: 'gold', bloom: '190–220', bloomValue: 200, sheet: 2 },
  { key: 'platinum', bloom: '235–265', bloomValue: 250, sheet: 1.7 },
] as const;

export const isPositive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

export function convertGelatin(input: GelatinInput): GelatinResult {
  const {
    sourceQuantity, sourceType, sourceUnit = 'GRAMS', sourceBloom, sourceSheetWeight, sourceHydrationRatio,
    targetType, targetBloom, targetSheetWeight, targetHydrationRatio = DEFAULT_RATIO,
  } = input;

  if (!isPositive(sourceQuantity)) throw new GelatinError('quantity', 'Invalid gelatin quantity');
  if (!isPositive(sourceBloom) || !isPositive(targetBloom)) throw new GelatinError('bloom', 'Invalid Bloom strength');
  if (!['POWDER', 'SHEETS', 'GELATIN_MASS'].includes(sourceType)) throw new GelatinError('sourceType', 'Invalid source gelatin type');
  if (!['POWDER', 'SHEETS'].includes(targetType)) throw new GelatinError('targetType', 'Invalid target gelatin type');
  if (!['GRAMS', 'SHEET_COUNT'].includes(sourceUnit)) throw new GelatinError('unit', 'Invalid source unit');
  if (sourceUnit === 'SHEET_COUNT' && sourceType !== 'SHEETS') throw new GelatinError('sheetCountNeedsSheets', 'Sheet count requires sheet gelatin');
  if (targetSheetWeight != null && !isPositive(targetSheetWeight)) throw new GelatinError('targetSheetWeight', 'Invalid target sheet weight');

  let sourceDryWeight: number;
  switch (sourceType) {
    case 'POWDER':
      sourceDryWeight = sourceQuantity;
      break;
    case 'SHEETS':
      if (sourceUnit === 'SHEET_COUNT') {
        if (!isPositive(sourceSheetWeight)) throw new GelatinError('sourceSheetWeight', 'Sheet weight is required');
        sourceDryWeight = sourceQuantity * sourceSheetWeight;
      } else {
        sourceDryWeight = sourceQuantity;
      }
      break;
    default: // GELATIN_MASS: never convert the hydrated mass itself
      if (!isPositive(sourceHydrationRatio)) throw new GelatinError('sourceRatio', 'Original hydration ratio is required');
      sourceDryWeight = sourceQuantity / (1 + sourceHydrationRatio);
  }

  const targetDryWeight = sourceDryWeight * Math.sqrt(sourceBloom / targetBloom);
  if (!isPositive(targetDryWeight)) throw new GelatinError('range', 'Calculation exceeds supported range');

  const result: GelatinResult = {
    sourceDryWeight, targetDryWeight, hydrationWater: null, gelatinMass: null, sheetCount: null, waterDifference: null,
  };

  if (targetType === 'POWDER') {
    if (!isPositive(targetHydrationRatio)) throw new GelatinError('targetRatio', 'Invalid hydration ratio');
    result.hydrationWater = targetDryWeight * targetHydrationRatio;
    result.gelatinMass = targetDryWeight + result.hydrationWater;
    if (sourceType === 'GELATIN_MASS') {
      result.waterDifference = result.hydrationWater - (sourceQuantity - sourceDryWeight);
    }
  }

  // Sheets are soaked in plenty of water: no exact water or mass for them.
  if (targetType === 'SHEETS' && isPositive(targetSheetWeight)) {
    result.sheetCount = targetDryWeight / targetSheetWeight;
  }

  if (Object.values(result).some((v) => v !== null && !Number.isFinite(v))) {
    throw new GelatinError('range', 'Calculation exceeds supported range');
  }
  return result;
}

/** Latin digits from Arabic-Indic / Persian ones. */
const toLatin = (s: string) => s
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

/**
 * A positive decimal typed in any of the site's languages: "2.5", "2,5", "٢٫٥".
 * NaN for anything else (empty, negative, zero is returned as 0 and rejected by the caller).
 */
export function parseDecimal(text: string | null | undefined): number {
  if (text == null) return NaN;
  const s = toLatin(String(text)).trim().replace(/[٫,]/g, '.').replace(/\s+/g, '');
  if (!/^\d+(\.\d+)?$|^\.\d+$/.test(s)) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Two decimals for display only (never fed back into a calculation). */
export const formatGrams = (v: number) => v.toFixed(2);

/** How much more (+) or less (−) gelatin than before, in %, for the strength hint. */
export const strengthChange = (sourceBloom: number, targetBloom: number) => (Math.sqrt(sourceBloom / targetBloom) - 1) * 100;
