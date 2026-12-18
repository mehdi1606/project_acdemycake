/**
 * An example workspace held in memory, for the "coming soon" trailer: the real modules
 * run on it, so visitors see exactly what they will get. Nothing is sent to the server.
 */
import { useMemo } from 'react';
import { Book, planNeeds, shopping, Settings } from './engine/business';
import { DEFAULT_SETTINGS, Items, Workspace } from './store';

type T = (k: string, d: string) => string;

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};

export const buildDemo = (t: T): { items: Items; settings: Settings } => {
  const settings: Settings = { ...DEFAULT_SETTINGS, labourRate: 40, businessName: t('biz.demo.shop', 'Sweet Atelier'), city: 'Tanger' };
  const dry = t('biz.ex.dry', 'Dry goods'), fresh = t('biz.ex.fresh', 'Fresh'), choco = t('biz.ex.choco', 'Chocolate');
  const items: Items = {
    ingredient: [
      { id: 'i-flour', name: t('biz.ex.flour', 'Flour T55'), packSize: 1, packUnit: 'kg', packPrice: 12, category: dry, supplier: 'Marjane' },
      { id: 'i-sugar', name: t('biz.ex.sugar', 'Caster sugar'), packSize: 1, packUnit: 'kg', packPrice: 11, category: dry, supplier: 'Marjane' },
      { id: 'i-butter', name: t('biz.ex.butter', 'Butter 82 %'), packSize: 1, packUnit: 'kg', packPrice: 120, category: fresh, stock: 500, supplier: 'Métro' },
      { id: 'i-eggs', name: t('biz.ex.eggs', 'Eggs'), packSize: 30, packUnit: 'pc', packPrice: 45, category: fresh, supplier: 'Métro' },
      { id: 'i-cream', name: t('biz.ex.cream', 'Cream 35 %'), packSize: 1, packUnit: 'l', packPrice: 48, category: fresh, supplier: 'Métro' },
      { id: 'i-choc', name: t('biz.ex.choc', 'Dark chocolate 64 %'), packSize: 1, packUnit: 'kg', packPrice: 190, category: choco, supplier: 'Pâtisserie Pro' },
    ] as any,
    preparation: [
      { id: 'p-ganache', name: t('biz.ex.ganache', 'Dark ganache'), yieldQty: 500, minutes: 15,
        lines: [{ kind: 'ingredient', refId: 'i-choc', qty: 250 }, { kind: 'ingredient', refId: 'i-cream', qty: 250 }] },
    ],
    recipe: [
      { id: 'r-cake', name: t('biz.ex.cake', 'Chocolate cake 20 cm'), yieldCount: 10, yieldLabel: t('biz.ex.slices', 'slices'), minutes: 45,
        lines: [{ kind: 'ingredient', refId: 'i-flour', qty: 250 }, { kind: 'ingredient', refId: 'i-sugar', qty: 220 },
          { kind: 'ingredient', refId: 'i-butter', qty: 200 }, { kind: 'ingredient', refId: 'i-eggs', qty: 4 },
          { kind: 'preparation', refId: 'p-ganache', qty: 350 }] },
    ],
    product: [
      { id: 'pr-cake', name: t('biz.ex.product', 'Chocolate cake 10 people'), recipeId: 'r-cake', recipeQty: 1, packaging: 18, extraMinutes: 20, price: 450 },
    ],
    expense: [
      { id: 'e-rent', name: t('biz.demo.rent', 'Workshop rent'), amount: 2500, frequency: 'month' },
      { id: 'e-gas', name: t('biz.demo.gas', 'Gas and electricity'), amount: 450, frequency: 'month' },
    ],
    customer: [
      { id: 'c-salma', name: 'Salma B.', phone: '06 00 00 00 00', address: 'Tanger' },
    ],
    quote: [
      { id: 'q-1', number: `${new Date().getFullYear()}-001`, customerId: 'c-salma', date: day(0), eventDate: day(6), status: 'accepted',
        lines: [{ productId: 'pr-cake', qty: 2, unitPrice: 450 }], depositPct: 30 },
    ],
    plan: [
      { id: 'pl-1', name: t('biz.demo.plan', 'Saturday orders'), date: day(5), quoteIds: ['q-1'], lines: [{ productId: 'pr-cake', qty: 2 }] },
    ],
    shopping: [],
  };
  const book = new Book({ ingredients: items.ingredient, preparations: items.preparation, recipes: items.recipe, products: items.product, settings });
  items.shopping = [{
    id: 's-1', name: t('biz.demo.plan', 'Saturday orders'), date: day(4), planId: 'pl-1',
    rows: shopping(book, planNeeds(book, items.plan[0].lines).needs).filter((r) => r.packs > 0).map((r, i) => ({ ...r, checked: i === 0 })),
  }];
  return { items, settings };
};

/** The same shape as useWorkspace, read-only and local. */
export const useDemoWorkspace = (t: T, lang: string): Workspace => {
  return useMemo(() => {
    const { items, settings } = buildDemo(t);
    const book = new Book({ ingredients: items.ingredient, preparations: items.preparation, recipes: items.recipe, products: items.product, settings });
    const noop = async (_k?: unknown, item?: any) => item;
    return {
      items, settings, book, loading: false, error: '', setError: () => {}, saving: false,
      save: noop as any, remove: async () => {}, saveSettings: async () => {}, reload: async () => {},
    } as Workspace;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]); // rebuilt in the new language when the member switches
};
