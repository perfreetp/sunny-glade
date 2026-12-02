import { chromium } from 'playwright-core';
import fs from 'node:fs';

const exe = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('console', (m) => console.log('[console]', m.type(), m.text().slice(0, 200)));
page.on('pageerror', (e) => console.log('[pageerror]', e.message));

await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await page.waitForSelector('[data-palette-type]');
await page.waitForTimeout(500);
await page.locator('[data-testid="open-preview"]').click();
await page.waitForSelector('.modal-xl .form-page');
await page.waitForTimeout(300);

// 用最稳的方式：按标签文本定位每个必填项并填写
async function fillByLabel(labelText, value) {
	const item = page.locator('.modal .form-item').filter({ hasText: labelText }).first();
	await item.scrollIntoViewIfNeeded();
	await item.locator('input').first().fill(value);
}
await fillByLabel('摊位名', '调试摊位A');
await fillByLabel('社团名', '调试社团B');
// 分区 select
const zoneItem = page.locator('.modal .form-item').filter({ hasText: '意向分区' }).first();
await zoneItem.locator('select').selectOption({ label: 'A区 · 原创同人' });
// 期望尺寸 radio（只点芯片 label）
await page.locator('.modal label.fc-radio', { hasText: '2×1 双连位' }).click();
// 布展日期
const dateItem = page.locator('.modal .form-item').filter({ hasText: '布展日期' }).first();
await dateItem.locator('input[type=date]').fill('2026-12-20');
// 联系人电话
await fillByLabel('联系人电话', '13900001111');

await page.screenshot({ path: 'scripts/e2e-shots/debug-before-submit.png', fullPage: true });
await page.locator('[data-testid="preview-submit"]').click();
await page.waitForTimeout(1200);

const errorShows = await page.locator('.field-error.show').allInnerTexts();
const toasts = await page.locator('.toast').allInnerTexts();
const resultExists = await page.locator('[data-testid="preview-result-json"]').count();
const resultVisible = await page.locator('[data-testid="preview-result-json"]').isVisible().catch(() => false);
console.log('field errors:', JSON.stringify(errorShows));
console.log('toasts:', JSON.stringify(toasts));
console.log('result json count/visible:', resultExists, resultVisible);
if (resultExists) console.log('RESULT:', await page.locator('[data-testid="preview-result-json"]').innerText());
await page.screenshot({ path: 'scripts/e2e-shots/debug-after-submit.png', fullPage: true });
await browser.close();
