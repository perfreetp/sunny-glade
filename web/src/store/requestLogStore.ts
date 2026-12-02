import { create } from 'zustand';

// 请求生命周期日志：用于在“请求监控”页直观演示排队、重放、单飞去重、缓存命中
export type RequestPhase =
  | 'start'
  | 'cache-hit'
  | 'sent'
  | 'queued-refresh'
  | 'refreshing'
  | 'replayed'
  | 'dedupe-hit'
  | 'success'
  | 'fail'
  | 'auth-fail';

export interface RequestLog {
  id: number;
  seq: number; // 业务请求发起序号（令牌刷新期间发起的请求按此序号 FIFO 重放）
  method: string;
  url: string;
  phase: RequestPhase;
  status?: number;
  detail: string;
  at: number;
}

interface RequestLogState {
  logs: RequestLog[];
  nextId: number;
  push: (entry: Omit<RequestLog, 'id' | 'at'>) => void;
  clear: () => void;
}

const MAX_LOGS = 150;

export const useRequestLogStore = create<RequestLogState>((set) => ({
  logs: [],
  nextId: 1,
  push: (entry) =>
    set((s) => ({
      nextId: s.nextId + 1,
      logs: [{ ...entry, id: s.nextId, at: Date.now() }, ...s.logs].slice(0, MAX_LOGS),
    })),
  clear: () => set({ logs: [] }),
}));

// 非组件环境（http 客户端内部）直接操作
export const requestLog = {
  push: useRequestLogStore.getState().push,
  clear: useRequestLogStore.getState().clear,
};
