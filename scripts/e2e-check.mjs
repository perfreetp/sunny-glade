/**
 * 端到端校验（playwright-core + 本机 Chrome/Edge）
 * 用法：node scripts/e2e-check.mjs
 * 阶段一：搭建器（BASE，默认 http://127.0.0.1:5180）
 * 阶段二：导出的独立页面（EXPORT_BASE，默认 http://127.0.0.1:8091）
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDefaultSchema, getRect } from '../src/lib/builder/schema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SHOT_DIR = path.join(ROOT, 'scripts', 'e2e-shots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const BASE = process.env.BASE || 'http://127.0.0.1:5173';
const EXPORT_BASE = process.env.EXPORT_BASE || 'http://127.0.0.1:8080';
const CHROME_CANDIDATES = [
	'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
	'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
	'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
	'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
];
const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));

const results = [];
function check(name, cond, extra = '') {
	results.push({ name, ok: !!cond, extra });
	console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ::  ' + extra : ''}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function shot(page, name) {
	try {
		await page.screenshot({ path: path.join(SHOT_DIR, name + '.png'), fullPage: false });
	} catch {}
}

async function dragMouse(page, from, to, steps = 12) {
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(to.x, to.y, { steps });
	await sleep(120);
	await page.mouse.up();
}

async function runBuilder(browser) {
	const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
	const page = await context.newPage();
	const consoleErrors = [];
	page.on('console', (m) => {
		if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 300));
	});
	page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + e.message.slice(0, 300)));

	await page.goto(BASE + '/', { waitUntil: 'networkidle' });
	await page.waitForSelector('[data-palette-type]', { timeout: 15000 });
	await sleep(800);

	// 1. 组件栏 7 类
	const paletteCount = await page.locator('[data-palette-type]').count();
	check('左侧组件栏包含 7 类控件', paletteCount === 7, `count=${paletteCount}`);
	for (const t of ['text', 'select', 'radio', 'date', 'image', 'note', 'columns']) {
		check(`组件栏存在 ${t}`, (await page.locator(`[data-palette-type="${t}"]`).count()) === 1);
	}

	// 2. 默认画布渲染（8 顶层 + 分栏内 2 = 10 个卡片）
	await page.waitForSelector('.canvas-surface .cnode', { timeout: 10000 });
	const initialCards = await page.locator('.canvas-surface .cnode').count();
	check('默认示例画布渲染 10 个节点卡片', initialCards === 10, `count=${initialCards}`);
	const bindBadges = await page.locator('.cnode .fc-bind').count();
	check('画布节点显示绑定字段徽章', bindBadges >= 4, `badges=${bindBadges}`);
	await shot(page, '01-initial');

	// 坐标映射：设计坐标 -> 客户端坐标
	const mapDesign = async (dx, dy) =>
		page.evaluate(
			([dx, dy]) => {
				const s = document.querySelector('.canvas-surface').getBoundingClientRect();
				const scale = s.width / 960;
				return { x: s.left + dx * scale, y: s.top + dy * scale };
			},
			[dx, dy]
		);

	// 3. 拖拽时吸附参考线 + 落点框（对齐“意向分区”的左边/顶边），同时落点与该控件重叠
	const schema = createDefaultSchema();
	const zone = schema.nodes.find((n) => n.type === 'select');
	const zr = getRect(zone);
	const alignPoint = await mapDesign(zr.x + zr.w / 2, zr.y + 20); // 新文本候选左/上边对齐 zone
	const paletteText = page.locator('[data-palette-type="text"]').first();
	const pb = await paletteText.boundingBox();
	await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2);
	await page.mouse.down();
	// 先扫过画布中部触发多种吸附
	const sweep = await mapDesign(480, 300);
	await page.mouse.move(sweep.x, sweep.y, { steps: 10 });
	await sleep(100);
	await page.mouse.move(alignPoint.x, alignPoint.y, { steps: 10 });
	await sleep(250);
	const guideV = await page.locator('.guide-v').count();
	const guideH = await page.locator('.guide-h').count();
	const candBad = await page.locator('.drop-cand.bad').count();
	const candOk = await page.locator('.drop-cand.ok').count();
	check('拖动中显示竖向吸附参考线', guideV >= 1, `guide-v=${guideV}`);
	check('拖动中显示横向吸附参考线', guideH >= 1, `guide-h=${guideH}`);
	check('重叠落点显示红色拦截框', candBad === 1 && candOk === 0, `bad=${candBad} ok=${candOk}`);
	await shot(page, '02-snap-overlap');
	await page.mouse.up();
	await page.waitForSelector('.toast.error', { timeout: 4000 });
	const overlapToast = await page.locator('.toast.error').first().innerText();
	check('重叠放置被拦住并提示', /重叠|拦住/.test(overlapToast), overlapToast.slice(0, 80));
	const cardsAfterBlock = await page.locator('.canvas-surface .cnode').count();
	check('被拦截后没有新增控件', cardsAfterBlock === initialCards, `before=${initialCards} after=${cardsAfterBlock}`);
	await sleep(1200);

	// 4. 拖入分栏容器（日期控件嵌套）
	const paletteDate = page.locator('[data-palette-type="date"]').first();
	const db = await paletteDate.boundingBox();
	const colBody = page.locator('.cnode-col .col-body').first();
	const cb = await colBody.boundingBox();
	await dragMouse(
		page,
		{ x: db.x + db.width / 2, y: db.y + db.height / 2 },
		{ x: cb.x + cb.width * 0.5, y: cb.y + cb.height / 2 }
	);
	await sleep(400);
	const embeddedCount = await page.locator('.cnode-col .cnode.embedded').count();
	check('控件可拖入分栏容器嵌套（子控件 2 -> 3）', embeddedCount === 3, `embedded=${embeddedCount}`);
	const colBadge = await page.locator('.cnode-col .badge.gray').first().innerText();
	check('容器子控件计数更新', /3\s*个子控件/.test(colBadge), colBadge);
	const cardsAfterNest = await page.locator('.canvas-surface .cnode').count();
	check('嵌套后画布卡片总数 11', cardsAfterNest === 11, `count=${cardsAfterNest}`);
	await shot(page, '03-nested-in-columns');

	// 5. 选中控件 -> 属性面板改标题 -> 画布同步
	await page.locator('.cnode-field[data-node-id]').first().click();
	await sleep(200);
	const titleInput = page.locator('.props .props-body .field').first().locator('.input');
	await titleInput.fill('摊位名称（E2E改）');
	await sleep(300);
	const canvasTitle = await page.locator('.cnode-field').first().locator('.fc-title').innerText();
	check('属性面板改标题后画布同步', canvasTitle.includes('摊位名称（E2E改）'), canvasTitle);

	// 占位提示编辑 -> 画布 input placeholder 同步
	const placeholderField = page.locator('.props .props-body .field').filter({ hasText: '占位提示' }).first();
	await placeholderField.locator('input.input').fill('E2E占位提示文案');
	await sleep(200);
	const canvasPlaceholder = await page.locator('.cnode-field').first().locator('input').getAttribute('placeholder');
	check('属性面板改占位后画布同步', canvasPlaceholder === 'E2E占位提示文案', canvasPlaceholder || 'null');

	// 改宽度滑块（选中第一个根字段，宽度 50 -> 75）
	const widthSlider = page.locator('[data-testid="width-slider"]').first();
	await widthSlider.focus();
	await widthSlider.fill('75');
	await widthSlider.dispatchEvent('input');
	await sleep(200);
	const firstCardWidth = await page.locator('.cnode-field').first().evaluate((el) => el.getBoundingClientRect().width);
	const surfaceRect = await page.locator('.canvas-surface').evaluate((el) => el.getBoundingClientRect().width);
	const expectedW = Math.round((75 / 100) * 912 * (surfaceRect / 960));
	check('宽度属性生效（约 75% 画布宽）', Math.abs(firstCardWidth - expectedW) < 6, `card=${Math.round(firstCardWidth)} expect~${expectedW}`);

	// 必填开关存在且可切
	const reqSwitch = page.locator('.props .switch input[type="checkbox"]').first();
	check('属性面板有必填开关', (await reqSwitch.count()) === 1);

	// 绑定下拉存在且含四个核心字段
	const bindOptions = await page.locator('[data-testid="bind-select"] option').allInnerTexts();
	check('绑定下拉含摊位名字段', bindOptions.some((o) => o.includes('摊位名')));
	check('绑定下拉含社团名字段', bindOptions.some((o) => o.includes('社团名')));
	check('绑定下拉含分区字段', bindOptions.some((o) => o.includes('分区')));
	check('绑定下拉含期望尺寸字段', bindOptions.some((o) => o.includes('期望尺寸')));

	// 5b. 点击组件栏新增一个文本控件，并在属性面板把它绑定到 contactName（验证面板绑定链路）
	await page.click('[data-palette-type="text"]');
	await sleep(250);
	const bindSelect = page.locator('[data-testid="bind-select"]');
	await bindSelect.waitFor({ timeout: 4000 });
	await bindSelect.selectOption({ value: 'contactName' });
	await sleep(250);
	const selectedBindBadge = await page.locator('.cnode-field.selected .fc-bind').count();
	check('面板绑定字段后选中节点显示绑定徽章', selectedBindBadge >= 1, `badges=${selectedBindBadge}`);
	const bindValueAfter = await bindSelect.inputValue();
	check('绑定下拉值为 contactName', bindValueAfter === 'contactName', bindValueAfter);

	// 6. 预览：填写绑定字段并提交，结果 JSON 带键值
	await page.locator('[data-testid="open-preview"]').click();
	await page.waitForSelector('.modal-xl .form-page', { timeout: 5000 });
	await sleep(400);
	const previewTitle = await page.locator('.modal-xl .form-page').first().locator('.fc-title').first().innerText();
	check('预览与画布同步标题', previewTitle.includes('摊位名称（E2E改）'), previewTitle);

	// 摊位名标题已在属性面板改过，按标签定位；社团名占位未改
	const boothItem = page.locator('.modal .form-item').filter({ hasText: '摊位名称（E2E改）' }).first();
	await boothItem.locator('input.fc-input').fill('星屑测试摊');
	await page.fill('.modal .fc-input[placeholder="例如：幻创同人社"]', '幻创测试社');
	// 5b 中新增并绑定 contactName 的文本控件（默认占位“请输入内容”）
	await page.fill('.modal .fc-input[placeholder="请输入内容"]', '新绑定联系人值');
	await page.selectOption('.modal-xl select.fc-input', { label: 'A区 · 原创同人' });
	await page.click('.modal label.fc-radio:has-text("2×1 双连位")');
	// 默认示例中绑定 buildDate 的“布展日期”（分栏里还可能有一个未绑定日期，按标题定位）
	const buildDateItem = page.locator('.modal .form-item').filter({ hasText: '布展日期' }).first();
	await buildDateItem.locator('input[type="date"]').fill('2026-12-20');
	await page.fill('.modal .fc-input[placeholder="用于审核与现场联络"]', '13800138000');
	await shot(page, '04-preview-filled');
	await page.locator('[data-testid="preview-submit"]').click();
	try {
		await page.waitForSelector('[data-testid="preview-result-json"]', { timeout: 6000 });
	} catch (e) {
		const errs = await page.locator('.field-error.show').allInnerTexts();
		const tsts = await page.locator('.toast').allInnerTexts();
		console.log('提交后诊断 -> field errors:', JSON.stringify(errs), '| toasts:', JSON.stringify(tsts));
		await shot(page, '04b-submit-failed');
		throw e;
	}
	const resultJson = await page.locator('[data-testid="preview-result-json"]').innerText();
	const parsed = JSON.parse(resultJson);
	check('提交结果含 boothName 绑定值', parsed.boothName === '星屑测试摊', resultJson.slice(0, 200));
	check('提交结果含 clubName 绑定值', parsed.clubName === '幻创测试社');
	check('提交结果含 zone 绑定值', parsed.zone === 'A区 · 原创同人');
	check('提交结果含 expectedSize 绑定值', parsed.expectedSize === '2×1 双连位');
	check('提交结果含 buildDate', parsed.buildDate === '2026-12-20');
	check('提交结果含 contactPhone', parsed.contactPhone === '13800138000');
	check('面板新绑定的控件以 contactName 键进入结果', parsed.contactName === '新绑定联系人值', `contactName=${parsed.contactName}`);
	await shot(page, '05-preview-result');

	// 关闭预览
	await page.locator('.modal-mask .modal-head .icon-btn').first().click();
	await sleep(300);

	// 7. 版本保存 / 列表 / 对比
	await page.locator('[data-testid="open-versions"]').click();
	await page.waitForSelector('[data-testid="version-name-input"]', { timeout: 5000 });
	await page.fill('[data-testid="version-name-input"]', 'E2E验证版');
	await page.locator('[data-testid="save-version"]').click();
	await sleep(500);
	const versionCards = await page.locator('.version-card').count();
	check('保存后版本列表有 2 个版本', versionCards === 2, `cards=${versionCards}`);
	await shot(page, '06-versions');
	// 关闭版本弹窗（Esc）
	await page.keyboard.press('Escape');
	await sleep(300);

	await page.locator('[data-testid="open-compare"]').click();
	await page.waitForSelector('.diff-card', { timeout: 6000 });
	await sleep(300);
	const diffCards = await page.locator('.diff-card').count();
	const diffSummary = (await page.locator('.diff-summary').innerText()).replace(/\s+/g, ' ');
	const countMatch = diffSummary.match(/\+\s*(\d+)\s*新增\s*-\s*(\d+)\s*删除\s*~\s*(\d+)\s*修改/);
	check('版本对比渲染差异条目', diffCards >= 1, `diffCards=${diffCards}`);
	check('种子版与保存版为字段级差异（+2 新增 -0 删除 ~1 修改）', !!countMatch && countMatch[1] === '2' && countMatch[2] === '0' && countMatch[3] === '1', diffSummary);
	const comparePanes = await page.locator('.compare-pane .form-page').count();
	check('对比弹窗有双栏并排预览', comparePanes === 2, `panes=${comparePanes}`);
	await shot(page, '07-compare');
	await page.keyboard.press('Escape');
	await sleep(300);

	// 8. 导出弹窗：触发 /api/export 写盘
	const exportResponsePromise = page.waitForResponse((r) => r.url().includes('/api/export') && r.request().method() === 'POST', { timeout: 15000 });
	await page.locator('[data-testid="open-export"]').click();
	const exportRes = await exportResponsePromise;
	const exportBody = await exportRes.json();
	check('导出接口返回 ok 与文件列表', exportBody.ok === true && exportBody.fileCount >= 8, JSON.stringify({ ok: exportBody.ok, n: exportBody.fileCount }));
	await page.waitForSelector('[data-testid="export-result"]', { timeout: 8000 });
	await sleep(800);
	await shot(page, '08-export');
	await page.keyboard.press('Escape');

	// 控制台错误检查（忽略 favicon / 开发期 HMR 噪音）
	const realErrors = consoleErrors.filter((t) => !/favicon|Failed to load resource|hmr|websocket/i.test(t));
	check('搭建器运行无未捕获控制台错误', realErrors.length === 0, realErrors.slice(0, 3).join(' | '));

	await context.close();
	return { exportBody };
}

async function runExportPage(browser) {
	const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
	const page = await context.newPage();
	const pageErrors = [];
	page.on('pageerror', (e) => pageErrors.push(e.message));

	await page.goto(EXPORT_BASE + '/', { waitUntil: 'networkidle' });
	await page.waitForSelector('#form-root .f-label', { timeout: 10000 });
	const labelCount = await page.locator('#form-root .f-label').count();
	check('导出页渲染字段标签（>=6）', labelCount >= 6, `labels=${labelCount}`);
	const cols = await page.locator('#form-root .form-cols').count();
	check('导出页保留分栏布局', cols >= 1, `cols=${cols}`);
	await shot(page, '09-export-page');

	// 填写全部必填：按顺序填文本/日期/电话/邮箱等输入
	const textInputs = page.locator('#form-root .f-input[type="text"], #form-root .f-input[type="tel"], #form-root .f-input[type="email"]');
	const nText = await textInputs.count();
	for (let i = 0; i < nText; i++) {
		await textInputs.nth(i).fill(`导出页填写${i + 1}`);
	}
	// 第一个文本框对应摊位名（默认 schema 顺序），改成可断言值
	await page.locator('#form-root .f-input[data-node-id]').first().fill('导出摊-星屑');
	const dateInputs = page.locator('#form-root .f-input[type="date"]');
	const nDate = await dateInputs.count();
	for (let i = 0; i < nDate; i++) await dateInputs.nth(i).fill('2026-12-21');
	const selects = page.locator('#form-root select.f-input');
	const nSel = await selects.count();
	for (let i = 0; i < nSel; i++) {
		const opts = await selects.nth(i).locator('option').count();
		if (opts > 1) await selects.nth(i).selectOption({ index: 1 });
	}
	const radioGroups = page.locator('#form-root .f-radios');
	const nGroups = await radioGroups.count();
	for (let i = 0; i < nGroups; i++) {
		await radioGroups.nth(i).locator('label.f-radio').first().click();
	}
	await shot(page, '10-export-filled');

	await page.click('#submit-btn');
	await page.waitForSelector('#result-panel.show', { timeout: 8000 });
	const resultText = await page.locator('#result-json').innerText();
	const data = JSON.parse(resultText);
	check('导出页提交结果含摊位名键 boothName', data.boothName === '导出摊-星屑', resultText.slice(0, 200));
	check('导出页提交结果含社团名', typeof data.clubName === 'string' && data.clubName.includes('导出页填写'));
	check('导出页提交结果含分区', !!data.zone);
	check('导出页提交结果含期望尺寸', !!data.expectedSize);
	await shot(page, '11-export-result');
	await sleep(500);

	// 服务端落盘校验
	const dbPath = path.join(ROOT, 'exports', 'booth-app', 'data', 'submissions.json');
	check('本地 submissions.json 已生成', fs.existsSync(dbPath));
	if (fs.existsSync(dbPath)) {
		const db = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
		check('submissions.json 至少 1 条记录', Array.isArray(db) && db.length >= 1, `count=${db.length}`);
		const last = db[db.length - 1];
		check('落盘记录含 data.boothName', last && last.data && last.data.boothName === '导出摊-星屑', JSON.stringify(last?.data?.boothName));
		check('落盘记录含 receivedAt 与 id', !!(last?.id && last?.receivedAt));
	}
	const api = await (await fetch(EXPORT_BASE + '/api/submissions')).json();
	check('GET /api/submissions 可读取本地记录', api.ok === true && api.count >= 1, `count=${api.count}`);
	check('导出页无页面脚本错误', pageErrors.length === 0, pageErrors.join(' | '));

	await context.close();
}

async function main() {
	if (!executablePath) throw new Error('未找到 Chrome/Edge 可执行文件');
	console.log('使用浏览器:', executablePath);
	const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
	try {
		await runBuilder(browser);
		await runExportPage(browser);
	} finally {
		await browser.close();
	}
	const failed = results.filter((r) => !r.ok);
	console.log(`\n===== E2E 结果：${results.length - failed.length}/${results.length} 通过 =====`);
	if (failed.length) {
		console.log('失败项：');
		for (const f of failed) console.log(' -', f.name, f.extra);
		process.exit(1);
	}
}

main().catch((e) => {
	console.error('E2E 脚本异常:', e);
	process.exit(2);
});
