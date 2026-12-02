/**
 * verify-crdt.mjs —— 不依赖浏览器，用真实 Yjs 验证节目单顺序/内容的合并性质。
 *
 * 覆盖：
 *  1. 全量 state 同步幂等（hello/state 重复 apply 不产生重复）
 *  2. 实时同步下两个页签交错移动不同节目 → 收敛到同一顺序
 *  3. 断网窗口内两个页签并发移动【同一个节目】到不同位置 →
 *     重连全量合并后，经与 src/lib/model.js 相同的 reconcile 兜底，
 *     两边顺序完全一致、每个节目恰好一次（不丢不重）
 *  4. 离线期间各自改时长/标题/批注/删除节目 → 恢复后双方改动全部保留
 *
 * 运行：npm run verify:crdt
 */
import * as Y from 'yjs'
import assert from 'node:assert/strict'

/* ---------- 与 src/lib/model.js 完全一致的移动 / 收敛原语 ---------- */

function createContext() {
  const doc = new Y.Doc()
  return {
    doc,
    order: doc.getArray('order'),
    programs: doc.getMap('programs'),
    annotations: doc.getArray('annotations')
  }
}

const LOCAL = { testLocal: true }

function seedBase(ctx, ids) {
  ctx.doc.transact(() => {
    for (const id of ids) {
      const p = new Y.Map()
      p.set('id', id)
      p.set('title', `节目-${id}`)
      p.set('duration', 8)
      p.set('deleted', false)
      ctx.programs.set(id, p)
    }
    ctx.order.push([...ids])
  }, LOCAL)
}

/** 对应 model.moveProgramBefore：删除原位置 + 插入锚点前 */
function moveBefore(ctx, id, beforeId) {
  ctx.doc.transact(() => {
    const raw = ctx.order.toArray()
    const from = raw.indexOf(id)
    if (from === -1) return
    ctx.order.delete(from, 1)
    const rest = ctx.order.toArray()
    let at = rest.length
    if (beforeId) {
      const bi = rest.indexOf(beforeId)
      if (bi !== -1) at = bi
    }
    ctx.order.insert(at, [id])
  }, LOCAL)
}

function deleteProgram(ctx, id) {
  ctx.doc.transact(() => {
    const i = ctx.order.toArray().indexOf(id)
    if (i !== -1) ctx.order.delete(i, 1)
    const p = ctx.programs.get(id)
    if (p) p.set('deleted', true)
  }, LOCAL)
}

function setDuration(ctx, id, min) {
  ctx.doc.transact(() => ctx.programs.get(id)?.set('duration', min), LOCAL)
}
function setTitle(ctx, id, title) {
  ctx.doc.transact(() => ctx.programs.get(id)?.set('title', title), LOCAL)
}
function addAnnotation(ctx, id, programId, text) {
  const a = new Y.Map()
  a.set('id', id)
  a.set('programId', programId)
  a.set('text', text)
  ctx.doc.transact(() => ctx.annotations.push([a]), LOCAL)
}

/** 对应 model.reconcileOrder（确定性去重 / 清墓碑） */
function reconcile(ctx) {
  const ids = ctx.order.toArray()
  const removals = []
  const seen = new Set()
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]
    const rec = ctx.programs.get(id)
    if (!rec || rec.get('deleted')) {
      removals.push(i)
      continue
    }
    if (seen.has(id)) {
      removals.push(i)
      continue
    }
    seen.add(id)
  }
  if (removals.length) {
    ctx.doc.transact(() => {
      for (let k = removals.length - 1; k >= 0; k--) ctx.order.delete(removals[k], 1)
    }, LOCAL)
  }
}

/** 模拟 reconnect 时双方交换全量 state（collab 的 hello/state 协议） */
function exchangeFull(a, b) {
  Y.applyUpdate(b.doc, Y.encodeStateAsUpdate(a.doc))
  Y.applyUpdate(a.doc, Y.encodeStateAsUpdate(b.doc))
}

const IDS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']
let passed = 0
function check(name, fn) {
  fn()
  passed++
  console.log(`  ✓ ${name}`)
}

console.log('\n[1] 全量同步幂等')
check('同一全量 update 重复应用不产生重复项', () => {
  const a = createContext()
  const b = createContext()
  seedBase(a, IDS)
  const state = Y.encodeStateAsUpdate(a.doc)
  Y.applyUpdate(b.doc, state)
  Y.applyUpdate(b.doc, state) // 再应用一次
  assert.deepEqual(b.order.toArray(), IDS)
  assert.equal(b.programs.size, 6)
})

console.log('\n[2] 实时同步下交错移动不同节目')
check('A 移动 p1 到 p4 前，同步后 B 移动 p2 到 p5 前，双向合并收敛', () => {
  const a = createContext()
  const b = createContext()
  seedBase(a, IDS)
  exchangeFull(a, b)

  moveBefore(a, 'p1', 'p4') // [p2,p3,p1,p4,p5,p6]
  Y.applyUpdate(b.doc, Y.encodeStateAsUpdate(a.doc)) // 增量场景：这里用全量代替
  reconcile(b)

  moveBefore(b, 'p2', 'p5') // 基于已含 A 移动的状态
  Y.applyUpdate(a.doc, Y.encodeStateAsUpdate(b.doc))
  reconcile(a)
  reconcile(b)

  const expected = ['p3', 'p1', 'p4', 'p2', 'p5', 'p6']
  assert.deepEqual(a.order.toArray(), expected)
  assert.deepEqual(b.order.toArray(), expected)
})

console.log('\n[3] 断网窗口并发拖动【同一个节目】')
check('两边各自把 p3 拖到不同位置，重连合并 + reconcile 后不丢不重且一致', () => {
  const a = createContext()
  const b = createContext()
  seedBase(a, IDS)
  exchangeFull(a, b) // 共同基线

  // —— 模拟断网：两边在互不可见的情况下并发拖动同一个 p3 ——
  moveBefore(a, 'p3', 'p6') // A：拖到接近末尾 -> [p1,p2,p4,p5,p3,p6]
  moveBefore(b, 'p3', 'p1') // B：拖到最前面 -> [p3,p1,p2,p4,p5,p6]

  // 重连：hello/state 全量交换
  exchangeFull(a, b)
  const mergedA = a.order.toArray()
  const mergedB = b.order.toArray()
  console.log(`    合并后、reconcile 前 A 顺序: ${mergedA.join(' > ')}`)
  console.log(`    合并后、reconcile 前 B 顺序: ${mergedB.join(' > ')}`)

  // 各自跑确定性收敛（应用内由 doc update 微任务自动触发）
  reconcile(a)
  reconcile(b)
  // 收敛产生的修复事务也会同步给对端（LOCAL origin 广播），再交换一次
  exchangeFull(a, b)
  reconcile(a)
  reconcile(b)

  const finalA = a.order.toArray()
  const finalB = b.order.toArray()
  console.log(`    reconcile 后 A 顺序: ${finalA.join(' > ')}`)
  console.log(`    reconcile 后 B 顺序: ${finalB.join(' > ')}`)

  assert.deepEqual(finalA, finalB, '两个页签最终顺序必须一致')
  assert.equal(finalA.length, IDS.length, '节目数量必须为 6（不重）')
  assert.deepEqual([...finalA].sort(), [...IDS].sort(), '六个节目都必须在（不丢）')
  assert.equal(new Set(finalA).size, finalA.length, '不得有重复 id')
  // 节目数据完整
  for (const id of IDS) assert.equal(a.programs.get(id).get('title'), `节目-${id}`)
})

console.log('\n[4] 离线编辑内容 + 删除 + 批注，恢复后完整合并')
check('时长/标题/批注/删除在分区期间各自产生，重连后双方内容并集完整', () => {
  const a = createContext()
  const b = createContext()
  seedBase(a, IDS)
  addAnnotation(a, 'an-base', 'p5', '删除前挂在 p5 上的批注')
  exchangeFull(a, b)

  // —— 断网期间 ——
  setDuration(a, 'p2', 20) // 编排组 A 改时长
  addAnnotation(a, 'an-a', 'p2', 'A 的批注')
  setTitle(b, 'p4', '改名后的节目-p4') // 另一页签 B 改标题
  addAnnotation(b, 'an-b', 'p4', 'B 的批注')
  deleteProgram(b, 'p5') // B 删除 p5（数据保留为墓碑）

  // —— 恢复连接，全量合并 ——
  exchangeFull(a, b)
  reconcile(a)
  reconcile(b)

  // 双方读到的文档状态一致
  assert.equal(a.programs.get('p2').get('duration'), 20)
  assert.equal(b.programs.get('p2').get('duration'), 20)
  assert.equal(a.programs.get('p4').get('title'), '改名后的节目-p4')
  assert.equal(b.programs.get('p4').get('title'), '改名后的节目-p4')

  const annIds = a.annotations.toArray().map((m) => m.get('id'))
  assert.equal(annIds.length, 3, '三条批注都在')
  assert.deepEqual(new Set(annIds), new Set(['an-a', 'an-base', 'an-b']))
  assert.equal(b.annotations.length, 3, '批注不丢')

  // p5 已从顺序移除但墓碑保留；其批注仍在 -> 应用侧据此转为悬挂批注
  assert.ok(!a.order.toArray().includes('p5'), 'p5 不在大纲顺序中')
  assert.equal(a.programs.get('p5').get('deleted'), true, 'p5 墓碑保留')
  const orphanNote = a.annotations.toArray().find((m) => m.get('id') === 'an-base')
  assert.equal(orphanNote.get('programId'), 'p5', '批注仍挂在原节目 id 上')

  assert.deepEqual(a.order.toArray(), b.order.toArray(), '顺序一致')
})

console.log(`\n全部 ${passed} 组 CRDT 合并校验通过 ✅\n`)
