/**
 * The boutique basket: products the visitor picked, kept in this browser (no account needed)
 * until they check out once on /boutique/basket. Prices shown here are a reminder only:
 * the server prices every line again when the order is placed.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { all_routes } from '../router/all_routes';
import { SaleMode } from '../../services/api/boutique.service';

export interface BasketLine {
  key: string;            // product + option
  productId: string;
  name: string;
  option?: string;
  unitPrice: number;
  qty: number;
  image?: string;
  brandName: string;
  brandSlug?: string;
  mode: SaleMode;
}

const STORAGE = 'sl_boutique_basket';
const EVENT = 'sl-boutique-basket';
export const MAX_LINE_QTY = 20;
export const MAX_LINES = 20;

const read = (): BasketLine[] => {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE) || '[]');
    return Array.isArray(v) ? v.filter((l) => l && l.productId && l.qty > 0) : [];
  } catch {
    return [];
  }
};

const write = (lines: BasketLine[]) => {
  try { localStorage.setItem(STORAGE, JSON.stringify(lines)); } catch { /* private mode: basket lives for this page only */ }
  window.dispatchEvent(new Event(EVENT));
};

export const lineKey = (productId: string, option?: string) => `${productId}|${(option || '').toLowerCase()}`;

export const useBasket = () => {
  const [lines, setLines] = useState<BasketLine[]>(read);

  useEffect(() => {
    const sync = () => setLines(read());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync); // other tabs
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener('storage', sync); };
  }, []);

  /** Adds the product (or more of it). Returns false when the basket is full. */
  const add = useCallback((line: Omit<BasketLine, 'key'>) => {
    const all = read();
    const key = lineKey(line.productId, line.option);
    const found = all.find((l) => l.key === key);
    if (found) {
      found.qty = Math.min(MAX_LINE_QTY, found.qty + line.qty);
      Object.assign(found, { unitPrice: line.unitPrice, name: line.name, image: line.image });
    } else {
      if (all.length >= MAX_LINES) return false;
      all.push({ ...line, key, qty: Math.min(MAX_LINE_QTY, line.qty) });
    }
    write(all);
    return true;
  }, []);

  const setQty = useCallback((key: string, qty: number) => {
    write(read().map((l) => (l.key === key ? { ...l, qty: Math.max(1, Math.min(MAX_LINE_QTY, qty)) } : l)));
  }, []);

  const remove = useCallback((key: string) => write(read().filter((l) => l.key !== key)), []);
  const clear = useCallback(() => write([]), []);

  const count = lines.reduce((n, l) => n + l.qty, 0);
  const total = lines.reduce((n, l) => n + l.unitPrice * l.qty, 0);
  return { lines, add, setQty, remove, clear, count, total };
};

/** Floating "My basket (3)" button on the boutique pages, shown once something is in it. */
export const BasketPill: React.FC = () => {
  const { t } = useTranslation();
  const { count } = useBasket();
  if (count === 0) return null;
  return (
    <Link to={all_routes.boutiqueBasket} className="bq-basket-pill">
      <i className="isax isax-bag-2" />
      <span>{t('boutique.basket.myBasket', 'My basket')}</span>
      <b>{count}</b>
    </Link>
  );
};
