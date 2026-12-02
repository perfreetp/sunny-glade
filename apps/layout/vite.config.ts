import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));

// 教室布局子系统：独立 MF 远程容器（端口 5175）
export default defineConfig({
  root,
  plugins: [
    react(),
    federation({
      name: 'layout',
      filename: 'remoteEntry.js',
      exposes: {
        './RemoteEntry': './src/remote-entry.ts',
      },
      manifest: false,
      dts: false,
    }),
  ],
  server: {
    port: 5312,
    strictPort: true,
    host: '127.0.0.1',
    cors: true,
    origin: 'http://127.0.0.1:5312',
  },
  preview: { port: 5312, strictPort: true, host: '127.0.0.1' },
  build: { outDir: path.resolve(root, 'dist'), emptyOutDir: true, target: 'es2020' },
});
