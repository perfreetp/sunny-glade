import { create } from 'zustand';
import type { TokenBundle, User } from '../api/types';
import {
  loadSession, persistSession, destroySession, subscribe, postMessage,
} from '../api/session';
import { setAccessToken } from '../api/http';
import * as api from '../api/endpoints';

interface AuthState {
  user: User | null;
  refreshToken: string | null;
  initialized: boolean;
  init: () => () => void;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  applyRemoteRefresh: (t: { accessToken: string; refreshToken: string; expiresIn: number }) => void;
  applyRemoteLogout: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: loadSession()?.user ?? null,
  refreshToken: loadSession()?.refreshToken ?? null,
  initialized: false,

  init: () => {
    const unsub = subscribe((m) => {
      if (m.type === 'refresh') get().applyRemoteRefresh(m);
      if (m.type === 'logout') get().applyRemoteLogout();
      if (m.type === 'login') {
        setAccessToken(m.session.accessToken);
        set({ user: m.session.user, refreshToken: m.session.refreshToken });
      }
    });
    set({ initialized: true });
    return unsub;
  },

  signIn: async (username, password) => {
    const bundle: TokenBundle = await api.login(username, password);
    const session = persistSession(bundle);
    postMessage({ type: 'login', session });
    set({ user: bundle.user, refreshToken: bundle.refreshToken });
  },

  signOut: async () => {
    const rt = get().refreshToken;
    if (rt) await api.logout(rt);
    destroySession();
    postMessage({ type: 'logout', reason: '主动退出' });
    set({ user: null, refreshToken: null });
  },

  // 另一页签刷新成功：同步内存令牌，本页后续请求直接用新令牌
  applyRemoteRefresh: ({ accessToken, refreshToken, expiresIn }) => {
    const session = loadSession();
    if (!session) return;
    persistSession({ ...session, accessToken, refreshToken, expiresIn });
    setAccessToken(accessToken);
  },

  // 另一页签退出：本页立即清空登录态（路由守卫随之跳回登录页）
  applyRemoteLogout: () => {
    setAccessToken(null);
    destroySession();
    set({ user: null, refreshToken: null });
  },
}));
