// 会话持久化 + 跨页签通信。
// 演示项目把 refresh token 放在 localStorage（同源页签共享），生产环境应换 httpOnly 专用 Cookie。
import type { TokenBundle, User } from './types';

const STORAGE_KEY = 'tap.session';
const CHANNEL = 'tap-auth-channel';

export interface SessionData {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: User;
  loginAt: number;
}

export type AuthMessage =
  | { type: 'login'; session: SessionData }
  | { type: 'logout'; reason: string }
  | { type: 'refresh'; accessToken: string; refreshToken: string; expiresIn: number };

const channel: BroadcastChannel | null =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL) : null;
const listeners = new Set<(m: AuthMessage) => void>();

if (channel) {
  channel.onmessage = (e: MessageEvent<AuthMessage>) => {
    listeners.forEach((fn) => fn(e.data));
  };
}
// 兜底：个别环境禁用 BroadcastChannel 时，localStorage storage 事件同样跨页签
window.addEventListener('storage', (e) => {
  if (e.key !== STORAGE_KEY) return;
  if (!e.newValue) listeners.forEach((fn) => fn({ type: 'logout', reason: '其他页签退出登录' }));
});

export function postMessage(m: AuthMessage) {
  channel?.postMessage(m);
}
export function subscribe(fn: (m: AuthMessage) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function loadSession(): SessionData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SessionData) : null;
  } catch {
    return null;
  }
}

export function persistSession(bundle: TokenBundle): SessionData {
  const session: SessionData = { ...bundle, loginAt: Date.now() };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  return session;
}

export function patchSessionTokens(accessToken: string, refreshToken: string, expiresIn: number) {
  const current = loadSession();
  if (!current) return null;
  const next: SessionData = { ...current, accessToken, refreshToken, expiresIn };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function destroySession() {
  localStorage.removeItem(STORAGE_KEY);
}
