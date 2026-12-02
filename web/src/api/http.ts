import { ApiError } from './types';
import type { ApiErrorBody } from './types';
import {
  loadSession, patchSessionTokens, destroySession, postMessage,
} from './session';
import { useRequestLogStore } from '../store/requestLogStore';

const log = (entry: Parameters<ReturnType<typeof useRequestLogStore.getState>['push']>[0]) =>
  useRequestLogStore.getState().push(entry);

// ---------------- 会话令牌（内存态，刷新/登出时更新） ----------------
let accessToken: string | null = loadSession()?.accessToken ?? null;
export function setAccessToken(t: string | null) { accessToken = t; }

// ---------------- 业务请求全局序号：刷新期间按该序号 FIFO 重放 ----------------
let seqCounter = 0;

// ---------------- 刷新单飞 + 序号门控 ----------------
let refreshing = false;
let refreshPromise: Promise<void> | null = null;
const waiters = new Map<number, () => void>();

function beginRefresh() {
  refreshing = true;
  waiters.clear();
}

// 刷新结束后按 seq 从小到大逐个放行；循环取最小序号，兼容放行过程中新进入的请求
async function endRefresh() {
  while (waiters.size > 0) {
    const nextSeq = Math.min(...waiters.keys());
    const resolve = waiters.get(nextSeq)!;
    waiters.delete(nextSeq);
    resolve();
    await Promise.resolve(); // 让该请求实际发出后，再放行下一个
  }
  refreshing = false;
}

// 刷新门：刷新进行中时，业务请求（无论首试还是重放）在此按 seq 排队
function gate(seq: number): Promise<void> {
  if (!refreshing) return Promise.resolve();
  return new Promise((resolve) => waiters.set(seq, resolve));
}

function forceLogout(reason: string): never {
  accessToken = null;
  destroySession();
  postMessage({ type: 'logout', reason });
  throw new ApiError(401, { code: 'AUTH_REQUIRED', message: reason });
}

// 所有并发 401 只触发一次 /auth/refresh；失败时放行所有排队请求并统一抛出 AUTH_REQUIRED
function ensureRefresh(): Promise<void> {
  if (refreshPromise) return refreshPromise;
  beginRefresh();
  const session = loadSession();
  const core: Promise<void> = !session?.refreshToken
    ? Promise.reject(new Error('no refresh token'))
    : (async () => {
        const res = await fetch('/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: session.refreshToken }),
        });
        if (!res.ok) throw new Error('refresh failed');
        const bundle = await res.json();
        accessToken = bundle.accessToken;
        patchSessionTokens(bundle.accessToken, bundle.refreshToken, bundle.expiresIn);
        postMessage({
          type: 'refresh',
          accessToken: bundle.accessToken,
          refreshToken: bundle.refreshToken,
          expiresIn: bundle.expiresIn,
        });
      })();

  // 成功：按 seq 顺序放行；失败：先放行所有 gate，再以统一的 ApiError 拒绝整个刷新链
  const chained = core.then(
    async () => { await endRefresh(); },
    () => {
      for (const resolve of waiters.values()) resolve();
      waiters.clear();
      refreshing = false;
      forceLogout('登录态已失效，请重新登录');
    },
  );
  refreshPromise = chained;
  chained.catch(() => undefined).finally(() => { refreshPromise = null; });
  return chained;
}

// ---------------- 写请求单飞：重复点击提交只发一次 ----------------
const inflight = new Map<string, Promise<unknown>>();

// ---------------- 基础数据缓存 + X-Cache-Version 失效 ----------------
interface CacheEntry { epoch: number; data: unknown }
const cache = new Map<string, CacheEntry>();
let latestEpoch = 0;
export function clearCache(reason: string) {
  cache.clear();
  // 同步重置本地已知版本号：下一次响应的 epoch 必然大于 0，会被正确识别为版本变化
  latestEpoch = 0;
  log({ seq: 0, method: 'CACHE', url: '*', phase: 'cache-hit', detail: `缓存失效：${reason}` });
}

// 仅供测试：重置请求层的全部模块级状态（缓存、版本号、刷新门控、序号、单飞表）
export function __resetHttpStateForTest() {
  cache.clear();
  latestEpoch = 0;
  seqCounter = 0;
  inflight.clear();
  waiters.clear();
  refreshing = false;
  refreshPromise = null;
}

export interface RequestOptions {
  method?: string;
  query?: Record<string, string | number | undefined>;
  body?: unknown;
  cache?: boolean;            // GET 基础数据启用缓存
  dedupe?: boolean;           // 写请求启用单飞去重
  silent?: boolean;           // 不写请求日志
}

function buildUrl(url: string, query?: RequestOptions['query']): string {
  if (!query) return url;
  const sp = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  });
  const qs = sp.toString();
  return qs ? `${url}?${qs}` : url;
}

async function rawFetch(fullUrl: string, method: string, body?: unknown): Promise<Response> {
  return fetch(fullUrl, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function sendWithRetry(
  fullUrl: string, method: string, body: unknown, seq: number, retried = false,
): Promise<Response> {
  if (refreshing) {
    log({ seq, method, url: fullUrl, phase: 'queued-refresh', detail: '令牌刷新中，请求进入 FIFO 队列等待' });
    await gate(seq);
  }
  const res = await rawFetch(fullUrl, method, body);

  if (res.status === 401 && !retried) {
    const errBody = await safeJson(res) as ApiErrorBody;
    if (errBody?.code !== 'TOKEN_EXPIRED') {
      throw new ApiError(401, errBody ?? { code: 'AUTH_REQUIRED', message: '请重新登录' });
    }
    log({ seq, method, url: fullUrl, phase: 'queued-refresh', status: 401, detail: '收到 401，挂起等待令牌刷新' });
    const refresh = ensureRefresh();
    await gate(seq); // 先占 seq 坑位：刷新完成后按原发起顺序放行
    await refresh;
    log({ seq, method, url: fullUrl, phase: 'replayed', detail: '令牌已刷新，按原顺序重放该请求' });
    return sendWithRetry(fullUrl, method, body, seq, true);
  }
  return res;
}

async function safeJson(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}

export async function request<T>(url: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', query, body, cache: useCache = false, dedupe = false, silent = false } = options;
  const seq = ++seqCounter;
  const fullUrl = buildUrl(url, query);
  const push = (phase: Parameters<typeof log>[0]['phase'], detail: string, status?: number) => {
    if (!silent) log({ seq, method, url: fullUrl, phase, status, detail });
  };

  // 1) 基础数据缓存命中（epoch 不一致视为失效）
  if (method === 'GET' && useCache) {
    const hit = cache.get(fullUrl);
    if (hit && hit.epoch === latestEpoch) {
      push('cache-hit', `命中本地缓存（epoch=${hit.epoch}），不发请求`);
      return hit.data as T;
    }
  }

  // 2) 写请求单飞：相同 key 的并发调用复用同一个 Promise，重复点击只发一次
  const dedupeKey = dedupe ? `${method} ${fullUrl} ${JSON.stringify(body ?? {})}` : '';
  if (dedupeKey) {
    const running = inflight.get(dedupeKey);
    if (running) {
      push('dedupe-hit', '相同提交正在进行，本次点击被单飞拦截，复用进行中的请求');
      return running as Promise<T>;
    }
  }

  const task = (async (): Promise<T> => {
    push('start', `发起请求 #${seq}`);
    const res = await sendWithRetry(fullUrl, method, body, seq);
    const data = await safeJson(res);

    // 3) 缓存版本号语义：
    //    - 写响应（维护操作）携带推进后的 epoch：立即清空缓存并推进本地版本，下一次 GET 必发请求
    //    - GET 响应：发现本地版本落后（多页签/其他维护路径）时清空旧缓存；同版本则正常命中缓存
    const epochHeader = res.headers.get('X-Cache-Version');
    if (epochHeader) {
      const epoch = Number(epochHeader);
      if (epoch > latestEpoch) {
        if (latestEpoch !== 0) {
          cache.clear();
          push('success', `检测到基础数据版本号变化（${latestEpoch}→${epoch}）→ 旧缓存全部失效`, res.status);
        }
        latestEpoch = epoch;
      }
    }

    if (!res.ok) {
      push('fail', `请求失败 ${res.status}`, res.status);
      throw new ApiError(res.status, (data as ApiErrorBody) ?? { code: 'HTTP_ERROR', message: `HTTP ${res.status}` });
    }

    if (method === 'GET' && useCache) {
      cache.set(fullUrl, { epoch: latestEpoch, data });
    }
    push('success', `请求成功 #${seq}`, res.status);
    return data as T;
  })();

  if (dedupeKey) {
    inflight.set(dedupeKey, task);
    task.finally(() => inflight.delete(dedupeKey)).catch(() => undefined);
  }
  return task;
}
