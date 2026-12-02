// 无头浏览器端到端验证：启动已安装的 Chrome，走一遍
// 新建 -> 调直径(柱2->3) -> 错位(红点/悬空/加中柱) -> 环形把手拖拽 -> 结构图导出页。
// 用法：先启动 npm run preview（4173），再 node scripts/browser-check.mjs
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dir = path.dirname(fileURLToPath(import.meta.url));
const shotDir = path.join(__dir, 'shots');
fs.mkdirSync(shotDir, { recursive: true });

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const URL = process.env.BASE_URL || 'http://127.0.0.1:4173/';
const errors = [];
const consoleMsgs = [];

function setRange(page, ariaLabel, value) {
  return page.$eval(`input[aria-label="${ariaLabel}"]`, (el, val) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(val));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--ignore-gpu-blocklist',
    '--window-size=1440,900',
  ],
  defaultViewport: { width: 1440, height: 900 },
});

try {
  const page = await browser.newPage();
  page.on('console', (msg) => {
    const text = `[${msg.type()}] ${msg.text()}`;
    consoleMsgs.push(text);
    if (msg.type() === 'error') errors.push(text);
  });
  page.on('pageerror', (err) => errors.push(`[pageerror] ${err.stack || err.message}`));
  page.on('response', (res) => {
    if (res.status() >= 400) errors.push(`[http ${res.status()}] ${res.url()}`);
  });

  await page.goto(URL, { waitUntil: 'networkidle0', timeout: 60000 });
  await page.waitForSelector('.start-card', { timeout: 15000 });
  await page.screenshot({ path: path.join(shotDir, '01-start.png') });
  const startText = await page.$eval('.start-card', (el) => el.innerText);
  console.log('START card has guests:', startText.includes('客户人数'), '| bottom preview:', /≈\s*\d+\s*cm/.test(startText));

  // 1) 创建默认（20 人 -> 底径 24）
  await page.click('.start-actions button.primary');
  await page.waitForSelector('.viewport-wrap canvas', { timeout: 15000 });
  await page.waitForSelector('.kernel-dot.ready', { timeout: 45000 });
  await page.waitForSelector('.iface-card', { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 1200));
  await page.screenshot({ path: path.join(shotDir, '02-studio-default.png') });

  const ratioText = await page.$eval('.ratio-value', (el) => el.innerText.replace(/\s+/g, ' '));
  const ifaceCount = await page.$$eval('.iface-card', (els) => els.length);
  const chips0 = await page.$$eval('.iface-card', (els) => [...els[0].querySelectorAll('.pillar-chip')].map((e) => e.textContent.trim()));
  const canvasSize = await page.$eval('.viewport-wrap canvas', (c) => ({ w: c.width, h: c.height }));
  const sceneOk = await page.evaluate(() => !!window.__cakeScene?.renderer);
  const camInfo = await page.evaluate(() => {
    const sc = window.__cakeScene;
    return {
      pos: sc.camera.position.toArray().map((n) => +n.toFixed(1)),
      target: sc.controls.target.toArray().map((n) => +n.toFixed(1)),
      aspect: +sc.camera.aspect.toFixed(2),
    };
  });
  console.log('RATIO:', ratioText);
  console.log('IFACE cards:', ifaceCount, '| canvas:', canvasSize, '| scene bridge:', sceneOk);
  console.log('CAMERA:', JSON.stringify(camInfo));
  console.log('IF0 pillar chips (default mid=17.3 -> expect 2):', chips0);

  // 2) 中层直径 17.3 -> 21：接口① 柱数应自动 2 -> 3
  await setRange(page, '直径或边长', 21);
  await new Promise((r) => setTimeout(r, 900));
  const chipsAfterGrow = await page.$$eval('.iface-card', (els) => [...els[0].querySelectorAll('.pillar-chip')].map((e) => e.textContent.trim()));
  const logTexts = await page.$$eval('.log-entry .log-text', (els) => els.slice(0, 6).map((e) => e.textContent));
  console.log('After mid size=21, IF0 chips (expect 3):', chipsAfterGrow);
  console.log('Recent log:', logTexts.slice(0, 4));

  // 3) 错位量 -> 7：应出现红点与悬空预警
  await setRange(page, '错位量', 7);
  await new Promise((r) => setTimeout(r, 1000));
  const status0 = await page.$eval('.iface-card', (el) => el.querySelector('.status-chip').textContent.trim());
  const badChips = await page.$$eval('.iface-card', (els) => [...els[0].querySelectorAll('.pillar-chip.bad')].map((e) => e.textContent.trim()));
  const warnTexts = await page.$$eval('.iface-card', (els) => [...els[0].querySelectorAll('.warn-item')].map((e) => e.innerText.replace(/\s+/g, ' ').slice(0, 120)));
  const centerBtn = await page.$('.iface-card button.accent.center-btn');
  let centerChips = [];
  console.log('IF0 status:', status0, '| bad chips:', badChips.length, badChips);
  console.log('IF0 warnings:', warnTexts);
  console.log('Center-pillar suggestion button present:', !!centerBtn);
  await page.screenshot({ path: path.join(shotDir, '03-offset-red.png') });

  // 4) 点击添加中柱
  if (centerBtn) {
    await centerBtn.click();
    await new Promise((r) => setTimeout(r, 800));
    centerChips = await page.$$eval('.iface-card', (els) => [...els[0].querySelectorAll('.pillar-chip.center')].map((e) => e.textContent.trim()));
    console.log('Center pillar chips after add:', centerChips);
  }

  // 5) 环形把手真实指针拖拽：先把错位量归 0（环手势首次拖动会自动给 1.8）
  await setRange(page, '错位量', 0);
  await new Promise((r) => setTimeout(r, 400));

  async function ringDragOnce(sweepRad) {
    const dragInfo = await page.evaluate(() => {
      const sc = window.__cakeScene;
      const cam = sc.camera;
      const V = cam.position.constructor;
      const centerWorld = sc.handleGroup.getWorldPosition(new V());
      const knobWorld = sc.ringPickables[1].getWorldPosition(new V());
      const rect = sc.dom.getBoundingClientRect();
      const proj = (p) => {
        const v = p.clone().project(cam);
        return { x: rect.left + (v.x * 0.5 + 0.5) * rect.width, y: rect.top + (-v.y * 0.5 + 0.5) * rect.height };
      };
      const c = proj(centerWorld);
      const k = proj(knobWorld);
      return { c, k, r: Math.max(24, Math.hypot(k.x - c.x, k.y - c.y)), angle0: Math.atan2(k.y - c.y, k.x - c.x) };
    });
    const arcPts = [];
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const a = dragInfo.angle0 + (sweepRad * i) / steps;
      arcPts.push({ x: dragInfo.c.x + Math.cos(a) * dragInfo.r, y: dragInfo.c.y + Math.sin(a) * dragInfo.r });
    }
    await page.mouse.move(arcPts[0].x, arcPts[0].y, { steps: 3 });
    await new Promise((r) => setTimeout(r, 120));
    await page.mouse.down();
    for (let i = 1; i < arcPts.length; i++) {
      await page.mouse.move(arcPts[i].x, arcPts[i].y);
      await new Promise((r) => setTimeout(r, 20));
    }
    await page.mouse.up();
    await new Promise((r) => setTimeout(r, 600));
    return page.evaluate(() => {
      const d = window.__cakeScene.design.tiers[1];
      return { angle: d.offsetAngle, dist: d.offsetDist };
    });
  }

  let ringResult = { angle: 0, dist: 0 };
  for (let attempt = 1; attempt <= 3; attempt++) {
    ringResult = await ringDragOnce(2.2 + attempt * 0.2);
    console.log(`Ring drag attempt ${attempt} ->`, ringResult);
    if (Math.abs(ringResult.angle) > 5 || ringResult.angle > 5) break;
    await new Promise((r) => setTimeout(r, 300));
  }
  await page.screenshot({ path: path.join(shotDir, '04-ring-drag.png') });

  // 6) 打开结构图页
  const topButtons = await page.$$('header.topbar button');
  let diagramBtn = null;
  for (const b of topButtons) {
    const t = await b.evaluate((el) => el.textContent);
    if (t.includes('交付结构图')) { diagramBtn = b; break; }
  }
  if (!diagramBtn) throw new Error('topbar 交付结构图 button not found');
  await diagramBtn.click();
  await page.waitForSelector('.sheet svg', { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 600));
  const svgInfo = await page.evaluate(() => {
    const svg = document.querySelector('.sheet svg');
    const txt = svg ? svg.textContent : '';
    return {
      hasTitle: txt.includes('分层结构组装图'),
      hasPillarTable: txt.includes('承重柱') && txt.includes('柱号'),
      hasBoard: txt.includes('方形底板') || txt.includes('圆形底板'),
      hasRedLegend: txt.includes('红点'),
      pillarRows: (txt.match(/露边·红点|正常/g) || []).length,
      svgLen: svg?.outerHTML.length || 0,
    };
  });
  console.log('DIAGRAM svg:', svgInfo);
  const svgOuter = await page.$eval('.sheet svg', (el) => el.outerHTML);
  fs.writeFileSync(path.join(shotDir, 'diagram-mutated.svg'), svgOuter, 'utf8');
  await page.screenshot({ path: path.join(shotDir, '05-diagram.png') });

  // 7) 返回编辑
  await page.click('.diagram-toolbar button');
  await page.waitForSelector('.workspace', { timeout: 10000 });
  console.log('Back to studio OK');

  // 控制台错误汇总（过滤已知的 SwiftShader/噪声）
  const realErrors = errors.filter((e) => !/SwiftShader|swiftshader|GPU|gpu|WebGL|ANGLE|fallback/i.test(e));
  console.log('\n--- console errors (' + errors.length + ' total) ---');
  errors.slice(0, 20).forEach((e) => console.log(e.slice(0, 300)));

  const assertions = [
    ['start card rendered', startText.includes('客户人数')],
    ['canvas + scene bridge', sceneOk && canvasSize.w > 100],
    ['default IF0 has 2 pillars', chips0.length === 2],
    ['grow mid to 21 -> 3 pillars', chipsAfterGrow.length === 3],
    ['offset 7 -> danger status', status0.includes('露边')],
    ['red pillar chip present', badChips.length >= 1],
    ['center pillar added', centerChips.length >= 1],
    ['ring drag changed angle', Math.abs(ringResult.angle - 0) > 5 || ringResult.angle > 5],
    ['diagram svg complete', svgInfo.hasTitle && svgInfo.hasPillarTable && svgInfo.hasBoard],
    ['no page/console errors', realErrors.length === 0],
  ];
  let failed = 0;
  console.log('\n=== ASSERTIONS ===');
  for (const [name, ok] of assertions) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
    if (!ok) failed++;
  }
  if (failed) {
    console.log('\nFull console messages tail:');
    consoleMsgs.slice(-30).forEach((m) => console.log(m.slice(0, 300)));
    process.exitCode = 1;
  } else {
    console.log('\nALL BROWSER CHECKS PASSED');
  }
} catch (err) {
  console.error('BROWSER CHECK FATAL:', err);
  process.exitCode = 1;
} finally {
  await browser.close();
}
