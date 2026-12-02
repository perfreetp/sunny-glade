// 按接口契约收敛的类型化接口层；所有请求经 http.ts 的统一拦截能力
import { request, setAccessToken, clearCache, __resetHttpStateForTest } from './http';
import type {
  TokenBundle, MetaResponse, AidListResponse, AidDetail, OrderListResponse, OrderDetail,
  CreateOrderRequest, UpdateItemRequest, ApproveRequest, RejectRequest,
  VersionListResponse, VersionDetail, AuditRow, DiffResponse, StatsOverview, DemoConfig,
} from './types';

// ---------- 认证 ----------
export async function login(username: string, password: string): Promise<TokenBundle> {
  const res = await fetch('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.message || '登录失败'), { status: res.status, code: data.code });
  setAccessToken(data.accessToken);
  return data;
}

export async function logout(refreshToken: string): Promise<void> {
  try {
    await fetch('/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
  } finally {
    setAccessToken(null);
  }
}

// ---------- 演示控制 ----------
export const getDemoConfig = () => request<DemoConfig>('/api/demo/config', { cache: false });
export const updateDemoConfig = (body: Partial<DemoConfig>) =>
  request<DemoConfig>('/api/demo/config', { method: 'PUT', body, dedupe: true });
export const expireToken = () =>
  request<{ ok: boolean; message: string }>('/api/demo/expire-token', { method: 'POST', dedupe: true });

// ---------- 基础数据（缓存） ----------
export const getMeta = () => request<MetaResponse>('/api/meta', { cache: true });
export const listAids = (query: { subjectId?: number; gradeId?: number; classSizeId?: number; q?: string }) =>
  request<AidListResponse>('/api/aids', { query, cache: true });
export const getAid = (id: number) => request<AidDetail>(`/api/aids/${id}`, { cache: true });
export const updateAid = (id: number, body: { name?: string; spec?: string; budgetPrice?: number }) =>
  request<AidDetail>(`/api/aids/${id}`, { method: 'PUT', body, dedupe: true });
export const updateQuote = (id: number, body: { unitPrice?: number; leadDays?: number; warrantyYears?: number }) =>
  request(`/api/quotes/${id}`, { method: 'PUT', body, dedupe: true });

// ---------- 统计 ----------
export const getStats = () => request<StatsOverview>('/api/stats/overview');

// ---------- 比价单 ----------
export const listOrders = (query: { status?: string; mine?: '0' | '1' } = {}) =>
  request<OrderListResponse>('/api/orders', { query });
export const getOrder = (id: number) => request<OrderDetail>(`/api/orders/${id}`);
export const createOrder = (body: CreateOrderRequest) =>
  request<OrderDetail>('/api/orders', { method: 'POST', body, dedupe: true });
export const updateOrderItem = (orderId: number, itemId: number, body: UpdateItemRequest) =>
  request<OrderDetail>(`/api/orders/${orderId}/items/${itemId}`, { method: 'PUT', body, dedupe: true });
export const addOrderItem = (orderId: number, body: { aidId: number; quoteId: number; quantity: number }) =>
  request<OrderDetail>(`/api/orders/${orderId}/items`, { method: 'POST', body, dedupe: true });
export const removeOrderItem = (orderId: number, itemId: number) =>
  request<OrderDetail>(`/api/orders/${orderId}/items/${itemId}`, { method: 'DELETE', dedupe: true });
export const submitOrder = (id: number, note?: string) =>
  request<OrderDetail>(`/api/orders/${id}/submit`, { method: 'POST', body: { note }, dedupe: true });
export const approveOrder = (id: number, body: ApproveRequest) =>
  request<OrderDetail>(`/api/orders/${id}/approve`, { method: 'POST', body, dedupe: true });
export const rejectOrder = (id: number, body: RejectRequest) =>
  request<OrderDetail>(`/api/orders/${id}/reject`, { method: 'POST', body, dedupe: true });

// ---------- 版本 / 审计 / diff ----------
export const listVersions = (id: number) =>
  request<VersionListResponse>(`/api/orders/${id}/versions`);
export const getVersion = (id: number, version: number) =>
  request<VersionDetail>(`/api/orders/${id}/versions/${version}`);
export const getAudit = (id: number) =>
  request<{ items: AuditRow[] }>(`/api/orders/${id}/audit`);
export const getDiff = (id: number) =>
  request<DiffResponse>(`/api/orders/${id}/diff`);

export { clearCache, __resetHttpStateForTest };
