/** The ten modules of My Business, in the order of the tab bar. */
export type TabGroup = 'kitchen' | 'money' | 'orders' | 'settings';

export interface BizTab {
  key: string;
  icon: string;
  label: string;
  group: TabGroup;
  /** i18n key and English text of the module's one-line description. */
  lead: string;
  leadText: string;
}

export const TABS: BizTab[] = [
  { key: 'dashboard', icon: 'isax-chart-21', label: 'Profitability', group: 'money', lead: 'biz.dash.lead', leadText: 'Where your money comes from and where it goes, from your own prices and recipes.' },
  { key: 'pantry', icon: 'isax-box', label: 'Pantry', group: 'kitchen', lead: 'biz.pantry.lead', leadText: 'Every ingredient you buy, with the price you pay. Change a price here and every recipe, product and quotation follows.' },
  { key: 'preparations', icon: 'isax-glass', label: 'Preparations', group: 'kitchen', lead: 'biz.prep.lead', leadText: 'Your bases, made once and used in many recipes: ganache, crème pâtissière, sponge, buttercream, syrup.' },
  { key: 'recipes', icon: 'isax-book-1', label: 'Recipes', group: 'kitchen', lead: 'biz.rec.lead', leadText: 'Your recipes with real quantities. Each one knows its cost, line by line, and its working time.' },
  { key: 'products', icon: 'isax-cake', label: 'My products', group: 'kitchen', lead: 'biz.prod.lead', leadText: 'What you sell: a recipe, its packaging and finishing, and your price.' },
  { key: 'costing', icon: 'isax-calculator', label: 'Costing & pricing', group: 'money', lead: 'biz.costing.lead', leadText: 'The real cost of each product: ingredients, your time, overheads and packaging. Then the price that pays you properly.' },
  { key: 'quotes', icon: 'isax-receipt-2', label: 'Quotations', group: 'orders', lead: 'biz.quote.lead', leadText: 'Clear quotations from your own products and prices, ready to send on WhatsApp or print.' },
  { key: 'planner', icon: 'isax-calendar-1', label: 'Production', group: 'orders', lead: 'biz.plan.lead', leadText: 'Plan a day or a week of orders: how many recipes to make, every ingredient to weigh, the hours it takes.' },
  { key: 'shopping', icon: 'isax-shopping-cart', label: 'Shopping lists', group: 'orders', lead: 'biz.shop.lead', leadText: 'Made from your production plans: what you need, minus your stock, in whole packs, grouped by supplier.' },
  { key: 'settings', icon: 'isax-setting-2', label: 'Business settings', group: 'settings', lead: 'biz.set.lead', leadText: 'The numbers behind every price: your time, your overheads, your margin.' },
];
