// 测试桩：把前端的相对 URL 解析到本地模拟服务，并按「方法 + 路径」统计实际发出的网络请求数
const BASE = 'http://localhost:4000';
const originalFetch = globalThis.fetch;
const fetchCounts = new Map<string, number>();

// jsdom 默认 about:blank 为不透明源，不提供 localStorage；补一个同语义内存实现
if (typeof globalThis.localStorage === 'undefined') {
  const mem = new Map<string, string>();
  const shim: Storage = {
    get length() { return mem.size; },
    clear: () => mem.clear(),
    getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
    key: (i: number) => Array.from(mem.keys())[i] ?? null,
    removeItem: (k: string) => { mem.delete(k); },
    setItem: (k: string, v: string) => { mem.set(k, String(v)); },
  };
  Object.defineProperty(globalThis, 'localStorage', { value: shim, configurable: true });
  Object.defineProperty(window, 'localStorage', { value: shim, configurable: true });
}

globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const full = raw.startsWith('/') ? BASE + raw : raw;
  const method = init?.method ?? 'GET';
  const key = `${method} ${raw.split('?')[0]}`;
  fetchCounts.set(key, (fetchCounts.get(key) ?? 0) + 1);
  return originalFetch(full, init);
}) as typeof fetch;

export function resetFetchCounts() {
  fetchCounts.clear();
}
export function getFetchCount(key: string): number {
  return fetchCounts.get(key) ?? 0;
}
export async function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
