import { create } from 'zustand';
import type { Aid, AidDetail, MetaResponse } from '../api/types';
import * as api from '../api/endpoints';

export interface FilterState {
  subjectId?: number;
  gradeId?: number;
  classSizeId?: number;
  q?: string;
}

// 购物车条目：勾选的教具 + 选定的供应商报价 + 数量
export interface CartEntry {
  aid: Aid;
  detail?: AidDetail;
  quoteId?: number;
  quantity: number;
  note: string;
  priceDiffReason: string;
}

interface CatalogState {
  meta: MetaResponse | null;
  aids: Aid[];
  loading: boolean;
  error: string | null;
  filters: FilterState;
  cart: Record<number, CartEntry>;
  loadMeta: () => Promise<void>;
  search: () => Promise<void>;
  setFilter: (patch: Partial<FilterState>) => void;
  resetFilters: () => void;
  toggleCart: (aid: Aid) => void;
  removeFromCart: (aidId: number) => void;
  updateCart: (aidId: number, patch: Partial<CartEntry>) => void;
  clearCart: () => void;
}

export const useCatalogStore = create<CatalogState>((set, get) => ({
  meta: null,
  aids: [],
  loading: false,
  error: null,
  filters: {},
  cart: {},

  loadMeta: async () => {
    const meta = await api.getMeta();
    set({ meta });
  },

  search: async () => {
    set({ loading: true, error: null });
    try {
      const res = await api.listAids(get().filters);
      set({ aids: res.items, loading: false });
    } catch (e) {
      set({ loading: false, error: (e as Error).message });
    }
  },

  setFilter: (patch) => {
    set({ filters: { ...get().filters, ...patch } });
  },
  resetFilters: () => set({ filters: {} }),

  toggleCart: (aid) => {
    const cart = { ...get().cart };
    if (cart[aid.id]) delete cart[aid.id];
    else cart[aid.id] = { aid, quantity: 1, note: '', priceDiffReason: '' };
    set({ cart });
  },

  updateCart: (aidId, patch) => {
    const entry = get().cart[aidId];
    if (!entry) return;
    set({ cart: { ...get().cart, [aidId]: { ...entry, ...patch } } });
  },

  removeFromCart: (aidId) => {
    const cart = { ...get().cart };
    delete cart[aidId];
    set({ cart });
  },

  clearCart: () => set({ cart: {} }),
}));
