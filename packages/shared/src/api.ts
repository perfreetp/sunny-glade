// 极简 fetch API 客户端：统一前缀、令牌、JSON、错误结构
import { DEFAULT_API_BASE } from './constants';

export class ApiError extends Error {
  status: number;
  code: string;
  data: any;
  constructor(message: string, status: number, code: string, data: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  query?: Record<string, string | number | undefined | null>;
  signal?: AbortSignal;
}

export class ApiClient {
  base: string;
  token: string | null = null;

  constructor(base: string = DEFAULT_API_BASE) {
    this.base = base.replace(/\/+$/, '');
  }

  setToken(token: string | null) {
    this.token = token;
  }

  async request<T = any>(path: string, opts: RequestOptions = {}): Promise<T> {
    const { method = 'GET', body, query, signal } = opts;
    let url = this.base + path;
    if (query) {
      const sp = new URLSearchParams();
      Object.entries(query).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
      });
      const qs = sp.toString();
      if (qs) url += '?' + qs;
    }
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;

    let res: Response;
    try {
      res = await fetch(url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, signal });
    } catch (e: any) {
      throw new ApiError(`无法连接模拟接口服务（${this.base}），请确认 mock-server 已启动`, 0, 'NETWORK_ERROR', { cause: String(e) });
    }

    const text = await res.text();
    let data: any = null;
    if (text) {
      try { data = JSON.parse(text); } catch { data = { raw: text }; }
    }
    if (!res.ok) {
      throw new ApiError(data?.message || `请求失败（HTTP ${res.status}）`, res.status, data?.code || 'HTTP_ERROR', data);
    }
    return data as T;
  }

  get<T = any>(path: string, query?: RequestOptions['query'], signal?: AbortSignal) {
    return this.request<T>(path, { query, signal });
  }
  post<T = any>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'POST', body });
  }
  put<T = any>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'PUT', body });
  }
  patch<T = any>(path: string, body?: unknown) {
    return this.request<T>(path, { method: 'PATCH', body });
  }
  del<T = any>(path: string) {
    return this.request<T>(path, { method: 'DELETE' });
  }
}
