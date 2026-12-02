/**
 * 预生成导出产物：node scripts/generate-demo-export.mjs
 * 用内置示例页面（含全部 7 类控件、分栏嵌套、四个核心字段绑定）生成
 * exports/booth-app/ 与 exports/booth-app.zip，便于直接起服务验证。
 * 搭建器内点击「导出源码」会用当前编辑中的 schema 覆盖同一目录。
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateExport } from '../src/lib/export/generate.js';
import { createZip } from '../src/lib/export/zip.js';
import { createDefaultSchema } from '../src/lib/builder/schema.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'exports', 'booth-app');
const zipPath = path.join(root, 'exports', 'booth-app.zip');

const schema = createDefaultSchema();
const files = generateExport(schema);

mkdirSync(outDir, { recursive: true });
for (const [name, content] of Object.entries(files)) {
	const target = path.join(outDir, name);
	mkdirSync(path.dirname(target), { recursive: true });
	writeFileSync(target, content, 'utf8');
}
writeFileSync(zipPath, Buffer.from(createZip(files)));

console.log('[seed-export] 已生成', Object.keys(files).length, '个文件 ->', outDir);
console.log('[seed-export] ZIP ->', zipPath);
console.log('[seed-export] 运行: node', path.join(outDir, 'server.js'));
