import api from './axios.config';

export type CoffretStatus = 'NEW' | 'CONTACTED' | 'CONFIRMED' | 'DELIVERED' | 'CANCELLED';
export type DeliveryMode = 'DELIVERY' | 'PICKUP';

export interface CoffretInfo { open: boolean; price: number }

export interface CoffretForm {
  name: string;
  phone: string;
  city: string;
  deliveryMode: DeliveryMode;
  address: string;
  wantedDate: string;
  quantity: number;
  note: string;
}

export interface CoffretOrder {
  id: string;
  ref: string;
  quantity: number;
  unitPrice: number;
  total: number;
  name: string;
  phone: string;
  city: string;
  deliveryMode: DeliveryMode;
  address?: string | null;
  wantedDate?: string | null;
  note?: string | null;
  status: CoffretStatus;
  adminNote?: string | null;
  createdAt: string;
  updatedAt?: string;
  memberEmail?: string | null;
}

/** WhatsApp of the house, as shown at the end of the New Year box film. */
export const COFFRET_WHATSAPP = '212634340007';
export const COFFRET_WHATSAPP_DISPLAY = '06 34 34 00 07';

export const coffretService = {
  async info(): Promise<CoffretInfo> {
    const r = await api.get<CoffretInfo>('/public/coffret');
    return r.data;
  },
  async order(form: CoffretForm) {
    const r = await api.post<{ ref: string; total: number }>('/public/coffret/orders', form);
    return r.data;
  },
  async adminList() {
    const r = await api.get<{ open: boolean; price: number; orders: CoffretOrder[] }>('/admin/pack-orders');
    return r.data;
  },
  async update(id: string, body: { status?: CoffretStatus; adminNote?: string }) {
    await api.patch(`/admin/pack-orders/${id}`, body);
  },
  async setOpen(open: boolean) {
    const r = await api.put<CoffretInfo>('/admin/pack-orders/open', { open });
    return r.data;
  },
};
