/**
 * 模拟接口服务客户端。
 * 默认同源（npm start 时 mock 服务同时托管 dist 与 /api；vite dev/preview 由代理转发）；
 * 可在同步中心修改地址并持久化到 localStorage。
 * 所有同步流量走 /api，Workbox 对 /api 一律 NetworkOnly（不缓存）。
 * 内置轻量故障注入开关，用于在演示中复现“分块中断 / 批量失败 → 待处理区重试”。
 */

const API_BASE_KEY = 'eco-api-base-v1';

// 空串 = 同源；localStorage 显式覆盖时使用绝对地址（如 http://127.0.0.1:8787）
let apiBase = (typeof localStorage !== 'undefined' && localStorage.getItem(API_BASE_KEY)) || '';

export function getApiBase() {
  return apiBase;
}
/** 用于界面展示的地址（同源时显示当前 origin） */
export function getApiBaseDisplay() {
  return apiBase || (typeof window !== 'undefined' ? window.location.origin : '');
}
export function setApiBase(base) {
  apiBase = (base || '').replace(/\/+$/, '');
  try {
    if (apiBase) localStorage.setItem(API_BASE_KEY, apiBase);
    else localStorage.removeItem(API_BASE_KEY);
  } catch {
    /* 隐私模式等忽略 */
  }
}

/** 演示用故障注入（仅影响本机客户端发往模拟服务的请求） */
export const faultInjection = {
  failNextChunk: false, // 下一个照片分块请求失败一次
  failNextBatch: false, // 下一次批量推送失败一次
  failAll: false, // 所有请求直接失败（模拟服务不可达）
};

export class ApiError extends Error {
  constructor(message, { status, code, body } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

async function request(path, options = {}) {
  if (faultInjection.failAll) {
    throw new ApiError('模拟故障：接口服务不可达（故障注入已开启）', { code: 'INJECTED_OFFLINE' });
  }
  const url = `${apiBase}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs || 30000);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: { ...(options.headers || {}) },
    });
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await res.json() : await res.text();
    if (!res.ok) {
      const msg = (data && data.error) || `HTTP ${res.status}`;
      throw new ApiError(msg, { status: res.status, body: data });
    }
    return data;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    if (e.name === 'AbortError') throw new ApiError('请求超时', { code: 'TIMEOUT' });
    throw new ApiError(`无法连接接口服务（${apiBase}）：${e.message}`, { code: 'NETWORK' });
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  health() {
    return request('/api/health');
  },

  /* ---------------- 方法模板版本下发 ---------------- */
  listTemplates() {
    return request('/api/templates');
  },
  publishTemplate(template) {
    return request('/api/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ template }),
    });
  },

  /* ---------------- 三层实体批量同步（版本号比对 + 冲突返回） ---------------- */
  syncBatch(clientId, items) {
    if (faultInjection.failNextBatch) {
      faultInjection.failNextBatch = false;
      throw new ApiError('模拟故障：批量补传请求被中断（故障注入）', { code: 'INJECTED_BATCH' });
    }
    return request('/api/sync/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId, items }),
    });
  },

  /** 冲突裁决提交：按字段选择结果合并后写回，服务端版本号 +1 */
  resolveConflict(payload) {
    return request('/api/sync/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  },

  /* ---------------- 照片分块上传（断点续传） ---------------- */
  photoInit(meta) {
    return request('/api/photos/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(meta),
    });
  },
  photoStatus(uploadId) {
    return request(`/api/photos/uploads/${encodeURIComponent(uploadId)}/status`);
  },
  async photoChunk(uploadId, index, blob) {
    if (faultInjection.failNextChunk) {
      faultInjection.failNextChunk = false;
      throw new ApiError(`模拟故障：第 ${index + 1} 块上传中断`, { code: 'INJECTED_CHUNK' });
    }
    return request(`/api/photos/uploads/${encodeURIComponent(uploadId)}/chunks/${index}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: blob,
      timeoutMs: 60000,
    });
  },
  photoComplete(uploadId, meta) {
    return request(`/api/photos/uploads/${encodeURIComponent(uploadId)}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(meta),
    });
  },
  photoUrl(photoId) {
    return `${apiBase}/api/photos/${encodeURIComponent(photoId)}`;
  },

  /** 演示用：清空模拟服务端数据（项目/样方/记录/模板版本之外的业务数据与照片） */
  adminReset() {
    return request('/api/admin/reset', { method: 'POST' });
  },

  /** 拉取单条服务端记录（冲突详情核对用） */
  getRecord(recordId) {
    return request(`/api/sync/records/${encodeURIComponent(recordId)}`);
  },
};

/** 探测服务是否在线（用于顶部状态条） */
export async function pingServer() {
  try {
    const h = await api.health();
    return { online: true, ...h };
  } catch (e) {
    return { online: false, error: e.message };
  }
}
