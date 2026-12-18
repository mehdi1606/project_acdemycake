/** Loading and saving the member's private workspace (/api/v1/workspace). */
import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../services/api/axios.config';
import { extractApiError } from '../../services/api/error.utils';
import { parseDecimal } from '../tools/engine/gelatin';
import {
  Book, Customer, Expense, Ingredient, Plan, Preparation, Product, Quote, Recipe, Settings, ShoppingRow,
} from './engine/business';

export type Kind = 'ingredient' | 'preparation' | 'recipe' | 'product' | 'expense' | 'customer' | 'quote' | 'plan' | 'shopping';
export const KINDS: Kind[] = ['ingredient', 'preparation', 'recipe', 'product', 'expense', 'customer', 'quote', 'plan', 'shopping'];

export interface ShoppingList { id: string; name: string; date?: string; planId?: string; rows: (ShoppingRow & { checked?: boolean })[]; stockAdded?: boolean }

export interface Items {
  ingredient: Ingredient[];
  preparation: Preparation[];
  recipe: Recipe[];
  product: Product[];
  expense: Expense[];
  customer: Customer[];
  quote: Quote[];
  plan: Plan[];
  shopping: ShoppingList[];
}

const emptyItems = (): Items => ({ ingredient: [], preparation: [], recipe: [], product: [], expense: [], customer: [], quote: [], plan: [], shopping: [] });

export const DEFAULT_SETTINGS: Settings = { currency: 'MAD', labourRate: 0, overheadPct: 10, marginPct: 60, vatPct: 0, roundTo: 5, quoteValidityDays: 15, depositPct: 30 };

export const useWorkspace = (enabled: boolean) => {
  const [items, setItems] = useState<Items>(emptyItems);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!enabled) { setLoading(false); return; }
    setLoading(true);
    try {
      const res = await api.get<{ settings: Settings; items: Partial<Items> }>('/workspace');
      const d = res.data || ({} as any);
      setSettings({ ...DEFAULT_SETTINGS, ...(d.settings || {}) });
      setItems({ ...emptyItems(), ...(d.items || {}) } as Items);
      setError('');
    } catch (e) {
      setError(extractApiError(e, 'Could not load your workspace'));
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => { load(); }, [load]);

  /** Create (no id) or update an item; returns the saved item. */
  const save = useCallback(async <K extends Kind>(kind: K, item: any): Promise<any> => {
    setSaving(true);
    try {
      const res = item.id
        ? await api.put<any>(`/workspace/items/${item.id}`, item)
        : await api.post<any>(`/workspace/items/${kind}`, item);
      const saved = res.data;
      setItems((prev) => {
        const list = prev[kind] as any[];
        const i = list.findIndex((x) => x.id === saved.id);
        const next = i >= 0 ? list.map((x) => (x.id === saved.id ? saved : x)) : [...list, saved];
        return { ...prev, [kind]: next };
      });
      setError('');
      return saved;
    } catch (e) {
      const msg = extractApiError(e, 'Could not save');
      setError(msg);
      throw e;
    } finally {
      setSaving(false);
    }
  }, []);

  const remove = useCallback(async (kind: Kind, id: string) => {
    setSaving(true);
    try {
      await api.delete(`/workspace/items/${id}`);
      setItems((prev) => ({ ...prev, [kind]: (prev[kind] as any[]).filter((x) => x.id !== id) }));
    } catch (e) {
      setError(extractApiError(e, 'Could not delete'));
    } finally {
      setSaving(false);
    }
  }, []);

  const saveSettings = useCallback(async (s: Settings) => {
    setSaving(true);
    try {
      const res = await api.put<Settings>('/workspace/settings', s);
      setSettings({ ...DEFAULT_SETTINGS, ...(res.data || s) });
      setError('');
    } catch (e) {
      setError(extractApiError(e, 'Could not save'));
      throw e;
    } finally {
      setSaving(false);
    }
  }, []);

  const book = useMemo(() => new Book({
    ingredients: items.ingredient, preparations: items.preparation, recipes: items.recipe, products: items.product, settings,
  }), [items.ingredient, items.preparation, items.recipe, items.product, settings]);

  return { items, settings, book, loading, error, setError, saving, save, remove, saveSettings, reload: load };
};

export type Workspace = ReturnType<typeof useWorkspace>;

/** A number typed by the member (Arabic digits and decimal commas accepted); empty -> undefined. */
export const readNum = (s: string): number | undefined => {
  if (s === undefined || s === null || String(s).trim() === '') return undefined;
  const v = parseDecimal(String(s));
  return Number.isFinite(v) ? v : undefined;
};

/** Open or "coming soon", and whether this member pre-registered. */
export interface LaunchStatus { launched: boolean; preRegistered: boolean; preRegisteredCount?: number }
export const getLaunch = async (): Promise<LaunchStatus> => (await api.get<LaunchStatus>('/workspace/launch')).data;
export const setPreRegistered = async (on: boolean): Promise<LaunchStatus> =>
  (on ? await api.post<LaunchStatus>('/workspace/preregister') : await api.delete<LaunchStatus>('/workspace/preregister')).data;

export const today = () => new Date().toISOString().slice(0, 10);
