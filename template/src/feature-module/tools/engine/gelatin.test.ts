import { convertGelatin, formatGrams, GelatinError, GelatinInput, parseDecimal } from './gelatin';

const powder = (q: number, from: number, to: number): GelatinInput => ({
  sourceQuantity: q, sourceType: 'POWDER', sourceBloom: from, targetType: 'POWDER', targetBloom: to,
});
const dry = (i: GelatinInput) => formatGrams(convertGelatin(i).targetDryWeight);

describe('Bloom conversion (spec table)', () => {
  test.each([
    [200, 200, '10.00'], [200, 160, '11.18'], [160, 200, '8.94'],
    [200, 250, '8.94'], [250, 200, '11.18'], [200, 300, '8.16'],
  ])('10 g %i Bloom → %i Bloom = %s g', (from, to, expected) => {
    expect(dry(powder(10, from, to))).toBe(expected);
  });

  test('70 g gelatin mass at 1:6, same Bloom → 10.00 g dry', () => {
    expect(dry({ sourceQuantity: 70, sourceType: 'GELATIN_MASS', sourceHydrationRatio: 6, sourceBloom: 200, targetType: 'POWDER', targetBloom: 200 })).toBe('10.00');
  });

  test('5 sheets of 2 g, same Bloom → 10.00 g dry', () => {
    expect(dry({ sourceQuantity: 5, sourceType: 'SHEETS', sourceUnit: 'SHEET_COUNT', sourceSheetWeight: 2, sourceBloom: 200, targetType: 'POWDER', targetBloom: 200 })).toBe('10.00');
  });
});

describe('hydration and sheets', () => {
  test('10 g powder at 1:6 → 60 g water, 70 g mass', () => {
    const r = convertGelatin({ ...powder(10, 200, 200), targetHydrationRatio: 6 });
    expect(formatGrams(r.hydrationWater!)).toBe('60.00');
    expect(formatGrams(r.gelatinMass!)).toBe('70.00');
  });

  test('10 g powder at 1:5 → 50 g water, 60 g mass', () => {
    const r = convertGelatin({ ...powder(10, 200, 200), targetHydrationRatio: 5 });
    expect(formatGrams(r.hydrationWater!)).toBe('50.00');
    expect(formatGrams(r.gelatinMass!)).toBe('60.00');
  });

  test('default ratio is 1:6', () => {
    expect(convertGelatin(powder(10, 200, 200)).hydrationWater).toBe(60);
  });

  test('10 g into 2 g sheets → 5 sheets, no water or mass', () => {
    const r = convertGelatin({ sourceQuantity: 10, sourceType: 'POWDER', sourceBloom: 200, targetType: 'SHEETS', targetBloom: 200, targetSheetWeight: 2 });
    expect(r.sheetCount).toBe(5);
    expect(r.hydrationWater).toBeNull();
    expect(r.gelatinMass).toBeNull();
  });

  test('sheets without a weight → dry grams only, no count', () => {
    const r = convertGelatin({ sourceQuantity: 10, sourceType: 'POWDER', sourceBloom: 200, targetType: 'SHEETS', targetBloom: 160 });
    expect(r.sheetCount).toBeNull();
    expect(formatGrams(r.targetDryWeight)).toBe('11.18');
  });

  test('sheet count is not rounded to a whole sheet', () => {
    const r = convertGelatin({ sourceQuantity: 10, sourceType: 'POWDER', sourceBloom: 200, targetType: 'SHEETS', targetBloom: 160, targetSheetWeight: 2.5 });
    expect(formatGrams(r.sheetCount!)).toBe('4.47');
  });

  test('water difference from a known gelatin mass', () => {
    // 70 g mass at 1:6 (60 g water) → same Bloom powder at 1:5 (50 g water): 10 g less water
    const r = convertGelatin({ sourceQuantity: 70, sourceType: 'GELATIN_MASS', sourceHydrationRatio: 6, sourceBloom: 200, targetType: 'POWDER', targetBloom: 200, targetHydrationRatio: 5 });
    expect(formatGrams(r.waterDifference!)).toBe('-10.00');
  });

  test('no water difference when the recipe water is unknown', () => {
    expect(convertGelatin(powder(10, 200, 160)).waterDifference).toBeNull();
  });
});

describe('reverse conversion', () => {
  test.each([[200, 160], [160, 250], [80, 300], [125, 230]])('%i → %i → back returns the original', (a, b) => {
    const there = convertGelatin(powder(10, a, b)).targetDryWeight;
    const back = convertGelatin(powder(there, b, a)).targetDryWeight;
    expect(back).toBeCloseTo(10, 10);
  });
});

describe('invalid input never yields NaN, Infinity or negatives', () => {
  const bad: Array<[string, Partial<GelatinInput>]> = [
    ['zero quantity', { sourceQuantity: 0 }],
    ['negative quantity', { sourceQuantity: -5 }],
    ['NaN quantity', { sourceQuantity: NaN }],
    ['infinite quantity', { sourceQuantity: Infinity }],
    ['zero source Bloom', { sourceBloom: 0 }],
    ['negative target Bloom', { targetBloom: -200 }],
    ['infinite Bloom', { targetBloom: Infinity }],
    ['mass without ratio', { sourceType: 'GELATIN_MASS' }],
    ['sheet count without weight', { sourceType: 'SHEETS', sourceUnit: 'SHEET_COUNT' }],
    ['sheet count on powder', { sourceUnit: 'SHEET_COUNT', sourceSheetWeight: 2 }],
    ['zero target sheet weight', { targetType: 'SHEETS', targetSheetWeight: 0 }],
    ['zero hydration ratio', { targetHydrationRatio: 0 }],
    ['unknown source type', { sourceType: 'LIQUID' as never }],
    ['unknown target type', { targetType: 'GELATIN_MASS' as never }],
  ];
  test.each(bad)('%s throws', (_, patch) => {
    expect(() => convertGelatin({ ...powder(10, 200, 200), ...patch })).toThrow(GelatinError);
  });

  test('huge values that overflow are refused', () => {
    expect(() => convertGelatin(powder(1e308, 300, 1e-300))).toThrow(GelatinError);
  });

  test('every valid result is finite and positive', () => {
    for (const a of [80, 150, 200, 300]) for (const b of [80, 150, 200, 300]) {
      const r = convertGelatin({ ...powder(3.7, a, b), targetHydrationRatio: 7 });
      for (const v of Object.values(r)) if (v !== null) { expect(Number.isFinite(v)).toBe(true); }
      expect(r.targetDryWeight).toBeGreaterThan(0);
    }
  });
});

describe('decimal input in every language', () => {
  test.each([['2.5', 2.5], ['2,5', 2.5], ['٢٫٥', 2.5], ['١٠', 10], [' 10 ', 10], ['.5', 0.5]])('%s → %f', (s, n) => {
    expect(parseDecimal(s)).toBe(n);
  });
  test.each(['', 'abc', '-3', '1e5', '2..5', 'Infinity'])('%s is rejected', (s) => {
    expect(Number.isNaN(parseDecimal(s))).toBe(true);
  });
});
