import { Book, unitCost, roundUp, monthlyExpenses, quoteTotals, planNeeds, shopping, breakEven, Data, Ingredient } from './business';

const flour: Ingredient = { id: 'flour', name: 'Flour', packSize: 1, packUnit: 'kg', packPrice: 10 };
const butter: Ingredient = { id: 'butter', name: 'Butter', packSize: 250, packUnit: 'g', packPrice: 25, stock: 100 };
const choc: Ingredient = { id: 'choc', name: 'Chocolate', packSize: 1, packUnit: 'kg', packPrice: 150 };
const cream: Ingredient = { id: 'cream', name: 'Cream', packSize: 1, packUnit: 'l', packPrice: 40 };
const strawb: Ingredient = { id: 'straw', name: 'Strawberries', packSize: 1, packUnit: 'kg', packPrice: 30, wastePct: 25 };
const eggs: Ingredient = { id: 'egg', name: 'Eggs', packSize: 30, packUnit: 'pc', packPrice: 45 };

const data = (): Data => ({
  ingredients: [flour, butter, choc, cream, strawb, eggs],
  preparations: [
    // ganache: 200 g choc + 200 ml cream = 400 g, 20 min
    { id: 'ganache', name: 'Ganache', yieldQty: 400, minutes: 20, lines: [
      { kind: 'ingredient', refId: 'choc', qty: 200 }, { kind: 'ingredient', refId: 'cream', qty: 200 }] },
    { id: 'loopA', name: 'A', yieldQty: 100, lines: [{ kind: 'preparation', refId: 'loopB', qty: 50 }] },
    { id: 'loopB', name: 'B', yieldQty: 100, lines: [{ kind: 'preparation', refId: 'loopA', qty: 50 }] },
  ],
  recipes: [
    { id: 'cake', name: 'Cake', yieldCount: 1, minutes: 60, lines: [
      { kind: 'ingredient', refId: 'flour', qty: 500 }, { kind: 'ingredient', refId: 'butter', qty: 250 },
      { kind: 'ingredient', refId: 'egg', qty: 6 }, { kind: 'preparation', refId: 'ganache', qty: 200 }] },
    { id: 'tart', name: 'Tart', yieldCount: 1, lines: [{ kind: 'ingredient', refId: 'straw', qty: 300 }] },
  ],
  products: [
    { id: 'p-cake', name: 'Cake box', recipeId: 'cake', recipeQty: 1, packaging: 15, extraMinutes: 30, price: 360 },
    { id: 'p-half', name: 'Half cake', recipeId: 'cake', recipeQty: 0.5, price: 100 },
    { id: 'p-ghost', name: 'Ghost', recipeId: 'nope', price: 50 },
  ],
  settings: { labourRate: 40, overheadPct: 10, marginPct: 50, vatPct: 0, roundTo: 5 },
});

describe('unit cost', () => {
  test('kg pack -> per gram', () => expect(unitCost(flour)).toBeCloseTo(0.01, 6));
  test('litre pack -> per ml', () => expect(unitCost(cream)).toBeCloseTo(0.04, 6));
  test('pieces', () => expect(unitCost(eggs)).toBeCloseTo(1.5, 6));
  test('waste raises the usable cost', () => expect(unitCost(strawb)).toBeCloseTo(0.04, 6));
  test('empty pack costs 0', () => expect(unitCost({ ...flour, packSize: 0 })).toBe(0));
  test('negative price ignored', () => expect(unitCost({ ...flour, packPrice: -5 })).toBe(0));
});

describe('preparation and recipe', () => {
  const b = new Book(data());
  test('ganache cost 38, per gram 0.095', () => {
    const g = b.preparation(b.prep.get('ganache')!);
    expect(g.materials).toBeCloseTo(38, 6);
    expect(g.perUnit).toBeCloseTo(0.095, 6);
    expect(g.minutes).toBe(20);
  });
  test('cake materials: 5 + 25 + 9 + 19 = 58', () => expect(b.recipe(b.rec.get('cake')!).materials).toBeCloseTo(58, 6));
  test('cake minutes include half the ganache time', () => expect(b.recipe(b.rec.get('cake')!).minutes).toBeCloseTo(70, 6));
  test('needs go through the preparation', () => {
    const r = b.recipe(b.rec.get('cake')!);
    expect(r.needs.choc).toBeCloseTo(100, 6);
    expect(r.needs.cream).toBeCloseTo(100, 6);
    expect(r.needs.flour).toBeCloseTo(500, 6);
  });
  test('waste: 300 g strawberries used -> 400 g bought', () => expect(b.recipe(b.rec.get('tart')!).needs.straw).toBeCloseTo(400, 6));
  test('half recipe halves everything', () => expect(b.recipe(b.rec.get('cake')!, 0.5).materials).toBeCloseTo(29, 6));
  test('a loop between preparations is cut, not infinite', () => {
    const r = b.preparation(b.prep.get('loopA')!);
    expect(r.loops.length).toBeGreaterThan(0);
    expect(r.materials).toBe(0);
  });
});

describe('product price', () => {
  const b = new Book(data());
  const c = b.product(b.prod.get('p-cake')!);
  test('minutes 70 + 30', () => expect(c.minutes).toBeCloseTo(100, 6));
  test('labour 100 min at 40/h', () => expect(c.labour).toBeCloseTo(66.6667, 3));
  test('overhead 10 % of materials + labour', () => expect(c.overhead).toBeCloseTo(12.46667, 4));
  test('total cost', () => expect(c.cost).toBeCloseTo(58 + 66.66667 + 12.46667 + 15, 4));
  test('suggested price at 50 % margin, rounded up to 5', () => expect(c.suggested).toBe(305));
  test('profit at 360', () => expect(c.profit).toBeCloseTo(360 - 152.13333, 4));
  test('real margin', () => expect(c.marginReal).toBeCloseTo((360 - 152.13333) / 360, 4));
  test('missing recipe is reported', () => expect(b.product(b.prod.get('p-ghost')!).missing[0]).toBe('nope'));
  test('VAT is taken out of the price before profit', () => {
    const d = data(); d.settings.vatPct = 20;
    const p = new Book(d).product(d.products[0]);
    expect(p.net).toBeCloseTo(300, 6);
    expect(p.suggested).toBe(roundUp(152.13333 * 2 * 1.2, 5));
  });
});

describe('business totals', () => {
  test('monthly expenses', () => expect(monthlyExpenses([
    { id: '1', name: 'Rent', amount: 1200, frequency: 'month' },
    { id: '2', name: 'Insurance', amount: 1200, frequency: 'year' },
    { id: '3', name: 'Gas', amount: 30, frequency: 'week' }])).toBeCloseTo(1200 + 100 + 130, 6));
  test('break-even rounds up', () => expect(breakEven(1000, 300)).toBe(4));
  test('no profit -> no break-even', () => expect(breakEven(1000, 0)).toBeNull());
  test('quote totals', () => {
    const t = quoteTotals({ id: 'q', lines: [{ qty: 2, unitPrice: 300 }, { qty: 10, unitPrice: 12 }], discountPct: 10, delivery: 50, depositPct: 30 });
    expect(t.sub).toBe(720); expect(t.discount).toBeCloseTo(72, 6); expect(t.total).toBeCloseTo(698, 6);
    expect(t.deposit).toBeCloseTo(209.4, 6); expect(t.rest).toBeCloseTo(488.6, 6);
  });
});

describe('planning and shopping', () => {
  const b = new Book(data());
  const plan = planNeeds(b, [{ productId: 'p-cake', qty: 3 }, { productId: 'p-half', qty: 2 }]);
  test('recipes to make: 3 + 1', () => expect(plan.recipes.cake).toBeCloseTo(4, 6));
  test('butter needed 1000 g', () => expect(plan.needs.butter).toBeCloseTo(1000, 6));
  test('revenue', () => expect(plan.revenue).toBe(1280));
  const rows = shopping(b, plan.needs);
  const butterRow = rows.find((r) => r.ingredientId === 'butter')!;
  test('stock is taken off', () => expect(butterRow.toBuy).toBeCloseTo(900, 6));
  test('whole packs: 900 g in 250 g packs -> 4', () => expect(butterRow.packs).toBe(4));
  test('pack cost', () => expect(butterRow.cost).toBe(100));
  test('eggs 24 -> 1 tray of 30', () => expect(rows.find((r) => r.ingredientId === 'egg')!.packs).toBe(1));
  test('without stock', () => expect(shopping(b, plan.needs, false).find((r) => r.ingredientId === 'butter')!.packs).toBe(4));
  test('exact pack size does not round up', () => expect(shopping(b, { flour: 2000 })[0].packs).toBe(2));
});
