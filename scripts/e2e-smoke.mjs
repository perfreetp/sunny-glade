// 端到端冒烟：使用系统 Chrome + playwright-core 验证完整业务链路与 MF 加载/降级。
// 运行：node scripts/e2e-smoke.mjs
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SHOT_DIR = path.join(__dirname, '..', 'e2e-shots');
mkdirSync(SHOT_DIR, { recursive: true });

const BASE = process.env.E2E_BASE || 'http://127.0.0.1:5310';
const API = 'http://127.0.0.1:8180';
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const results = [];
function check(name, cond, extra = '') {
  results.push({ name, ok: !!cond, extra: String(extra).slice(0, 300) });
  console.log(`${cond ? 'PASS' : 'FAIL'} - ${name}${extra ? ` | ${String(extra).slice(0, 160)}` : ''}`);
}

const consoleErrors = [];
const pageErrors = [];

async function shot(page, name) {
  try { await page.screenshot({ path: path.join(SHOT_DIR, `${name}.png`), fullPage: false }); } catch { /* noop */ }
}

async function login(page, accountClass) {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('.login-card', { timeout: 30000 });
  if (accountClass) await page.click(`.demo-account${accountClass}`);
  await page.click('.login-submit');
  await page.waitForSelector('.shell-app', { timeout: 45000 });
  await page.waitForSelector('.dash-hero', { timeout: 20000 });
}

async function main() {
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });
  const context = await browser.newContext({ viewport: { width: 1680, height: 1050 } });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 400)); });
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 500)));

  // ---------- 1. 总务登录 + 工作台 ----------
  try {
    await login(page, '.demo-general');
    await shot(page, '01-dashboard');
    const headerBudget = await page.locator('.context-budget-value').innerText();
    check('zwc 登录后进入门户工作台', await page.locator('.dash-subs .sub-card').count() === 3);
    check('头部显示预算余额', /¥/.test(headerBudget), headerBudget);
  } catch (e) { check('总务登录/工作台', false, e.message); await shot(page, 'err-login'); }

  // ---------- 2. 选型比价：筛选 + 超预算拦截 + 正常加入 ----------
  try {
    await page.click('a.nav-item[href="#/selection"]');
    await page.waitForSelector('.rsel-root .rs-product-card', { timeout: 90000 });
    await page.waitForTimeout(2000);
    await shot(page, '02-selection');
    check('选型远程容器加载并渲染比价卡片', await page.locator('.rs-product-card').count() > 0, `cards=${await page.locator('.rs-product-card').count()}`);

    // 主题隔离：选型子系统切换为紫罗兰，根节点 CSS 变量立即变化
    const accentSelBefore = await page.locator('.rsel-root').evaluate((el) => getComputedStyle(el).getPropertyValue('--edu-accent').trim());
    await page.click('.theme-swatch[title="紫罗兰"]');
    await page.waitForTimeout(300);
    const accentSelAfter = await page.locator('.rsel-root').evaluate((el) => getComputedStyle(el).getPropertyValue('--edu-accent').trim());
    check('选型子系统主题色独立切换（紫）', /#7c3aed/i.test(accentSelAfter), `${accentSelBefore} -> ${accentSelAfter}`);

    await page.click('.rs-cat-tab:has-text("课桌椅")');
    await page.locator('.rs-select-wrap select').nth(1).selectOption('g1');
    await page.waitForTimeout(1200);
    const countText = await page.locator('.rs-result-count').innerText();
    const firstTitle = await page.locator('.rs-product-card:first-child .rs-pc-title-row h3').innerText();
    check('学科/年级/品类筛选生效（课桌椅+一年级）', /共\s*[1-9]\d*\s*个规格品/.test(countText) && /小学/.test(firstTitle), `${countText} / ${firstTitle}`);
    await shot(page, '03-selection-filter');

    // 超预算当场拦截
    const qtyInput = page.locator('.rs-product-card:first-child .rs-qty-stepper input');
    await qtyInput.fill('9999');
    await page.click('.rs-product-card:first-child .rs-add-btn');
    await page.waitForSelector('.rs-modal-budget', { timeout: 10000 });
    const modalText = await page.locator('.rs-modal-budget').innerText();
    check('超预算当场拦截弹窗出现且含差额', modalText.includes('超出批次预算') && modalText.includes('超出差额') && /¥[\d,]+/.test(modalText), modalText.replace(/\n/g, ' ').slice(0, 220));
    await shot(page, '04-budget-block');
    await page.click('.rs-modal-foot .rs-btn-ghost:has-text("返回调整数量")');
    await page.waitForTimeout(300);

    // 正常加入 2 件（默认最低价供应商）
    await qtyInput.fill('2');
    await page.click('.rs-product-card:first-child .rs-add-btn');
    await page.waitForSelector('.edu-toast-success', { timeout: 20000 });
    const toastMsg = await page.locator('.edu-toast-success .edu-toast-msg').first().innerText();
    check('正常加入批次成功并 Toast', toastMsg.includes('已加入批次'), toastMsg);
    await page.waitForTimeout(800);
    check('右侧批次清单出现明细', await page.locator('.rs-bp-item').count() > 0, `bpItems=${await page.locator('.rs-bp-item').count()}`);
    await shot(page, '05-added-batch');
  } catch (e) { check('选型比价流程', false, e.message); await shot(page, 'err-selection'); }

  // ---------- 3. 教室布局：种子违规标红 + 快速放置 + 自动保存 + 拖拽 ----------
  try {
    await page.click('a.nav-item[href="#/layout"]');
    await page.waitForSelector('.rlay-root .rl-plan-svg', { timeout: 90000 });
    await page.waitForTimeout(2500);
    await shot(page, '06-layout-seed');
    const flagged = await page.locator('.rl-inst-flagged').count();
    const canvasStatus = await page.locator('.rl-canvas-status').innerText();
    const accentLayout = await page.locator('.rlay-root').evaluate((el) => getComputedStyle(el).getPropertyValue('--edu-accent').trim());
    check('布局子系统主题色未被选型污染（默认青 #0d9488）', /#0d9488/i.test(accentLayout), accentLayout);
    check('种子布局不合规教具标红（通道/前排距）', flagged >= 2, `flagged=${flagged} status=${canvasStatus}`);
    check('合规面板列出违规项', await page.locator('.rl-violation').count() >= 2, `violations=${await page.locator('.rl-violation').count()}`);

    await page.locator('.rl-violation').first().click();
    await page.waitForTimeout(400);
    check('点击违规项可选中对应教具', await page.locator('.rl-inst-selected').count() >= 1);

    const before = await page.locator('.rl-inst').count();
    await page.locator('.rl-pal-add').first().click();
    await page.waitForTimeout(600);
    const afterQuick = await page.locator('.rl-inst').count();
    check('点击清单 + 可放置教具到平面', afterQuick === before + 1, `before=${before} after=${afterQuick}`);

    await page.waitForSelector('.rl-save-saved', { timeout: 12000 });
    check('布局防抖自动保存成功', true);
    await shot(page, '07-layout-added');

    // HTML5 拖拽：从清单拖一个未耗尽项到 SVG 中央
    try {
      const palItem = page.locator('.rl-pal-item:not(.exhausted)').nth(1);
      const svg = page.locator('.rl-plan-svg');
      const beforeDrag = await page.locator('.rl-inst').count();
      await palItem.dragTo(svg, { timeout: 15000 });
      await page.waitForTimeout(800);
      const afterDrag = await page.locator('.rl-inst').count();
      check('HTML5 拖拽教具入平面生效', afterDrag === beforeDrag + 1, `before=${beforeDrag} after=${afterDrag}`);
    } catch (de) { check('HTML5 拖拽教具入平面', false, de.message); }
    await page.waitForSelector('.rl-save-saved', { timeout: 12000 });
  } catch (e) { check('教室布局流程', false, e.message); await shot(page, 'err-layout'); }

  // ---------- 4. 采购单：总务提交 ----------
  try {
    await page.click('a.nav-item[href="#/purchase"]');
    await page.waitForSelector('.rp-root .rp-table', { timeout: 90000 });
    await page.waitForTimeout(1200);
    const rowCount = await page.locator('.rp-table tbody tr').count();
    const accentPur = await page.locator('.rp-root').evaluate((el) => getComputedStyle(el).getPropertyValue('--edu-accent').trim());
    check('采购单子系统主题色独立（默认靛蓝 #4f46e5）', /#4f46e5/i.test(accentPur), accentPur);
    check('采购单汇总明细表渲染', rowCount >= 5, `rows=${rowCount}`);
    await shot(page, '08-purchase-draft');

    const submitBtn = page.locator('button:has-text("总务处提交装备中心审核")');
    await submitBtn.waitFor({ timeout: 10000 });
    await submitBtn.click();
    await page.waitForSelector('.rp-modal textarea', { timeout: 5000 });
    await page.fill('.rp-modal textarea', 'E2E 冒烟提交：秋季学期第一批，请装备中心尽快审核。');
    await page.click('.rp-modal-foot .rp-btn-accent');
    await page.waitForSelector('.rp-banner-submit', { timeout: 20000 });
    check('总务提交后出现待审核横幅', true);
    await page.waitForFunction(() => document.body.innerText.includes('总务处提交'), null, { timeout: 10000 });
    const tlText = await page.locator('.rp-log-card').innerText();
    check('审计时间线记录提交人与时间', /陈桂兰/.test(tlText) && /2026-\d{2}-\d{2}/.test(tlText));
    await shot(page, '09-purchase-submitted');
  } catch (e) { check('采购单总务提交流程', false, e.message); await shot(page, 'err-purchase-submit'); }

  // ---------- 5. 退出 → 装备中心 → 切校 → 退回（原因必填） ----------
  try {
    await page.click('.logout-btn');
    await page.waitForSelector('.login-card', { timeout: 10000 });
    await page.click('.demo-account.demo-center');
    await page.click('.login-submit');
    await page.waitForSelector('.shell-app', { timeout: 45000 });
    // 退出前哈希停在 #/purchase，登录后先回工作台再切换学校
    await page.click('a.nav-item[href="#/"]');
    await page.waitForSelector('.dash-hero', { timeout: 20000 });
    await page.waitForTimeout(800);

    await page.selectOption('.shell-header .context-school select', 'sch-syex');
    await page.waitForTimeout(1800);
    await page.click('a.nav-item[href="#/purchase"]');
    await page.waitForSelector('.rp-root', { timeout: 60000 });
    await page.waitForSelector('button:has-text("审核通过")', { timeout: 20000 });
    check('装备中心切到区二小后看到待审核批次与审核按钮', true);
    await shot(page, '10-center-review');

    await page.click('button:has-text("退回（必填原因）")');
    await page.waitForSelector('.rp-modal-reject', { timeout: 5000 });
    await page.click('.rp-modal-reject .rp-modal-foot .rp-btn-danger');
    await page.waitForSelector('.rp-form-error', { timeout: 5000 });
    check('退回原因为空时前端拦截提示', true);
    await shot(page, '11-reject-validation');

    await page.fill('.rp-modal-reject textarea', 'E2E 退回：化学实验台报价缺少省级质检报告，请补充资质并核对交期后重新提交。');
    await page.click('.rp-modal-reject .rp-modal-foot .rp-btn-danger');
    await page.waitForSelector('.rp-banner-reject', { timeout: 20000 });
    await page.waitForFunction(() => document.body.innerText.includes('E2E 退回：化学实验台报价缺少'), null, { timeout: 10000 });
    const tlAfter = await page.locator('.rp-log-card').innerText();
    check('退回成功且原因进入横幅与审计轨迹（含操作人周明远）', /周明远/.test(tlAfter) && /质检报告/.test(tlAfter));
    await shot(page, '12-rejected');
  } catch (e) { check('装备中心审核退回流程', false, e.message); await shot(page, 'err-review'); }

  await context.close();

  // ---------- 6. 远程容器加载失败 → 可重试降级页 + 日志 → 重试恢复 ----------
  const context2 = await browser.newContext({ viewport: { width: 1680, height: 1050 } });
  const page2 = await context2.newPage();
  page2.on('pageerror', (e) => pageErrors.push('[page2] ' + String(e).slice(0, 400)));
  try {
    const loginResp = await fetch(`${API}/api/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'center', password: '123456' }),
    });
    const { token } = await loginResp.json();
    await page2.addInitScript((t) => { localStorage.setItem('edu-portal-token', t); }, token);
    await page2.route('http://127.0.0.1:5313/remoteEntry.js', (r) => r.abort());
    await page2.goto(BASE + '/#/purchase', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page2.waitForSelector('.remote-fallback', { timeout: 60000 });
    const fb = await page2.locator('.remote-fallback').innerText();
    check('远程容器加载失败显示降级页', fb.includes('远程容器') && fb.includes('加载失败') && fb.includes('重新加载'), fb.replace(/\n/g, ' ').slice(0, 200));
    await shot(page2, '13-remote-fallback');

    // 等待失败日志上报
    await page2.waitForTimeout(2500);
    const logsResp = await fetch(`${API}/api/client-logs`);
    const logsJson = await logsResp.json();
    const hasFailLog = (logsJson.items || []).some((l) => l.level === 'error' && /远程容器加载失败/.test(l.message || ''));
    check('加载失败已打日志并上报 mock 服务', hasFailLog, `clientLogs=${logsJson.total}`);

    await page2.unroute('http://127.0.0.1:5313/remoteEntry.js');
    await page2.click('.remote-fallback .btn-primary');
    await page2.waitForSelector('.rp-root', { timeout: 90000 });
    check('降级页点击重新加载后远程容器恢复', await page2.locator('.rp-table').count() >= 1);
    await shot(page2, '14-retry-recovered');
  } catch (e) { check('降级/重试流程', false, e.message); await shot(page2, 'err-fallback'); }
  await context2.close();

  await browser.close();

  // ---------- 汇总 ----------
  const failed = results.filter((r) => !r.ok);
  console.log('\n===== E2E SUMMARY =====');
  for (const r of results) console.log(`${r.ok ? '✅' : '❌'} ${r.name}${r.extra ? ' — ' + r.extra : ''}`);
  console.log(`\nconsole.error 条数: ${consoleErrors.length}`);
  consoleErrors.slice(0, 12).forEach((e) => console.log('  [console.error]', e));
  console.log(`pageerror 条数: ${pageErrors.length}`);
  pageErrors.slice(0, 12).forEach((e) => console.log('  [pageerror]', e));
  console.log(`\n${results.length - failed.length}/${results.length} 检查通过`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error('E2E 脚本异常:', e); process.exit(2); });
