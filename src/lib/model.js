/**
 * model.js —— 读模型（Y 类型 -> 普通 JS 快照）与全部编辑操作。
 * 所有写操作都走 doc.transact(..., LOCAL_ORIGIN)，
 * 因此会被 collab 的 update 监听捕获：持久化 + 广播增量。
 */
import * as Y from 'yjs'
import {
  doc,
  meta,
  order,
  programs,
  annotations,
  me,
  LOCAL_ORIGIN
} from './collab.js'

export const CAPACITY_MIN = 120

export function genId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
}

function transact(fn) {
  doc.transact(fn, LOCAL_ORIGIN)
}

/* ------------------------------ 读模型 ------------------------------ */

export function capacityMin() {
  return Number(meta.get('capacityMin')) || CAPACITY_MIN
}

export function eventTitle() {
  return meta.get('eventTitle') || '同人展舞台节目单'
}

export function venue() {
  return meta.get('venue') || ''
}

function readChild(m) {
  return {
    id: m.get('id'),
    name: m.get('name') || '',
    role: m.get('role') || '',
    qty: m.get('qty') ?? 1,
    note: m.get('note') || ''
  }
}

/** 把一个节目 Y.Map 读成普通视图对象 */
export function programView(p) {
  if (!p) return null
  const castArr = p.get('cast')
  const propsArr = p.get('props')
  return {
    id: p.get('id'),
    title: p.get('title') || '',
    duration: Number(p.get('duration')) || 0,
    entrance: p.get('entrance') || '',
    exit: p.get('exit') || '',
    conflict: !!p.get('conflict'),
    conflictNote: p.get('conflictNote') || '',
    conflictByName: p.get('conflictByName') || '',
    conflictByColor: p.get('conflictByColor') || '',
    deleted: !!p.get('deleted'),
    deletedAt: p.get('deletedAt') || null,
    createdAt: p.get('createdAt') || 0,
    cast: castArr ? castArr.toArray().map(readChild) : [],
    props: propsArr ? propsArr.toArray().map(readChild) : []
  }
}

export function getProgramRecord(id) {
  return programs.get(id) || null
}

export function getProgram(id) {
  return programView(programs.get(id))
}

/** 大纲顺序中的存活节目（已删除墓碑不在 order 中；这里再做一次防御过滤） */
export function selectOutline() {
  const ids = order.toArray()
  const out = []
  for (const id of ids) {
    const v = programView(programs.get(id))
    if (v && !v.deleted) out.push(v)
  }
  return out
}

/** 含墓碑在内的全部节目（用于悬挂批注解析原节目名） */
export function selectAllPrograms() {
  return [...programs.values()].map(programView)
}

export function programTitleById(id) {
  const v = getProgram(id)
  return v ? v.title : '（节目记录已不存在）'
}

export function annotationView(a) {
  return {
    id: a.get('id'),
    programId: a.get('programId'),
    text: a.get('text') || '',
    authorUid: a.get('authorUid') || '',
    authorName: a.get('authorName') || '未知',
    color: a.get('color') || '#64748b',
    role: a.get('role') || 'sm',
    createdAt: a.get('createdAt') || 0,
    resolved: !!a.get('resolved')
  }
}

export function selectAnnotations() {
  return annotations.toArray().map(annotationView)
}

/** 批注按“是否悬挂”分类；悬挂 = 所属节目已删除或记录不存在 */
export function selectAnnotationGroups() {
  const all = selectAnnotations().sort((a, b) => a.createdAt - b.createdAt)
  const titleMap = new Map(selectAllPrograms().map((p) => [p.id, p]))
  const active = []
  const orphan = []
  for (const a of all) {
    const p = titleMap.get(a.programId)
    if (!p || p.deleted) {
      orphan.push({ ...a, originTitle: p?.title || '（原节目已彻底移除）' })
    } else {
      active.push({ ...a, programTitle: p.title })
    }
  }
  return { active, orphan }
}

export function selectConflicts() {
  return selectOutline()
    .filter((p) => p.conflict)
    .map((p) => ({
      id: p.id,
      title: p.title,
      note: p.conflictNote,
      byName: p.conflictByName,
      byColor: p.conflictByColor,
      duration: p.duration
    }))
}

export function totalDuration(list = selectOutline()) {
  return list.reduce((sum, p) => sum + (Number(p.duration) || 0), 0)
}

/** 重名检测：返回 title(trim) -> 出现次数（仅存活节目） */
export function duplicateTitleMap(list = selectOutline()) {
  const counts = new Map()
  for (const p of list) {
    const key = (p.title || '').trim()
    if (!key) continue
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  const dup = new Map()
  for (const [title, n] of counts) if (n > 1) dup.set(title, n)
  return dup
}

export function duplicateInfoFor(title, dupMap) {
  const key = (title || '').trim()
  const n = dupMap.get(key) || 0
  return n > 1 ? { count: n } : null
}

/* ------------------------------ 元信息 ------------------------------ */

export function setEventTitle(title) {
  transact(() => meta.set('eventTitle', title.slice(0, 60)))
}

/* ------------------------------ 节目 CRUD ------------------------------ */

export function addProgram(init = {}) {
  const id = genId('p')
  transact(() => {
    const p = new Y.Map()
    programs.set(id, p) // 先挂到文档
    p.set('id', id)
    p.set('title', (init.title || '新节目').slice(0, 80))
    p.set('duration', Math.max(0, Math.min(600, Number(init.duration) || 8)))
    p.set('entrance', init.entrance || '')
    p.set('exit', init.exit || '')
    p.set('conflict', false)
    p.set('conflictNote', '')
    p.set('conflictByName', '')
    p.set('conflictByColor', '')
    p.set('deleted', false)
    p.set('deletedAt', null)
    p.set('createdAt', Date.now())
    p.set('cast', new Y.Array())
    p.set('props', new Y.Array())
    order.push([id])
  })
  return id
}

export function updateProgramField(id, key, value) {
  transact(() => {
    const p = programs.get(id)
    if (p) p.set(key, value)
  })
}

export function setProgramTitle(id, title) {
  updateProgramField(id, 'title', title.slice(0, 80))
}

export function setProgramDuration(id, minutes) {
  const n = Math.round(Number(minutes))
  if (Number.isNaN(n)) return
  updateProgramField(id, 'duration', Math.max(0, Math.min(600, n)))
}

export function setProgramNote(id, field, text) {
  if (field !== 'entrance' && field !== 'exit') return
  updateProgramField(id, field, text.slice(0, 500))
}

/**
 * 移动节目到 anchor 之前（anchor 为目标位置上的节目 id；null = 末尾）。
 * 用“删除原位置 + 插入锚点前”的 Y.Array 操作表达移动；
 * 两个页签并发拖动同一节目时，Yjs 按 CRDT 位置规则合并，
 * 不会出现一方整体覆盖另一方的顺序。
 */
export function moveProgramBefore(id, beforeId) {
  if (!id || id === beforeId) return
  transact(() => {
    const raw = order.toArray()
    const from = raw.indexOf(id)
    if (from === -1) return
    order.delete(from, 1)
    const rest = order.toArray()
    let at = rest.length
    if (beforeId) {
      const bi = rest.indexOf(beforeId)
      if (bi !== -1) at = bi
    }
    order.insert(at, [id])
  })
}

/** 上移/下移一步（按钮用；与拖拽走同一个 CRDT 移动原语） */
export function moveStep(id, dir) {
  const ids = selectOutline().map((p) => p.id)
  const i = ids.indexOf(id)
  if (i === -1) return
  if (dir < 0) {
    const anchor = ids[i - 1]
    if (anchor) moveProgramBefore(id, anchor)
  } else {
    const anchor = ids[i + 2] ?? null // 删除自己后，原下一个邻居的下一个
    moveProgramBefore(id, anchor)
  }
}

/** 删除节目：从 order 移除，数据保留为墓碑；其批注自动转为悬挂 */
export function deleteProgram(id) {
  transact(() => {
    const ids = order.toArray()
    const i = ids.indexOf(id)
    if (i !== -1) order.delete(i, 1)
    const p = programs.get(id)
    if (p) {
      p.set('deleted', true)
      p.set('deletedAt', Date.now())
    }
  })
}

/* --------------------------- 演员表 / 道具 --------------------------- */

function childArray(p, section) {
  const arr = p.get(section)
  return arr instanceof Y.Array ? arr : null
}

export function addChild(pid, section) {
  if (section !== 'cast' && section !== 'props') return null
  const id = genId(section === 'cast' ? 'c' : 'pr')
  transact(() => {
    const p = programs.get(pid)
    if (!p) return
    let arr = childArray(p, section)
    if (!arr) {
      arr = new Y.Array()
      p.set(section, arr)
    }
    const m = new Y.Map()
    m.set('id', id)
    if (section === 'cast') {
      m.set('name', '')
      m.set('role', '')
    } else {
      m.set('name', '')
      m.set('qty', 1)
      m.set('note', '')
    }
    arr.push([m])
  })
  return id
}

export function updateChild(pid, section, cid, key, value) {
  transact(() => {
    const p = programs.get(pid)
    const arr = p ? childArray(p, section) : null
    if (!arr) return
    for (const item of arr.toArray()) {
      if (item.get('id') === cid) {
        if (key === 'qty') {
          const n = Math.round(Number(value))
          item.set('qty', Number.isNaN(n) ? 1 : Math.max(0, Math.min(999, n)))
        } else {
          item.set(key, String(value).slice(0, 200))
        }
        break
      }
    }
  })
}

export function removeChild(pid, section, cid) {
  transact(() => {
    const p = programs.get(pid)
    const arr = p ? childArray(p, section) : null
    if (!arr) return
    const items = arr.toArray()
    const idx = items.findIndex((m) => m.get('id') === cid)
    if (idx !== -1) arr.delete(idx, 1)
  })
}

/* ------------------------------ 批注 ------------------------------ */

export function addAnnotation(programId, text) {
  const trimmed = (text || '').trim()
  if (!trimmed || !programId) return null
  const id = genId('an')
  transact(() => {
    const a = new Y.Map()
    a.set('id', id)
    a.set('programId', programId)
    a.set('text', trimmed.slice(0, 1000))
    a.set('authorUid', me.tabId)
    a.set('authorName', me.name || '舞台监督')
    a.set('color', me.color)
    a.set('role', me.role)
    a.set('createdAt', Date.now())
    a.set('resolved', false)
    annotations.push([a])
  })
  return id
}

export function setAnnotationResolved(id, resolved) {
  transact(() => {
    for (const a of annotations.toArray()) {
      if (a.get('id') === id) {
        a.set('resolved', !!resolved)
        break
      }
    }
  })
}

export function deleteAnnotation(id) {
  transact(() => {
    const items = annotations.toArray()
    const idx = items.findIndex((a) => a.get('id') === id)
    if (idx !== -1) annotations.delete(idx, 1)
  })
}

/* ---------------------------- 冲突标记 ---------------------------- */

export function setConflict(pid, on, note) {
  transact(() => {
    const p = programs.get(pid)
    if (!p) return
    p.set('conflict', !!on)
    if (typeof note === 'string') p.set('conflictNote', note.slice(0, 500))
    if (on) {
      p.set('conflictByName', me.name || '舞台监督')
      p.set('conflictByColor', me.color)
    } else {
      p.set('conflictByName', '')
      p.set('conflictByColor', '')
      p.set('conflictNote', '')
    }
  })
}

export function setConflictNote(pid, note) {
  updateProgramField(pid, 'conflictNote', note.slice(0, 500))
}

/* ---------------- 顺序一致性兜底（CRDT 并发移动） ---------------- */

let reconciling = false

/**
 * 正常实时同步下，一次移动的 update 会在对方下一次拖拽落定前到达，
 * 不会产生重复 id。极端情况：两个页签在断连/未同步窗口内并发对同一个
 * 节目做“删除原项 + 插入同 id 新项”，Y.Array 合并后可能出现同一 id 的
 * 两个存活项。这里按确定性规则修复：清理墓碑/缺失项，重复 id 只保留
 * 顺序中第一次出现的位置。两个页签看到的合并后序列一致，修复结果也一致，
 * 从而收敛。节目数据保存在 programs Y.Map 中，顺序修复绝不丢数据。
 */
export function reconcileOrder() {
  if (reconciling) return
  const ids = order.toArray()
  const removals = []
  const seen = new Set()
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]
    const rec = programs.get(id)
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
  if (removals.length === 0) return
  reconciling = true
  try {
    transact(() => {
      // 从后往前删，保证前面的索引不位移
      for (let k = removals.length - 1; k >= 0; k--) {
        order.delete(removals[k], 1)
      }
    })
  } finally {
    reconciling = false
  }
}

// 每次 CRDT 更新后（含远端合并、离线恢复）跑一次收敛检查
doc.on('update', () => {
  queueMicrotask(reconcileOrder)
})
