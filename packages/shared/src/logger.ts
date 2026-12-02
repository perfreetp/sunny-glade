// 客户端日志：同时输出到控制台并上报 mock-server 的 /api/client-logs（远程容器加载失败等会落服务端日志）
import type { ApiClient } from './api';

export type LogLevel = 'info' | 'warn' | 'error';

export class PortalLogger {
  constructor(private api: ApiClient, public scope: string = 'portal') {}

  private emit(level: LogLevel, message: string, detail?: unknown) {
    const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
    try {
      fn(`[${this.scope}] ${message}`, detail === undefined ? '' : detail);
    } catch { /* noop */ }
    this.api
      .post('/api/client-logs', {
        level,
        scope: this.scope,
        message,
        detail: detail === undefined ? undefined : safeDetail(detail),
        url: typeof location !== 'undefined' ? location.href : '',
      })
      .catch(() => { /* 日志上报失败不影响主流程 */ });
  }

  info(message: string, detail?: unknown) { this.emit('info', message, detail); }
  warn(message: string, detail?: unknown) { this.emit('warn', message, detail); }
  error(message: string, detail?: unknown) { this.emit('error', message, detail); }
}

function safeDetail(d: unknown): unknown {
  try {
    return JSON.parse(JSON.stringify(d, (k, v) => (v instanceof Error ? { name: v.name, message: v.message } : v)));
  } catch {
    return String(d);
  }
}
