import { create } from 'zustand';
import type {
  OrderDetail, OrderSummary, VersionSummary, VersionDetail, AuditRow, DiffResponse,
} from '../api/types';
import * as orderApi from '../api/endpoints';

interface OrderState {
  list: OrderSummary[];
  listLoading: boolean;
  current: OrderDetail | null;
  versions: VersionSummary[];
  versionDetail: VersionDetail | null;
  audit: AuditRow[];
  diff: DiffResponse | null;
  loadList: (query?: { status?: string; mine?: '0' | '1' }) => Promise<void>;
  loadDetail: (id: number) => Promise<void>;
  loadVersions: (id: number) => Promise<void>;
  loadVersionDetail: (id: number, version: number) => Promise<void>;
  loadAudit: (id: number) => Promise<void>;
  loadDiff: (id: number) => Promise<void>;
  setCurrent: (o: OrderDetail) => void;
}

export const useOrderStore = create<OrderState>((set) => ({
  list: [],
  listLoading: false,
  current: null,
  versions: [],
  versionDetail: null,
  audit: [],
  diff: null,

  loadList: async (query) => {
    set({ listLoading: true });
    try {
      const res = await orderApi.listOrders(query);
      set({ list: res.items, listLoading: false });
    } catch {
      set({ listLoading: false });
    }
  },

  loadDetail: async (id) => set({ current: await orderApi.getOrder(id) }),
  loadVersions: async (id) => set({ versions: (await orderApi.listVersions(id)).items }),
  loadVersionDetail: async (id, version) => set({ versionDetail: await orderApi.getVersion(id, version) }),
  loadAudit: async (id) => set({ audit: (await orderApi.getAudit(id)).items }),
  loadDiff: async (id) => set({ diff: await orderApi.getDiff(id) }),
  setCurrent: (o) => set({ current: o }),
}));
