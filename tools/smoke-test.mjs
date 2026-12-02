// 运行时冒烟测试: 用系统 Chrome/Edge 无头模式驱动真实页面,验证核心交互。
// 用法: node tools/smoke-test.mjs  (需要 dev server 已在 4200 端口运行)
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';

const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);

const BASE = 'http://localhost:4200';
let passed = 0, failed = 0;
const check = (name, cond) => {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name}`); }
};

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
const page = await browser.newPage();
const consoleErrors = [];
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', e => consoleErrors.push(String(e)));

await page.goto(BASE, { waitUntil: 'networkidle0' });
await page.waitForSelector('.group', { timeout: 15000 });

// 1. schema 解释: 分组与字段渲染
const groupCount = await page.$$eval('.group', els => els.length);
const fieldCount = await page.$$eval('.field', els => els.length);
console.log('1. schema 解释');
check(`渲染了 ${groupCount} 个分组(应为 15)`, groupCount === 15);
check(`展开分组渲染了 ${fieldCount} 个字段(其余在折叠分组中)`, fieldCount > 40);

// 2. 联动: 选"森林" -> 乔木层字段亮出; 选"无植被" -> 物种清单隐藏
console.log('2. 字段联动(含三层串联)');
const vegTypeSel = '[data-field-id="veg.type"] select';
const isVisible = async id => await page.$(`[data-field-id="${id}"]`) !== null;
check('初始不显示乔木层开关', !(await isVisible('veg.hasTreeLayer')));
await page.select(vegTypeSel, '森林');
await page.waitForSelector('[data-field-id="veg.hasTreeLayer"]', { timeout: 3000 });
check('选森林 -> 乔木层开关亮出', await isVisible('veg.hasTreeLayer'));
check('选森林 -> 胸径仍隐藏(二级未触发)', !(await isVisible('veg.treeDbh')));
// 勾选乔木层 -> 胸径/郁闭度/亚层数亮出(第二级)
await page.click('[data-field-id="veg.hasTreeLayer"] input[type=checkbox]');
await page.waitForSelector('[data-field-id="veg.treeDbh"]', { timeout: 3000 });
check('勾选乔木层 -> 胸径/郁闭度/亚层数亮出',
  await isVisible('veg.treeDbh') && await isVisible('veg.treeCanopy') && await isVisible('veg.treeSublayers'));
check('亚层明细仍隐藏(三级未触发)', !(await isVisible('veg.sublayerDetail')));
// 亚层数填 2 -> 亚层明细亮出(第三级)
await page.type('[data-field-id="veg.treeSublayers"] input', '2');
await page.waitForSelector('[data-field-id="veg.sublayerDetail"]', { timeout: 3000 });
check('亚层数=2 -> 亚层明细亮出(三层串联生效)', await isVisible('veg.sublayerDetail'));
// 改回无植被 -> 三层连带隐藏 + 物种清单隐藏
await page.select(vegTypeSel, '无植被');
await new Promise(r => setTimeout(r, 300));
check('改无植被 -> 乔木层三级字段连带隐藏',
  !(await isVisible('veg.hasTreeLayer')) && !(await isVisible('veg.treeDbh')) && !(await isVisible('veg.sublayerDetail')));
check('改无植被 -> 物种清单隐藏', !(await isVisible('species.list')));

// 3. 跨字段校验: 总盖度+裸地>100 报错并定位; 日期倒挂报错
console.log('3. 跨字段校验');
await page.select(vegTypeSel, '草原');
await page.type('[data-field-id="q1.cover"] input', '88');
await page.type('[data-field-id="q1.bareCover"] input', '25');
await page.type('[data-field-id="basic.establishDate"] input', '06/10/2026');
await page.type('[data-field-id="basic.recordDate"] input', '06/05/2026');
await page.click('.toolbar .btn:nth-of-type(3)'); // 校验按钮
await page.waitForSelector('.error-banner', { timeout: 3000 });
const errorText = await page.$eval('.error-banner', el => el.textContent);
check('盖度之和>100 报错', errorText.includes('总盖度 + 裸地盖度 不能超过 100'));
check('记录日期早于建立日期报错', errorText.includes('记录日期不能早于样带建立日期'));
const errFieldCount = await page.$$eval('.field.has-error', els => els.length);
check(`错误定位到字段(标红 ${errFieldCount} 个)`, errFieldCount >= 3);

// 4. 自动草稿: 停顿 1.5s 落盘, 强刷后恢复值/光标/分组状态
console.log('4. 自动草稿与恢复');
await page.type('[data-field-id="basic.transectId"] input', 'TR-SMOKE-001');
await new Promise(r => setTimeout(r, 2000)); // 等 1.5s 自动保存
const saved = await page.evaluate(() => localStorage.getItem('transect-draft:transect-template'));
check('停顿后草稿已写入 localStorage', saved !== null && saved.includes('TR-SMOKE-001'));
await page.reload({ waitUntil: 'networkidle0' });
await page.waitForSelector('.group', { timeout: 15000 });
await new Promise(r => setTimeout(r, 600));
const restoredId = await page.$eval('[data-field-id="basic.transectId"] input', el => el.value);
const restoredCover = await page.$eval('[data-field-id="q1.cover"] input', el => el.value);
check('强刷后已填内容原样恢复', restoredId === 'TR-SMOKE-001' && restoredCover === '88');
const vegTypeAfter = await page.$eval(vegTypeSel, el => el.value);
check('强刷后联动状态随值恢复(草原->物种清单可见)', vegTypeAfter === '草原' && await isVisible('species.list'));

// 5. 迁移: 载入历史草稿 A(v1) -> 自动切 v2, 历史值展示 + 新增必填提醒
console.log('5. 模板升级迁移');
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle0' });
await page.waitForSelector('.group');
await page.click('.toolbar .btn:nth-of-type(1)'); // 载入历史草稿 A
await page.waitForSelector('.historical', { timeout: 5000 });
await page.waitForSelector('.warn-banner', { timeout: 5000 });
const histText = await page.$eval('.historical', el => el.textContent);
check('删除的字段标成历史值展示', histText.includes('天气代码') && histText.includes('放牧情况备注'));
const warnText = await page.$eval('.warn-banner', el => el.textContent);
check('新增必填字段顶部汇总提醒', warnText.includes('定位精度') && warnText.includes('入侵物种'));
const migratedValue = await page.$eval('[data-field-id="basic.transectId"] input', el => el.value);
check('旧值按字段 id 映射到新版', migratedValue === 'TR-2026-041');
const vegTypeMigrated = await page.$eval(vegTypeSel, el => el.value);
check('迁移后联动按旧值重算(森林->乔木层亮出)', vegTypeMigrated === '森林' && await isVisible('veg.treeDbh'));

// 6. 虚拟滚动: 载入草稿 B(60 条物种), DOM 行数远小于 60
console.log('6. 物种清单虚拟滚动');
await page.click('.toolbar .btn:nth-of-type(2)'); // 载入历史草稿 B
await page.waitForSelector('.species-viewport', { timeout: 5000 });
await new Promise(r => setTimeout(r, 500));
const domRows = await page.$$eval('.species-viewport .species-row', els => els.length);
const totalText = await page.$eval('.species-count', el => el.textContent);
check(`虚拟滚动: 60 条数据只渲染 ${domRows} 行 DOM(${totalText})`,
  totalText.includes('60') && domRows > 0 && domRows < 30);

// 控制台不应有运行时报错
check('无运行时错误', consoleErrors.length === 0);
if (consoleErrors.length) console.log('  控制台错误:', consoleErrors.slice(0, 5));

console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
await browser.close();
process.exit(failed ? 1 : 0);
