// 捕获“中层加大到21 + 错位7cm + 添加中柱”的风险状态结构图。
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dir = path.dirname(fileURLToPath(import.meta.url));
const shotDir = path.join(__dir, 'shots');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4173/';

function setRange(page, ariaLabel, value) {
  return page.$eval(`input[aria-label="${ariaLabel}"]`, (el, val) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(val));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
}

const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  defaultViewport: { width: 1440, height: 900 },
});
try {
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.waitForSelector('.start-card');
  await page.click('.start-actions button.primary');
  await page.waitForSelector('.kernel-dot.ready', { timeout: 45000 });
  await page.waitForSelector('.iface-card');
  await new Promise((r) => setTimeout(r, 1000));

  await setRange(page, '直径或边长', 21);
  await new Promise((r) => setTimeout(r, 800));
  await setRange(page, '错位量', 7);
  await new Promise((r) => setTimeout(r, 1000));
  const centerBtn = await page.$('.iface-card button.accent.center-btn');
  if (centerBtn) { await centerBtn.click(); await new Promise((r) => setTimeout(r, 800)); }

  const btns = await page.$$('header.topbar button');
  for (const b of btns) {
    const t = await b.evaluate((el) => el.textContent);
    if (t.includes('交付结构图')) { await b.click(); break; }
  }
  await page.waitForSelector('.sheet svg');
  await new Promise((r) => setTimeout(r, 600));
  const svg = await page.$eval('.sheet svg', (el) => el.outerHTML);
  fs.writeFileSync(path.join(shotDir, 'diagram-red.svg'), svg, 'utf8');
  console.log('diagram-red.svg written, length', svg.length, 'page errors:', errs.length, errs.slice(0, 3));
} finally {
  await browser.close();
}
