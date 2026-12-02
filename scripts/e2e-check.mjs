/**
 * 真实浏览器 E2E 验证（puppeteer-core + 系统 Chrome/Edge，无需下载浏览器）。
 * 前置：先 `npm run build` 并启动 `npm start`（mock 服务托管 dist，默认 127.0.0.1:8787）。
 * 运行：node scripts/e2e-check.mjs
 * 覆盖：首屏种子渲染 / Workbox SW 注册 / 草稿黄色校验且阻止提交 /
 *       合规示例→提交→自动同步→已同步 / 一键双人冲突演练→逐字段裁决→合并同步。
 */
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787';
const SHOT_DIR = path.join(os.tmpdir(), 'eco-e2e-shots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];
const executablePath = CANDIDATES.find((p) => fs.existsSync(p));
if (!executablePath) {
  console.error('未找到系统 Chrome/Edge，无法运行 E2E');
  process.exit(2);
}

let passed = 0;
let failed = 0;
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  ✅ ${name}`); }
  else { failed++; console.error(`  ❌ ${name} ${extra}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function clickByText(page, text, scope = 'button') {
  return page.evaluate((t, s) => {
    const el = [...document.querySelectorAll(s)].find((b) => (b.textContent || '').includes(t) && !b.disabled);
    if (el) { el.click(); return true; }
    return false;
  }, text, scope);
}
async function bodyHas(page, text, timeout = 15000) {
  await page.waitForFunction((t) => document.body.innerText.includes(t), { timeout }, text);
}

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eco-e2e-profile-'));
const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  userDataDir,
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

const consoleErrors = [];
page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(`console.error: ${m.text()}`);
});

try {
  console.log('\n[E2E 1] 首屏：项目列表 + 种子数据');
  await page.goto(BASE + '/', { waitUntil: 'networkidle0', timeout: 30000 });
  await bodyHas(page, '澜沧江源区高寒草地生态调查');
  await bodyHas(page, '若尔盖高原湿地植被监测');
  check('两个种子项目渲染', true);
  await page.screenshot({ path: path.join(SHOT_DIR, '01-projects.png'), fullPage: true });

  // Workbox SW 注册
  await sleep(2500);
  const sw = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    return reg ? { scope: reg.scope, hasActive: !!reg.active, scriptURL: reg.active?.scriptURL || reg.installing?.scriptURL || null } : null;
  });
  check('Workbox Service Worker 已注册', !!sw && /sw\.js$/.test(sw.scriptURL || ''), JSON.stringify(sw));
  await page.reload({ waitUntil: 'networkidle0' });
  await sleep(1500);
  const controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
  check('SW 已接管页面（离线壳生效前提）', controlled);

  console.log('\n[E2E 2] 问题草稿：黄色校验 + 阻止提交');
  await page.goto(BASE + '/#/record/rec-seed-q2-draft', { waitUntil: 'networkidle0' });
  await page.waitForSelector('.field-invalid', { timeout: 10000 });
  const invalidFields = await page.$$eval('.field-invalid', (els) => els.length);
  const invalidInputs = await page.$$eval('.input-invalid', (els) => els.length);
  check('存在标黄字段容器（缺项/超范围）', invalidFields >= 3, `field-invalid=${invalidFields}`);
  check('存在黄色高亮输入控件', invalidInputs >= 4, `input-invalid=${invalidInputs}`);
  await page.waitForSelector('.vs-errors');
  await page.screenshot({ path: path.join(SHOT_DIR, '02-draft-validation.png'), fullPage: true });

  const clicked = await clickByText(page, '校验并提交');
  check('点击提交按钮', clicked);
  await sleep(1000);
  const hashAfterBlock = page.url();
  const stillErrorSummary = await page.$('.vs-errors');
  check('校验失败后停留在录入页（不能提交）', hashAfterBlock.includes('/record/rec-seed-q2-draft') && !!stillErrorSummary, hashAfterBlock);

  console.log('\n[E2E 3] 一键合规示例 → 提交 → 自动/手动同步 → 已同步');
  const filled = await clickByText(page, '填入合规示例');
  check('点击填入合规示例', filled);
  await page.waitForSelector('.photo-preview', { timeout: 15000 });
  await sleep(500);
  await page.screenshot({ path: path.join(SHOT_DIR, '03-example-filled.png'), fullPage: true });
  const submitted = await clickByText(page, '校验并提交');
  check('合规数据点击提交', submitted);
  await page.waitForFunction(() => location.hash.includes('/quadrat/quad-002'), { timeout: 15000 });
  check('提交后跳回样方详情', true);
  // 等待该记录同步完成（启动自动同步/提交触发的同步含照片分块上传）
  await page.waitForFunction(() => document.body.innerText.includes('服务端版本 v'), { timeout: 45000 });
  const syncedText = await page.evaluate(() => document.body.innerText);
  check('记录显示已同步与服务端版本', /已同步（服务端版本 v\d+/.test(syncedText));

  console.log('\n[E2E 4] 一键双人冲突演练 → 逐字段裁决');
  await page.goto(BASE + '/#/sync', { waitUntil: 'networkidle0' });
  await bodyHas(page, '同步中心');
  await sleep(1000);
  await page.screenshot({ path: path.join(SHOT_DIR, '04-sync-center.png'), fullPage: true });
  const drillClicked = await clickByText(page, '一键演练');
  check('点击冲突演练按钮', drillClicked);
  await page.waitForFunction(() => location.hash.startsWith('#/conflict/'), { timeout: 70000 });
  await page.waitForSelector('.conflict-field-card', { timeout: 15000 });
  const diffCards = await page.$$eval('.conflict-field-card', (els) => els.length);
  const choiceCols = await page.$$eval('.choice-col', (els) => els.length);
  check('冲突页列出多个差异字段卡片', diffCards >= 4, `cards=${diffCards}`);
  check('每字段左右两列取值', choiceCols === diffCards * 2, `cols=${choiceCols}`);
  // 照片冲突诊断：本机 IDB Blob 缩略图（eager）+ 服务端分块合并图，等待两张都解码完成
  const photoInfo = await page.evaluate(async () => {
    const card = [...document.querySelectorAll('.conflict-field-card')].find((c) => c.textContent.includes('地表照片'));
    if (!card) return null;
    card.scrollIntoView({ block: 'center' });
    const deadline = Date.now() + 12000;
    while (Date.now() < deadline) {
      const imgs = [...card.querySelectorAll('img')];
      if (imgs.length >= 2 && imgs.every((i) => i.complete && i.naturalWidth > 0)) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    return {
      imgs: [...card.querySelectorAll('img')].map((i) => ({ cls: i.className, nw: i.naturalWidth, complete: i.complete, src: (i.src || '').slice(0, 70) })),
      missing: [...card.querySelectorAll('.choice-photo-missing')].map((e) => e.textContent),
    };
  });
  console.log('  [诊断] 地表照片冲突卡片：', JSON.stringify(photoInfo));
  const photoCards = await page.$$('.conflict-field-card');
  for (const c of photoCards) {
    const txt = await c.evaluate((el) => el.textContent || '');
    if (txt.includes('地表照片')) {
      await c.screenshot({ path: path.join(SHOT_DIR, '05b-photo-card.png') });
      break;
    }
  }
  const photoImgsOk = (photoInfo?.imgs || []).filter((i) => i.nw > 0).length;
  check('冲突中照片两侧均可显示（本机 Blob + 服务端分块合并图）', photoImgsOk >= 2, JSON.stringify(photoInfo));
  await page.screenshot({ path: path.join(SHOT_DIR, '05-conflict.png'), fullPage: true });

  // 未选时提交应被拦截
  await clickByText(page, '提交裁决并合并同步');
  await sleep(600);
  const stillConflict = page.url().includes('/conflict/');
  check('未逐条选择时不能提交裁决', stillConflict);

  // 全部保留本机 → 提交
  await clickByText(page, '全部保留本机');
  await sleep(300);
  const selected = await page.$$eval('.choice-col.selected', (els) => els.length);
  check('一键选择后所有字段列高亮', selected === diffCards, `selected=${selected}/${diffCards}`);
  await clickByText(page, '提交裁决并合并同步');
  await page.waitForFunction(() => location.hash.includes('/quadrat/quad-003'), { timeout: 30000 });
  await page.waitForFunction(() => document.body.innerText.includes('服务端版本 v3'), { timeout: 30000 });
  check('裁决合并后样方页显示服务端 v3', true);
  await page.screenshot({ path: path.join(SHOT_DIR, '06-resolved.png'), fullPage: true });

  // 服务端核验
  const health = await (await fetch(BASE + '/api/health')).json();
  const drillRec = await (await fetch(BASE + '/api/sync/records/rec-drill-conflict')).json();
  check('服务端记录数 ≥ 4', health.counts.records >= 4, JSON.stringify(health.counts));
  check('演练记录裁决后版本为 v3 且保留李梅盖度 68', drillRec.record?.version === 3 && drillRec.record.values.vegetationCover === 68,
    `v=${drillRec.record?.version} cover=${drillRec.record?.values?.vegetationCover}`);

  console.log('\n[E2E 5] 模板新版本另存编辑器可打开');
  await page.goto(BASE + '/#/templates', { waitUntil: 'networkidle0' });
  await bodyHas(page, '调查方法模板');
  await clickByText(page, '另存为新版本');
  await page.waitForSelector('.modal', { timeout: 8000 });
  const editorFields = await page.$$eval('.diff-editor-field', (els) => els.length);
  check('新版本编辑器列出全部模板字段', editorFields >= 9, `fields=${editorFields}`);
  await page.screenshot({ path: path.join(SHOT_DIR, '07-template-editor.png'), fullPage: true });

  const realErrors = consoleErrors.filter((e) => !/Failed to load resource|favicon|net::ERR/.test(e));
  check('浏览器无未捕获脚本错误', realErrors.length === 0, realErrors.slice(0, 5).join(' | '));

  console.log(`\n截图目录：${SHOT_DIR}`);
  console.log(`════════ E2E 结果：${passed} 通过，${failed} 失败 ════════`);
} catch (e) {
  failed++;
  console.error('E2E 异常：', e);
  try { await page.screenshot({ path: path.join(SHOT_DIR, 'error.png'), fullPage: true }); } catch { /* ignore */ }
} finally {
  await browser.close();
  try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
  setTimeout(() => process.exit(failed ? 1 : 0), 300);
}
