/**
 * Workbox Service Worker（injectManifest 模式，由 vite-plugin-pwa 打包并注入 __WB_MANIFEST）。
 * 职责：
 *  - 预缓存应用外壳（React/CSS/图标/index.html），现场无信号时整站可打开
 *  - 服务端照片 GET：CacheFirst（冲突并排查看对方照片时，看过一次即可离线复查）
 *  - 其余 /api 同步流量一律 NetworkOnly，绝不缓存业务数据
 *  - 支持新版本 SW 等待后跳过等待并通知页面刷新
 */
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';
import { NetworkOnly, CacheFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// 服务端照片字节：缓存优先（仅 GET；照片原文件在 IndexedDB 另有本地副本）
registerRoute(
  ({ request, url }) => request.method === 'GET' && url.pathname.startsWith('/api/photos/'),
  new CacheFirst({
    cacheName: 'eco-server-photos',
    plugins: [
      new ExpirationPlugin({ maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30, purgeOnQuotaError: true }),
    ],
  }),
);

// 其他 API（模板、批量同步、裁决、分块会话）：永远走网络
registerRoute(
  ({ url }) => url.pathname.startsWith('/api/'),
  new NetworkOnly(),
);

// 导航请求（hash 路由下实际只有 /）：使用预缓存的 index.html 离线兜底
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html')));

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
