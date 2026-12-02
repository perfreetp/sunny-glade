import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import path from 'node:path';

// SvelteKit 3：配置直接传给 sveltekit() 插件（不再使用 svelte.config.js）
// Kit 3 默认改用 #lib；本项目沿用 $lib 导入，这里显式补回别名。
const libDir = path.resolve(import.meta.dirname, 'src', 'lib');

export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter(),
			alias: {
				$lib: libDir,
				'$lib/*': path.join(libDir, '*')
			}
		})
	],
	resolve: {
		alias: {
			$lib: libDir
		}
	},
	server: {
		host: '127.0.0.1',
		port: 5173,
		// 若 5173 被占用则自动顺延端口，避免 dev 启动直接失败
		strictPort: false,
		watch: {
			ignored: ['**/exports/**', '**/build/**', '**/.svelte-kit/**', '**/node_modules/**']
		}
	}
});
