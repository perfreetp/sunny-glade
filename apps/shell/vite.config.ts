import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));

// 门户 Shell：本身不暴露远程模块，只作为 Module Federation 宿主，
// 按哈希路由与菜单按需 loadRemote 三个独立远程容器。
export default defineConfig({
  root,
  plugins: [react()],
  server: {
    port: 5310,
    strictPort: true,
    host: '127.0.0.1',
    cors: true,
  },
  preview: { port: 5310, strictPort: true, host: '127.0.0.1' },
  build: {
    outDir: path.resolve(root, 'dist'),
    emptyOutDir: true,
    target: 'es2020',
  },
});
