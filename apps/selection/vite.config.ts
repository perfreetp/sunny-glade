import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));

// 选型比价子系统：独立 Vite 应用 + Module Federation 远程容器（端口 5174）
export default defineConfig({
  root,
  plugins: [
    react(),
    federation({
      name: 'selection',
      filename: 'remoteEntry.js',
      exposes: {
        './RemoteEntry': './src/remote-entry.ts',
      },
      // 容器协议模式：远程使用各自打包的 React 独立挂载，不与宿主共享 React，保证运行时与样式隔离
      manifest: false,
      dts: false,
    }),
  ],
  server: {
    port: 5311,
    strictPort: true,
    host: '127.0.0.1',
    cors: true,
    origin: 'http://127.0.0.1:5311',
  },
  preview: { port: 5311, strictPort: true, host: '127.0.0.1' },
  build: { outDir: path.resolve(root, 'dist'), emptyOutDir: true, target: 'es2020' },
});
