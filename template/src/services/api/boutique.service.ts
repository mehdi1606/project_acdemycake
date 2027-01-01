import api, { apiMultipart } from './axios.config';

export type SaleMode = 'COD' | 'RESERVATION';
export type OrderStatus = 'NEW' | 'CONFIRMED' | 'REFUSED' | 'DELIVERED' | 'CANCELLED';

export interface ShopBrand {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  tagline?: string | null;
  productCount?: number;
  // admin only
  email?: string | null;
  phone?: string | null;
  active?: boolean;
  sortOrder?: number;
  newCount?: number;
  orderCount?: number;
  accounts?: { userId: string; name: string; email: string }[];
}

export interface ShopProduct {
  id: string;
  brandId: string;
  name: string;
  reference?: string | null;
  description: string;
  price: number;
  mode: SaleMode;
  images: string[];
  /** Choices with their own price (a size, a thickness...). Empty: one price. */
  options?: ProductOption[];
  active: boolean;
  createdAt?: string;
  brandName?: string;
  brandSlug?: string;
  brandLogo?: string | null;
  orderCount?: number;
}

export interface ProductOption { label: string; price: number }

export interface ShopOrder {
  id: string;
  ref: string;
  productId?: string | null;
  productName: string;
  productReference?: string | null;
  unitPrice: number;
  quantity: number;
  total: number;
  mode: SaleMode;
  status: OrderStatus;
  customerName: string;
  customerPhone: string;
  customerCity: string;
  customerAddress: string;
  note?: string | null;
  source: 'WEB' | 'MANUAL';
  member: boolean;
  /** A basket order of several products: its lines. Null for a one-product order. */
  items?: OrderLine[] | null;
  createdAt: string;
  updatedAt?: string;
}

export interface PlatformStatus { maintenance: boolean; boutiqueOnHold: boolean; livesOpenToFree: boolean; businessLaunched: boolean; /** Highest score of all players of the maintenance game. */ berryBest?: number }

export interface BrandOverview extends ShopBrand {
  counts: Record<string, number>;
  products: number;
  onHold: boolean;
}

export interface OrderForm {
  productId: string;
  quantity: number;
  name: string;
  phone: string;
  city: string;
  address: string;
  note?: string;
  option?: string;
}

/** One line of a basket order. */
export interface OrderLine {
  productId?: string | null;
  name: string;
  reference?: string | null;
  unitPrice: number;
  quantity: number;
  total: number;
}

export interface CheckoutForm {
  items: { productId: string; quantity: number; option?: string }[];
  name: string;
  phone: string;
  city: string;
  address: string;
  note?: string;
}

/** One order created by a checkout: one per brand and sale mode. */
export interface CheckoutResult { ref: string; mode: SaleMode; total: number; brandName: string }

export interface ManualOrderForm {
  productId?: string;
  productName?: string;
  unitPrice?: number;
  quantity: number;
  mode: SaleMode;
  name: string;
  phone: string;
  city: string;
  address: string;
  note?: string;
  option?: string;
}

export interface ProductForm {
  name: string;
  reference?: string;
  description: string;
  price: number;
  mode: SaleMode;
  images: string[];
  active: boolean;
  options: ProductOption[];
}

export const MAX_PRODUCT_IMAGES = 5;

/** Admins act for a brand by naming it; brand logins never pass it. */
const as = (brandId?: string) => (brandId ? { brandId } : undefined);

export const boutiqueService = {
  async status(): Promise<PlatformStatus> {
    const r = await api.get<PlatformStatus>('/public/platform');
    return r.data;
  },
  /** The maintenance game: a round takes a ticket, its score is sent with it. */
  async gameStart() {
    return (await api.post<{ ticket: string; best: number }>('/public/platform/game/start')).data;
  },
  async gameFinish(ticket: string, score: number) {
    return (await api.post<{ best: number; top: boolean }>('/public/platform/game/finish', { ticket, score })).data;
  },
  async brands() {
    const r = await api.get<{ onHold: boolean; preview: boolean; brands: ShopBrand[] }>('/public/boutique/brands');
    return r.data;
  },
  async products(brand?: string) {
    const r = await api.get<{ onHold: boolean; brand: ShopBrand | null; products: ShopProduct[] }>(
      '/public/boutique/products', { params: { brand: brand || undefined } });
    return r.data;
  },
  async product(id: string) {
    const r = await api.get<ShopProduct>(`/public/boutique/products/${id}`);
    return r.data;
  },
  async order(form: OrderForm) {
    const r = await api.post<{ ref: string; mode: SaleMode }>('/public/boutique/orders', form);
    return r.data;
  },

  /** The whole basket at once. */
  async checkout(form: CheckoutForm) {
    const r = await api.post<CheckoutResult[]>('/public/boutique/checkout', form);
    return r.data;
  },

  // ── brand space ──
  async me(brandId?: string) {
    const r = await api.get<BrandOverview>('/brand/me', { params: as(brandId) });
    return r.data;
  },
  async orders(q: { mode?: SaleMode; status?: string; search?: string; page?: number; size?: number }, brandId?: string) {
    const r = await api.get<{ content: ShopOrder[]; totalElements: number }>('/brand/orders', {
      params: { ...as(brandId), mode: q.mode, status: q.status || 'OPEN', search: q.search || undefined, page: q.page || 0, size: q.size || 30 },
    });
    return r.data;
  },
  async setStatus(orderId: string, status: OrderStatus, brandId?: string) {
    const r = await api.patch<ShopOrder>(`/brand/orders/${orderId}/status`, { status }, { params: as(brandId) });
    return r.data;
  },
  async addOrder(form: ManualOrderForm, brandId?: string) {
    const r = await api.post<ShopOrder>('/brand/orders', form, { params: as(brandId) });
    return r.data;
  },
  async myProducts(brandId?: string) {
    const r = await api.get<ShopProduct[]>('/brand/products', { params: as(brandId) });
    return r.data || [];
  },
  async saveProduct(form: ProductForm, id?: string, brandId?: string) {
    const r = id
      ? await api.put<ShopProduct>(`/brand/products/${id}`, form, { params: as(brandId) })
      : await api.post<ShopProduct>('/brand/products', form, { params: as(brandId) });
    return r.data;
  },
  async deleteProduct(id: string, brandId?: string) {
    await api.delete(`/brand/products/${id}`, { params: as(brandId) });
  },
  async uploadImage(file: File, brandId?: string, admin = false) {
    const fd = new FormData();
    fd.append('file', file);
    const r = await apiMultipart.post<string>(admin ? '/admin/boutique/images' : '/brand/images', fd, { params: admin ? undefined : as(brandId) });
    return r.data;
  },

  // ── admin ──
  async setSwitches(body: Partial<PlatformStatus>) {
    const r = await api.put<PlatformStatus>('/admin/platform', body);
    return r.data;
  },
  async adminBrands() {
    const r = await api.get<ShopBrand[]>('/admin/boutique/brands');
    return r.data || [];
  },
  async saveBrand(body: { name: string; tagline?: string; email?: string; phone?: string; logoUrl?: string | null; active: boolean; sortOrder?: number }, id?: string) {
    const r = id ? await api.put<ShopBrand>(`/admin/boutique/brands/${id}`, body) : await api.post<ShopBrand>('/admin/boutique/brands', body);
    return r.data;
  },
  async addAccount(brandId: string, body: { fullName: string; email: string }) {
    const r = await api.post<{ userId: string; email: string }>(`/admin/boutique/brands/${brandId}/accounts`, body);
    return r.data;
  },
  async removeAccount(brandId: string, userId: string) {
    await api.delete(`/admin/boutique/brands/${brandId}/accounts/${userId}`);
  },
};

export default boutiqueService;
