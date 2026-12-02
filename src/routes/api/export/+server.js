import { json } from '@sveltejs/kit';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { generateExport } from '$lib/export/generate.js';
import { createZip } from '$lib/export/zip.js';

/**
 * POST /api/export  { schema }
 * 把导出源码写入 <workspace>/exports/booth-app/，并生成 exports/booth-app.zip。
 * 运营/评测可直接：node exports/booth-app/server.js
 */
export async function POST({ request }) {
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ ok: false, error: '请求体不是合法 JSON' }, { status: 400 });
	}
	const schema = body?.schema;
	if (!schema || !Array.isArray(schema.nodes)) {
		return json({ ok: false, error: '缺少 schema.nodes' }, { status: 400 });
	}

	try {
		const projectRoot = process.cwd();
		const exportDir = path.join(projectRoot, 'exports', 'booth-app');
		const zipPath = path.join(projectRoot, 'exports', 'booth-app.zip');

		const files = generateExport(schema);
		mkdirSync(exportDir, { recursive: true });
		for (const [name, content] of Object.entries(files)) {
			const target = path.join(exportDir, name);
			mkdirSync(path.dirname(target), { recursive: true });
			writeFileSync(target, content, 'utf8');
		}
		const zipBytes = createZip(files);
		writeFileSync(zipPath, Buffer.from(zipBytes));

		return json({
			ok: true,
			dir: exportDir,
			zip: zipPath,
			fileCount: Object.keys(files).length,
			files: Object.keys(files)
		});
	} catch (err) {
		console.error('导出失败', err);
		return json({ ok: false, error: String(err?.message || err) }, { status: 500 });
	}
}
