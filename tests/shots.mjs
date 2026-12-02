import { chromium } from '@playwright/test';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('http://localhost:5173/');
await page.waitForTimeout(1000);
await page.screenshot({ path: 'tests/shots/designer.png', fullPage: false });

// 触发一次拖边后的状态(属性栏设宽度 3.5)
await page.locator('.field', { hasText: '宽度 W' }).locator('input').fill('3.49');
await page.locator('.field', { hasText: '宽度 W' }).locator('input').dispatchEvent('input');
await page.waitForTimeout(400);
await page.screenshot({ path: 'tests/shots/designer-spec.png' });

// 甲方视图
await page.getByRole('button', { name: '甲方' }).click();
await page.waitForTimeout(600);
await page.screenshot({ path: 'tests/shots/client.png' });

// 拉墙面框预览(回到设计师)
await page.getByRole('button', { name: '设计师' }).click();
await page.waitForTimeout(400);
await page.getByRole('button', { name: /拉墙面基准框/ }).click();
const cb = await page.locator('canvas').boundingBox();
await page.mouse.move(cb.x + cb.width * 0.3, cb.y + cb.height * 0.3);
await page.mouse.down();
await page.mouse.move(cb.x + cb.width * 0.72, cb.y + cb.height * 0.72, { steps: 8 });
await page.waitForTimeout(200);
await page.screenshot({ path: 'tests/shots/wall-draw.png' });
await page.mouse.up();

await browser.close();
console.log('shots done');
