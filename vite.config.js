import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// 不使用 @vitejs/plugin-react：Vite 内置 esbuild 即可完成 JSX automatic 转换，
// 避免额外 Babel 依赖树（离线/受限 registry 环境下更稳）。
export default defineConfig({
  esbuild: {
    jsx: 'automatic',
  },
  plugins: [
    VitePWA({
      // injectManifest：我们自己写 Workbox SW（src/sw.js），插件负责打包并注入预缓存清单
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'autoUpdate',
      injectRegister: false, // 由 main.jsx 用 workbox-window 手动注册，便于控制更新提示
      manifest: {
        name: '生态调查野外离线采集系统',
        short_name: '野外采集',
        description: '面向生态调查队采样员的野外方法流程离线采集：模板校验、IndexedDB 离线存储、Workbox 离线壳、联网批量同步与字段级冲突裁决。',
        lang: 'zh-CN',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#eef3ec',
        theme_color: '#2f7d4f',
        categories: ['productivity', 'utilities'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,json}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      // 开发时同源 /api 由 Vite 代理到模拟服务（端口可由 API_PORT 指定，默认 8787）
      '/api': {
        target: `http://127.0.0.1:${process.env.API_PORT || 8787}`,
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${process.env.API_PORT || 8787}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2000,
  },
});
