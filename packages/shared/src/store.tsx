// 门户全局状态：统一登录态 + 当前学校 + 当前采购批次 + 预算余额的唯一数据源。
// Shell 创建唯一实例并通过 MF mount props 传给三个远程容器；
// 任何子系统调用 selectSchool 都会更新同一份状态，所有挂载中的子系统经 useSyncExternalStore 即时刷新。
import { createContext, useContext, useSyncExternalStore } from 'react';
import { ApiClient } from './api';
import { PortalLogger } from './logger';
import { SCHOOL_STORAGE_KEY, TOKEN_STORAGE_KEY } from './constants';
import type { BatchDetail, School, User } from './types';

export interface PortalState {
  booting: boolean;
  bootError: string | null;
  user: User | null;
  token: string | null;
  schools: School[];
  schoolId: string;
  batches: BatchDetail[];
  batchId: string | null;
  batch: BatchDetail | null;
  /** 每次批次数据刷新递增，供需要的子系统做副作用依赖 */
  syncTick: number;
}

const initialState: PortalState = {
  booting: true,
  bootError: null,
  user: null,
  token: null,
  schools: [],
  schoolId: '',
  batches: [],
  batchId: null,
  batch: null,
  syncTick: 0,
};

export class PortalStore {
  api: ApiClient;
  logger: PortalLogger;
  state: PortalState = initialState;
  private listeners = new Set<() => void>();

  constructor(opts: { apiBase?: string; scope?: string } = {}) {
    this.api = new ApiClient(opts.apiBase);
    this.logger = new PortalLogger(this.api, opts.scope || 'shell');
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = (): PortalState => this.state;

  private set(patch: Partial<PortalState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => {
      try { fn(); } catch (e) { console.error('portal listener error', e); }
    });
  }

  private setToken(token: string | null) {
    this.api.setToken(token);
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  }

  /** 打开门户时：先恢复统一登录态，再拉学校与当前采购批次/预算 */
  async boot() {
    this.set({ booting: true, bootError: null });
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!token) {
      this.set({ booting: false, user: null, token: null });
      return;
    }
    this.api.setToken(token);
    try {
      const { user } = await this.api.get<{ user: User }>('/api/session');
      this.set({ user, token });
      await this.loadSchoolContext(user.schoolId || undefined);
    } catch (e: any) {
      this.logger.warn('恢复登录态失败，回到登录页', e?.message);
      this.setToken(null);
      this.set({ booting: false, bootError: null, user: null, token: null, schools: [], batches: [], batch: null, batchId: null });
    }
  }

  async login(username: string, password: string) {
    const { token, user } = await this.api.post<{ token: string; user: User }>('/api/auth/login', { username, password });
    this.setToken(token);
    this.set({ user, token, bootError: null });
    await this.loadSchoolContext(user.schoolId || undefined);
    this.logger.info(`用户登录：${user.name}（${user.roleLabel}）`);
  }

  async logout() {
    this.setToken(null);
    this.set({
      user: null, token: null, schools: [], schoolId: '', batches: [], batchId: null, batch: null,
      booting: false, bootError: null, syncTick: 0,
    });
  }

  /** 登录后 / 重试启动：拉学校列表并确定当前学校，再拉批次 */
  async loadSchoolContext(preferSchoolId?: string) {
    this.set({ booting: true, bootError: null });
    try {
      const schools = await this.api.get<School[]>('/api/schools');
      const stored = localStorage.getItem(SCHOOL_STORAGE_KEY);
      const schoolId =
        preferSchoolId && schools.some((s) => s.id === preferSchoolId) ? preferSchoolId
        : stored && schools.some((s) => s.id === stored) ? stored
        : this.state.user?.schoolId && schools.some((s) => s.id === this.state.user.schoolId) ? this.state.user.schoolId
        : schools[0]?.id || '';
      if (schoolId) localStorage.setItem(SCHOOL_STORAGE_KEY, schoolId);
      this.set({ schools, schoolId });
      await this.loadBatches(schoolId);
      this.set({ booting: false });
    } catch (e: any) {
      this.set({ booting: false, bootError: e?.message || '门户初始化失败' });
      this.logger.error('门户初始化失败', e?.message);
      throw e;
    }
  }

  /** 任何子系统切换学校：全局状态更新，其余子系统（及头部选择器）联动 */
  async selectSchool(schoolId: string) {
    if (!schoolId || schoolId === this.state.schoolId) return;
    localStorage.setItem(SCHOOL_STORAGE_KEY, schoolId);
    this.set({ schoolId, batch: null, batchId: null, batches: [] });
    this.logger.info(`切换当前学校：${schoolId}`);
    await this.loadBatches(schoolId);
  }

  private async loadBatches(schoolId: string) {
    const res = await this.api.get<{ items: BatchDetail[] }>('/api/batches', { schoolId });
    const batches = res.items || [];
    const current = batches.find((b) => b.current) || batches[0] || null;
    this.set({ batches, batchId: current?.id || null, batch: current, syncTick: this.state.syncTick + 1 });
  }

  /** 批次明细/预算发生变化后（加入、改量、删除、审核流）刷新同一份上下文 */
  async refreshBatch(): Promise<BatchDetail | null> {
    const batchId = this.state.batchId;
    if (!batchId) return null;
    const detail = await this.api.get<BatchDetail>(`/api/batches/${batchId}`);
    this.set({
      batch: detail,
      batches: this.state.batches.map((b) => (b.id === detail.id ? detail : b)),
      syncTick: this.state.syncTick + 1,
    });
    return detail;
  }

  /** Shell 哈希路由跳转，供远程子系统（如预算拦截后去采购单）调用 */
  go(route: string) {
    const target = route.startsWith('#') ? route : `#${route.startsWith('/') ? route : `/${route}`}`;
    if (window.location.hash !== target) window.location.hash = target;
    else window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
}

// ---------------- React 绑定（各应用打包各自的 react 副本，但 store 实例跨 MF 边界传递） ----------------
export const PortalContext = createContext<PortalStore | null>(null);

export function usePortalStore(): PortalState {
  const store = useContext(PortalContext);
  if (!store) throw new Error('PortalContext 未提供 PortalStore');
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

export function usePortal(): PortalStore {
  const store = useContext(PortalContext);
  if (!store) throw new Error('PortalContext 未提供 PortalStore');
  return store;
}
