import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR:', e.stack || e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') console.log('CONSOLE-ERROR:', m.text());
  });
  await page.addInitScript((key) => localStorage.removeItem(key), 'tapestry-studio-doc-v1');
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  await page.waitForTimeout(600);
});

test.describe('初始渲染', () => {
  test('三栏布局、素材库与默认人形/床就位', async ({ page }) => {
    await expect(page.getByText('挂毯立面排版工作室')).toBeVisible();
    await expect(page.getByText('人形比例尺 1.75m').first()).toBeVisible();
    await expect(page.getByText('三人沙发')).toBeVisible();
    await expect(page.getByRole('button', { name: /拉墙面基准框/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /导出确认稿/ })).toBeVisible();
    const count = await page.evaluate(() => paper.project.activeLayer.children.length);
    expect(count).toBeGreaterThan(0);
  });

  test('所有图元均为 Paper 原生 Path/Group/PointText/Raster/Layer', async ({ page }) => {
    const classNames = await page.evaluate(() => {
      const allowed = new Set(['Path', 'CompoundPath', 'Shape', 'Group', 'PointText', 'Raster', 'Layer']);
      const seen = new Set();
      const unexpected = [];
      paper.project.getItems({}).forEach((it) => {
        seen.add(it.className);
        if (!allowed.has(it.className)) unexpected.push(it.className);
      });
      return { seen: [...seen], unexpected };
    });
    expect(classNames.unexpected).toEqual([]);
    expect(classNames.seen).toContain('Path');
    expect(classNames.seen).toContain('Group');
    expect(classNames.seen).toContain('PointText');
  });
});

test.describe('挂毯约束交互', () => {
  test('拖右边超出幅宽 → 贴边停在 3.5m 并给整幅提示', async ({ page }) => {
    const box = await page.locator('canvas').boundingBox();
    // 直接从 Paper 项目读取右边手柄的真实视图坐标
    const handle = await page.evaluate(() => {
      const h = paper.project
        .getItems({ class: paper.Path })
        .find((p) => p.data && p.data.handle === 'r');
      const c = h.bounds.center;
      return { x: c.x, y: c.y };
    });
    await page.mouse.move(box.x + handle.x, box.y + handle.y);
    await page.mouse.down();
    await page.mouse.move(box.x + handle.x + 320, box.y + handle.y, { steps: 14 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    const widthInput = page.locator('.field', { hasText: '宽度 W' }).locator('input');
    await expect(widthInput).toHaveValue(/3\.50/);
    await expect(page.getByText(/贴边停住|整幅规格 3\.5/).first()).toBeVisible();
  });

  test('属性栏改宽度联动最近整幅高亮', async ({ page }) => {
    const widthInput = page.locator('.field', { hasText: '宽度 W' }).locator('input');
    await widthInput.fill('2.81');
    await widthInput.dispatchEvent('input');
    await page.waitForTimeout(200);
    await expect(widthInput).toHaveValue(/2\.80/);
    await expect(page.locator('.spec-pill.active')).toContainText('2.8 m');
  });

  test('悬挂高度不会让挂毯穿出墙顶', async ({ page }) => {
    const hInput = page.locator('.field', { hasText: '离地悬挂高度' }).locator('input');
    await hInput.fill('2.95');
    await hInput.dispatchEvent('input');
    await page.waitForTimeout(200);
    const val = parseFloat(await hInput.inputValue());
    expect(val).toBeLessThanOrEqual(1.5 + 0.001);
  });
});

test.describe('参照层', () => {
  test('从素材库拖放沙发到画布,按真实尺寸建档', async ({ page }) => {
    const lib = page.locator('.lib-item', { hasText: '三人沙发' });
    const canvas = page.locator('canvas');
    const cb = await canvas.boundingBox();
    const lb = await lib.boundingBox();
    await page.mouse.move(lb.x + lb.width / 2, lb.y + lb.height / 2);
    await page.mouse.down();
    await page.mouse.move(cb.x + cb.width * 0.5, cb.y + cb.height * 0.7, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    const row = page.locator('.ref-row', { hasText: '三人沙发' });
    await expect(row).toBeVisible();
    expect(await row.innerText()).toContain('2.40');
  });

  test('参照件锁定徽标存在', async ({ page }) => {
    const lockText = await page.evaluate(() =>
      paper.project.getItems({ className: 'PointText' }).some((t) => t.content.includes('🔒'))
    );
    expect(lockText).toBe(true);
  });

  test('人形拖向挂毯色卡带时被停住并出现警示', async ({ page }) => {
    const box = await page.locator('canvas').boundingBox();
    const target = await page.evaluate(() => {
      const human = window.__scene.doc.references.find((r) => r.type === 'human');
      const g = paper.project
        .getItems({ class: paper.Group })
        .find((it) => it.data && it.data.modelId === human.id);
      // 取命中盒下半部(腿部附近),保证在 _hitRef 的命中容差内
      return { x: g.bounds.center.x, y: g.bounds.bottom - g.bounds.height * 0.25 };
    });
    await page.mouse.move(box.x + target.x, box.y + target.y);
    await page.mouse.down();
    // 人形落地不可上移,水平拖入挂毯 x 范围 → 撞底部色卡文字带
    await page.mouse.move(box.x + box.width * 0.5, box.y + target.y, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    await expect(page.getByText(/人形不能压住/).first()).toBeVisible();
  });
});

test.describe('甲方视图', () => {
  test('切到甲方:挂毯虚线、无导出按钮、底图关闭', async ({ page }) => {
    await page.getByRole('button', { name: '甲方' }).click();
    await page.waitForTimeout(400);
    await expect(page.getByText('甲方确认视图')).toBeVisible();
    await expect(page.getByRole('button', { name: /导出/ })).toHaveCount(0);
    const hasDash = await page.evaluate(() =>
      paper.project.getItems({ className: 'Path' }).some((p) => p.dashArray && p.dashArray.length > 0)
    );
    expect(hasDash).toBe(true);
    const bgVisible = await page.evaluate(() =>
      paper.project.getItems({ className: 'Raster' }).some((r) => r.visible)
    );
    expect(bgVisible).toBe(false);
  });
});

test.describe('导出', () => {
  test('scene.export 不抛异常,PNG 下载文件名正确', async ({ page }) => {
    const result = await page.evaluate(async () => {
      try {
        window.__scene.export('png', window.__scene.doc);
        return { ok: true };
      } catch (e) {
        return { ok: false, err: e.message, stack: e.stack };
      }
    });
    expect(result.ok).toBe(true);
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 10000 }),
      page.getByRole('button', { name: /导出确认稿 PNG/ }).click()
    ]);
    expect(download.suggestedFilename()).toContain('立面确认稿');
    expect(download.suggestedFilename()).toMatch(/\.png$/);
  });

  test('SVG 矢量导出下载,内容含尺寸与配色编号', async ({ page }) => {
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 10000 }),
      page.getByRole('button', { name: /导出 SVG/ }).click()
    ]);
    expect(download.suggestedFilename()).toMatch(/\.svg$/);
    const stream = await download.createReadStream();
    const chunks = [];
    for await (const c of stream) chunks.push(c);
    const svg = Buffer.concat(chunks).toString('utf8');
    expect(svg).toContain('<svg');
    expect(svg).toMatch(/C-0[1-4]/);           // 色卡编号
    expect(svg).toContain('立面确认稿');        // 标题栏
    expect(svg).toContain('离地');              // 尺寸标注文字
  });

  test('拉墙面基准框:鼠标拖出后按实际尺寸更新', async ({ page }) => {
    await page.getByRole('button', { name: /拉墙面基准框/ }).click();
    const box = await page.locator('canvas').boundingBox();
    await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.75, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    const wInput = page.locator('.field', { hasText: '铺装宽度' }).locator('input');
    const hInput = page.locator('.field', { hasText: '铺装高度' }).locator('input');
    const w = parseFloat(await wInput.inputValue());
    const h = parseFloat(await hInput.inputValue());
    // 拉框用于重定义墙面,只需保证最小尺寸兜底与合理上限
    expect(w).toBeGreaterThanOrEqual(0.8);
    expect(h).toBeGreaterThanOrEqual(0.8);
    expect(w).toBeLessThan(10);
    expect(h).toBeLessThan(6);
    // 拉框模式已退出
    await expect(page.getByRole('button', { name: /取消拉框/ })).toHaveCount(0);
  });
});

test.describe('跨标签页协同与合并', () => {
  test('一端移动参照件,另一端实时收到;并发移动按版本号合并且最终一致', async ({ context }) => {
    const pageA = await context.newPage();
    const pageB = await context.newPage();
    await pageA.goto('/');
    await pageB.goto('/');
    await pageA.waitForTimeout(700);
    await pageB.waitForTimeout(700);

    const refId = await pageB.evaluate(() =>
      window.__scene.doc.references.find((r) => r.type === 'human').id
    );

    // B 端移动人形到 x=2.0
    await pageB.evaluate((id) => window.__docStore.moveRef(id, 2.0, 0), refId);
    await pageA.waitForTimeout(500);
    const aX = await pageA.evaluate((id) =>
      window.__scene.doc.references.find((r) => r.id === id).x, refId
    );
    expect(Math.abs(aX - 2.0)).toBeLessThan(0.001);

    // 两端同时拖同一参照件(高频交叉 op)
    await Promise.all([
      pageA.evaluate((id) => {
        for (let i = 1; i <= 10; i++) window.__docStore.moveRef(id, 1 + i * 0.05, 0);
      }, refId),
      pageB.evaluate((id) => {
        for (let i = 1; i <= 10; i++) window.__docStore.moveRef(id, 3 - i * 0.05, 0);
      }, refId)
    ]);
    await pageA.waitForTimeout(800);

    const finalA = await pageA.evaluate((id) => {
      const r = window.__scene.doc.references.find((x) => x.id === id);
      return { x: r.x, v: r.v, origin: r.origin };
    }, refId);
    const finalB = await pageB.evaluate((id) => {
      const r = window.__scene.doc.references.find((x) => x.id === id);
      return { x: r.x, v: r.v, origin: r.origin };
    }, refId);

    // 两端收敛到同一版本号、同一位置、同一 origin 裁决方
    expect(finalA.v).toBe(finalB.v);
    expect(Math.abs(finalA.x - finalB.x)).toBeLessThan(0.001);
    expect(finalA.origin).toBe(finalB.origin);
    expect(finalA.v).toBeGreaterThan(1);

    await pageA.close();
    await pageB.close();
  });
});
