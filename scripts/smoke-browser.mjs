/**
 * smoke-browser.mjs —— 用系统 Edge + playwright-core 做真实双页签端到端冒烟。
 * 自动启动 vite preview（端口 4188），验证：
 *  种子渲染 / 重名提示 / 总时长 / 悬挂批注
 *  两个页签不同角色与权限
 *  批注跨页签实时同步、远端光标与选中块
 *  按钮重排跨页签收敛
 *  总时长超 120 顶部红条
 *  刷新后 IndexedDB 内容还在
 *  模拟断网编辑 -> 恢复 CRDT 合并（不丢不重）
 *  删除节目 -> 批注转悬挂并集中列出
 *  页内直接切换身份
 *
 * 运行：npm run verify:e2e
 */
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SHOT_DIR = path.join(ROOT, '.verify')
fs.mkdirSync(SHOT_DIR, { recursive: true })

const EDGE_CANDIDATES = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
]
const EDGE = EDGE_CANDIDATES.find((p) => fs.existsSync(p))
if (!EDGE) {
  console.error('未找到系统 Edge，无法运行浏览器冒烟')
  process.exit(2)
}

const PORT = 4188
const BASE = `http://127.0.0.1:${PORT}/`
const RUN = Date.now().toString(36)
const M1 = `SMOKE-M1-${RUN}-批注`
const M2 = `SMOKE-M2-${RUN}-离线批注`
const M3 = `SMOKE-M3-${RUN}-删除悬挂批注`

let passed = 0
const ok = (name) => {
  passed++
  console.log(`  ✅ ${name}`)
}
async function waitFor(pred, label, timeout = 12000) {
  const t0 = Date.now()
  let lastErr = null
  while (Date.now() - t0 < timeout) {
    try {
      if (await pred()) return
    } catch (e) {
      lastErr = e
    }
    await new Promise((r) => setTimeout(r, 150))
  }
  throw new Error(`等待超时：${label}${lastErr ? `（${lastErr.message}）` : ''}`)
}

/* ---------------- 启动 preview 服务器 ---------------- */

const server = spawn(
  process.execPath,
  [path.join('node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--port', String(PORT), '--host', '127.0.0.1', '--strictPort'],
  { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }
)
let serverLog = ''
server.stdout.on('data', (d) => (serverLog += d))
server.stderr.on('data', (d) => (serverLog += d))

async function waitServer() {
  const t0 = Date.now()
  while (Date.now() - t0 < 30000) {
    try {
      const res = await fetch(BASE)
      if (res.ok) return
    } catch {
      /* 还没起 */
    }
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error('preview 服务器未就绪：\n' + serverLog)
}

const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: ['--no-first-run', '--no-default-browser-check', '--disable-popup-blocking']
})
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
const pageErrors = []
const consoleErrors = []

function attach(page, tag) {
  page.on('pageerror', (e) => pageErrors.push(`[${tag}] pageerror: ${e.stack || e.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`[${tag}] console.error: ${msg.text()}`)
  })
}

const pageA = await context.newPage() // 页签 A：编排组
const pageB = await context.newPage() // 页签 B：舞台监督（?role=sm）
attach(pageA, 'A-editor')
attach(pageB, 'B-sm')

let failed = false
try {
  await waitServer()
  console.log('\n[0] 服务器就绪，打开两个页签')

  /* ---------------- A：编排组默认视图 + 种子 ---------------- */
  await pageA.goto(BASE, { waitUntil: 'domcontentloaded' })
  await waitFor(async () => (await pageA.locator('.block').count()) === 9, 'A 渲染 9 个种子节目')
  ok('A 页签加载并渲染 9 个节目块')

  await waitFor(
    async () => (await pageA.locator('.event-title-input').inputValue()) === '星雾同人展 · 主舞台节目单',
    '活动标题种子'
  )
  ok('活动标题来自种子数据')

  const totalText = (await pageA.locator('.dm-total').textContent()).trim()
  assert.equal(totalText, '102', `种子总时长应为 102，实际 ${totalText}`)
  ok(`总时长自动汇总为 ${totalText} 分钟（≤120，无红条）`)
  assert.equal(await pageA.locator('.overtime-banner').count(), 0)
  ok('未超 120 分钟时顶部无红色警报')

  assert.equal(await pageA.locator('.dup-hint').count(), 2, '一对重名节目各显示一条提示')
  assert.ok((await pageA.locator('.outline-toolbar').innerText()).includes('1 组重名'))
  ok('重名标题允许保留且给出提示（2 个同名块 + 工具栏计数）')

  const orphanText = await pageA.locator('.orphan-section').innerText()
  assert.ok(orphanText.includes('午夜姬'), '悬挂区应包含已删除节目名')
  assert.ok(orphanText.includes('干冰机'), '悬挂批注正文应在')
  ok('种子中的已删除节目批注以悬挂状态集中列出')

  assert.equal(await pageA.locator('.composer-locked').count(), 9, '编排组身份下 9 个批注框均锁定')
  assert.ok((await pageA.locator('.conflict-readonly').count()) >= 1, '编排组可见冲突只读标记')
  ok('编排组身份：批注输入锁定、冲突只读')
  await pageA.screenshot({ path: path.join(SHOT_DIR, 'e2e-shot-a-editor.png') })

  /* ---------------- B：舞台监督视图 ---------------- */
  await pageB.goto(`${BASE}?role=sm`, { waitUntil: 'domcontentloaded' })
  await waitFor(async () => (await pageB.locator('.block').count()) === 9, 'B 渲染 9 个节目')
  assert.equal(await pageB.locator('.name-input').inputValue(), '监督·沈台')
  assert.equal(await pageB.locator('.role-btn.active').getAttribute('data-role'), 'sm')
  ok('?role=sm 直接以舞台监督人格进入，无需登录')

  assert.equal(await pageB.locator('.note-composer').count(), 9, 'SM 每个节目都有批注编辑器')
  assert.equal(await pageB.locator('#block-p-open .title-input').isDisabled(), true, 'SM 标题不可编辑')
  assert.equal(await pageB.locator('#block-p-open .duration-input').isDisabled(), true, 'SM 时长不可编辑')
  assert.equal(await pageB.locator('#block-p-open .drag-handle').getAttribute('draggable'), 'false')
  assert.equal(await pageB.locator('#block-p-open .add-child-btn').first().isDisabled(), true, 'SM 不能加演员表/道具')
  assert.equal(await pageB.locator('#block-p-draw .conflict-toggle').count(), 1, 'SM 可见冲突标记按钮')
  ok('舞台监督权限边界正确：只能批注 / 标记冲突，顺序与内容只读')
  await pageB.screenshot({ path: path.join(SHOT_DIR, 'e2e-shot-b-sm.png') })

  /* ---------------- 批注实时同步 ---------------- */
  await pageB.locator('#block-p-read .note-composer textarea').fill(M1)
  await pageB.locator('#block-p-read .btn-add-note').click()
  await waitFor(
    async () => (await pageA.locator('.note-text', { hasText: M1 }).count()) >= 1,
    'A 收到 B 的新批注'
  )
  ok('B 添加的批注经 Yjs/广播通道实时出现在 A 的节目块上')
  await waitFor(
    async () => (await pageA.locator('.notes-list .note-card', { hasText: M1 }).count()) >= 1,
    'A 右侧面板出现批注'
  )
  ok('批注同时出现在 A 右侧批注列表')

  /* ---------------- 远端光标 + 选中块 ---------------- */
  const box = await pageB.locator('#block-p-read').boundingBox()
  await pageB.mouse.move(box.x + box.width / 2, box.y + 30, { steps: 8 })
  await pageB.mouse.move(box.x + box.width / 2 + 60, box.y + 60, { steps: 6 })
  await waitFor(
    async () => (await pageA.locator('.remote-cursor .cursor-tag', { hasText: '沈台' }).count()) >= 1,
    'A 显示 B 的彩色光标与名字'
  )
  const cursorColor = await pageA.locator('.remote-cursor').first().getAttribute('style')
  assert.ok(cursorColor.includes('e11d48') || cursorColor.includes('#e11d48'), '光标应使用 SM 颜色')
  ok('对方光标实时显示，带名字与角色颜色（玫红）')

  await pageB.locator('#block-p-read .block-index').click()
  await waitFor(
    async () => (await pageA.locator('.remote-tag', { hasText: '沈台' }).count()) >= 1,
    'A 显示 B 选中的节目块标签'
  )
  const selectedBlockClass = await pageA.locator('#block-p-read').getAttribute('class')
  assert.ok(selectedBlockClass.includes('remote-selected'), '被选块应有远端选中描边')
  ok('对方选中的节目块实时高亮并标注名字颜色')

  /* ---------------- 重排（按钮走同一 CRDT move 原语）+ 双页收敛 ---------------- */
  const orderIdsA = () => pageA.locator('.outline-content > .block').evaluateAll((els) => els.map((e) => e.id))
  await pageA.locator('#block-p-open .icon-btn[title="下移"]').click()
  await waitFor(async () => (await orderIdsA())[0] === 'block-p-star-a', 'A 重排后首块变为 p-star-a')
  const orderA = await orderIdsA()
  assert.deepEqual(orderA.slice(0, 2), ['block-p-star-a', 'block-p-open'])
  await waitFor(async () => {
    const o = await pageB.locator('.outline-content > .block').evaluateAll((els) => els.map((e) => e.id))
    return o[0] === 'block-p-star-a' && o[1] === 'block-p-open'
  }, 'B 收敛到 A 的新顺序')
  ok('编排组下移节目后，两个页签的大纲顺序经 CRDT 合并收敛一致')

  /* ---------------- 超时红条 ---------------- */
  await pageA.locator('#block-p-open .duration-input').fill('200')
  await waitFor(async () => (await pageA.locator('.dm-total').textContent()).trim() === '296', '总时长重算 296')
  await waitFor(async () => (await pageA.locator('.overtime-banner').count()) === 1, '顶部红条出现')
  const banner = await pageA.locator('.overtime-banner').innerText()
  assert.ok(banner.includes('296') && banner.includes('120') && banner.includes('超出 176'))
  ok('单个时长改为 200 后总时长自动重算为 296，超 120 顶部标红并显示超出量')
  await pageA.screenshot({ path: path.join(SHOT_DIR, 'e2e-shot-overtime.png') })

  /* ---------------- 刷新持久化 ---------------- */
  await pageA.reload({ waitUntil: 'domcontentloaded' })
  await waitFor(async () => (await pageA.locator('.block').count()) === 9, '刷新后节目仍在')
  await waitFor(
    async () => (await pageA.locator('#block-p-open .duration-input').inputValue()) === '200',
    '刷新后时长 200 还在'
  )
  await waitFor(
    async () => (await pageA.locator('.note-text', { hasText: M1 }).count()) >= 1,
    '刷新后批注还在'
  )
  ok('刷新页面后节目、时长、批注均从本地 IndexedDB 恢复')

  /* ---------------- 断网编辑 + 恢复合并 ---------------- */
  await pageA.locator('.conn-toggle').click() // A 模拟断网
  await waitFor(async () => (await pageA.locator('.conn-pill').getAttribute('class'))?.includes('offline'), 'A 进入断网态')
  await pageA.locator('#block-p-star-a .duration-input').fill('33') // A 离线改时长
  await pageB.locator('#block-p-finale .note-composer textarea').fill(M2) // B 在线加批注
  await pageB.locator('#block-p-finale .btn-add-note').click()
  await new Promise((r) => setTimeout(r, 1800)) // 分区期间互不送达
  assert.equal(
    await pageA.locator('.note-text', { hasText: M2 }).count(),
    0,
    '断网期间 A 不应收到 B 的批注'
  )

  await pageA.locator('.conn-toggle').click() // 恢复连接
  await waitFor(
    async () => (await pageA.locator('.note-text', { hasText: M2 }).count()) >= 1,
    '恢复后 A 合并到 B 的离线批注'
  )
  await waitFor(
    async () => (await pageB.locator('#block-p-star-a .duration-input').inputValue()) === '33',
    '恢复后 B 合并到 A 的离线时长'
  )
  await waitFor(async () => (await pageA.locator('.block').count()) === 9, 'A 节目数不重不丢')
  await waitFor(async () => (await pageB.locator('.block').count()) === 9, 'B 节目数不重不丢')
  ok('断网期间各自修改，恢复后 CRDT 全量合并：时长与批注双向完整、节目 9 个不丢不重')

  /* ---------------- 删除节目 → 批注悬挂 ---------------- */
  await pageB.locator('#block-p-cos .note-composer textarea').fill(M3)
  await pageB.locator('#block-p-cos .btn-add-note').click()
  await waitFor(async () => (await pageA.locator('.note-text', { hasText: M3 }).count()) >= 1, 'M3 同步到 A')

  await pageA.locator('#block-p-cos .icon-btn.danger').click()
  await pageA.locator('#block-p-cos .btn-delete-confirm').click()
  await waitFor(async () => (await pageA.locator('.block').count()) === 8, 'A 删除后剩 8 块')
  await waitFor(async () => (await pageB.locator('.block').count()) === 8, 'B 同步删除后剩 8 块')
  await waitFor(
    async () => (await pageA.locator('.orphan-section .note-card', { hasText: M3 }).count()) >= 1,
    'M3 转为悬挂批注'
  )
  const orphanAfter = await pageA.locator('.orphan-section').innerText()
  assert.ok(orphanAfter.includes('Cosplay 社团走秀'), '悬挂批注应显示原节目名')
  ok('编排组删除节目后，该节目上的新批注实时转为悬挂状态并在集中列表出现')
  await pageA.locator('.orphan-section').screenshot({ path: path.join(SHOT_DIR, 'e2e-shot-orphan.png') })
  await pageA.screenshot({ path: path.join(SHOT_DIR, 'e2e-shot-final.png') })

  /* ---------------- 页内切换身份（无登录） ---------------- */
  await pageB.locator('button.role-btn[data-role="editor"]').click()
  await waitFor(async () => (await pageB.locator('.role-btn.active').getAttribute('data-role')) === 'editor')
  assert.equal(await pageB.locator('#block-p-open .title-input').isDisabled(), false, '切到编排组后可编辑标题')
  const bBlockCount = await pageB.locator('.block').count() // 此时 p-cos 已被删除，应为 8
  assert.equal(
    await pageB.locator('.composer-locked').count(),
    bBlockCount,
    `切到编排组后每个节目块（${bBlockCount} 个）的批注框都锁定`
  )
  await pageB.locator('button.role-btn[data-role="sm"]').click()
  await waitFor(async () => (await pageB.locator('.role-btn.active').getAttribute('data-role')) === 'sm')
  ok('页面上直接切换身份：舞台监督 ⇄ 编排组，权限即时变化，无需登录')

  /* ---------------- 控制台错误 ---------------- */
  await new Promise((r) => setTimeout(r, 800))
  if (pageErrors.length) {
    throw new Error('浏览器未捕获异常：\n' + pageErrors.join('\n'))
  }
  const realConsoleErrors = consoleErrors.filter(
    (e) => !/favicon|Failed to load resource.*favicon/i.test(e)
  )
  if (realConsoleErrors.length) {
    console.log('  ⚠ 控制台 error 输出：\n    ' + realConsoleErrors.join('\n    '))
  }

  console.log(`\n🎉 端到端冒烟全部通过：${passed} 项断言组，截图见 .verify/e2e-shot-*.png\n`)
} catch (err) {
  failed = true
  console.error('\n❌ 冒烟失败：', err.message)
  if (pageErrors.length) console.error('页面异常：\n' + pageErrors.join('\n'))
  if (consoleErrors.length) console.error('控制台错误：\n' + consoleErrors.slice(0, 12).join('\n'))
  try {
    await pageA.screenshot({ path: path.join(SHOT_DIR, 'e2e-shot-FAIL-A.png'), fullPage: false })
    await pageB.screenshot({ path: path.join(SHOT_DIR, 'e2e-shot-FAIL-B.png'), fullPage: false })
  } catch {
    /* ignore */
  }
  process.exitCode = 1
} finally {
  await browser.close().catch(() => {})
  server.kill()
  setTimeout(() => process.exit(failed ? 1 : 0), 500)
}
