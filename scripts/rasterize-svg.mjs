// 用 puppeteer 把 SVG 文件渲染成 PNG（独立 profile，避免与用户 Chrome 冲突）。
// 用法: node scripts/rasterize-svg.mjs <input.svg> <output.png> [width] [height]
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [, , input, output, wArg, hArg] = process.argv;
if (!input || !output) {
  console.error('usage: node rasterize-svg.mjs <in.svg> <out.png> [w] [h]');
  process.exit(2);
}
const w = Number(wArg) || 1240;
const h = Number(hArg) || 1960;
const browser = await puppeteer.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--force-device-scale-factor=1'],
  defaultViewport: { width: w, height: h },
});
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.resolve(input)).href, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 300));
  await page.screenshot({ path: path.resolve(output), clip: { x: 0, y: 0, width: w, height: h } });
  console.log('rasterized', input, '->', output, `${w}x${h}`);
} finally {
  await browser.close();
}
