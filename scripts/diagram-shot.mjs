// 捕获默认新建方案（20人、三层居中、全绿）的结构图 SVG，用于整图目检。
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dir = path.dirname(fileURLToPath(import.meta.url));
const shotDir = path.join(__dir, 'shots');
fs.mkdirSync(shotDir, { recursive: true });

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
  await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle0' });
  await page.waitForSelector('.start-card');
  await page.click('.start-actions button.primary');
  await page.waitForSelector('.kernel-dot.ready', { timeout: 45000 });
  await page.waitForSelector('.iface-card');
  await new Promise((r) => setTimeout(r, 1500));
  const btns = await page.$$('header.topbar button');
  for (const b of btns) {
    const t = await b.evaluate((el) => el.textContent);
    if (t.includes('交付结构图')) { await b.click(); break; }
  }
  await page.waitForSelector('.sheet svg');
  await new Promise((r) => setTimeout(r, 500));
  const svg = await page.$eval('.sheet svg', (el) => el.outerHTML);
  fs.writeFileSync(path.join(shotDir, 'diagram-default.svg'), svg, 'utf8');
  await page.screenshot({ path: path.join(shotDir, '06-diagram-default.png') });
  console.log('diagram-default.svg written, length', svg.length, 'page errors:', errs.length);
  if (errs.length) console.log(errs);
} finally {
  await browser.close();
}
