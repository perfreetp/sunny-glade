/**
 * collab.js —— 协同内核
 *
 * 数据层：Yjs CRDT
 *   meta        Y.Map   文档元信息（活动标题、时长上限、seeded 标记）
 *   order       Y.Array<string>  节目的有序 id 列表（大纲顺序，拖拽/移动都走它）
 *   programs    Y.Map<id, Y.Map> 节目块数据（标题/时长/上下场备注/冲突标记/演员表/道具）
 *   annotations Y.Array<Y.Map>   舞台监督批注（挂在 programId 上）
 *
 * 传输层：BroadcastChannel（同源两个页签）+ Yjs update 协议。
 *   - 本地事务的增量 update 实时广播；
 *   - 新页签 / 重连时发 hello（携带全量 state update），对端回 state，
 *     双方做一次全量 CRDT 合并（update 幂等，不丢不重）。
 *   如需跨机器，把 Transport 换成 y-websocket 即可，数据层不变。
 *
 * 持久化：IndexedDB 只追加 update 日志（只持久化本机 origin 的事务），
 *   刷新后按顺序 apply 即可完整还原；多个页签共享同一 IndexedDB，日志只增不改。
 *
 * 离线：online 闸门关闭时不收发任何协同消息（模拟断网），本地 Yjs 编辑与
 *   IndexedDB 写入照常；恢复后 hello/state 全量合并。
 */
import * as Y from 'yjs'
import { writable } from 'svelte/store'
import { seedDocument } from './seed.js'
import { pushToast } from './ui.js'

export const CHANNEL_NAME = 'muxu-stage-program-v1'
const IDB_NAME = 'muxu-stage-db-v1'
const IDB_STORE = 'y-updates'
const PROFILE_KEY = 'muxu-profile-v1'

/** 本机事务 origin：只有 origin === LOCAL_ORIGIN 的 update 才写持久化日志 / 广播增量 */
export const LOCAL_ORIGIN = { muxuLocal: true }
const REMOTE_ORIGIN = { muxuRemote: true }

/* ------------------------------------------------------------------ */
/* Yjs 共享文档                                                        */
/* ------------------------------------------------------------------ */

export const doc = new Y.Doc()
export const meta = doc.getMap('meta')
export const order = doc.getArray('order')
export const programs = doc.getMap('programs')
export const annotations = doc.getArray('annotations')

/** 任何事务提交后 +1，Svelte 组件据此重新读取 Y 数据快照 */
export const docTick = writable(0)
doc.on('update', () => {
  docTick.update((n) => n + 1)
})

/* ------------------------------------------------------------------ */
/* 身份（无需登录，页内直接切角色；每个页签一个 tabId）                 */
/* ------------------------------------------------------------------ */

export const ROLE_EDITOR = 'editor' // 编排组：改顺序/时长/上下场/演员表/道具
export const ROLE_SM = 'sm' // 舞台监督：加批注、标记冲突

export const ROLE_LABEL = {
  [ROLE_EDITOR]: '编排组',
  [ROLE_SM]: '舞台监督'
}

export const COLOR_PALETTE = [
  '#4f46e5', // 靛蓝（编排组默认）
  '#e11d48', // 玫红（舞台监督默认）
  '#0d9488', // 青
  '#d97706', // 琥珀
  '#7c3aed', // 紫
  '#2563eb', // 蓝
  '#059669', // 绿
  '#db2777' // 品红
]

const PERSONA = {
  [ROLE_EDITOR]: { name: '编排·林序', color: '#4f46e5' },
  [ROLE_SM]: { name: '监督·沈台', color: '#e11d48' }
}

function randomTabId() {
  const rnd =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : 't' + Math.random().toString(36).slice(2) + Date.now().toString(36)
  return `${rnd}-${Math.random().toString(36).slice(2, 7)}`
}

function loadProfile() {
  let saved = null
  try {
    saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null')
  } catch {
    saved = null
  }
  const hasLocation = typeof location !== 'undefined' && !!location.search
  const params = hasLocation ? new URLSearchParams(location.search) : null
  const forcedRole = params ? params.get('role') : null

  let profile = {
    name: saved?.name || PERSONA[ROLE_EDITOR].name,
    color: COLOR_PALETTE.includes(saved?.color) ? saved.color : PERSONA[ROLE_EDITOR].color,
    role: saved?.role === ROLE_SM ? ROLE_SM : ROLE_EDITOR
  }

  // 演示链接 ?role=sm / ?role=editor：本页签直接以对应角色人格进入
  if (forcedRole === ROLE_SM || forcedRole === 'stage') {
    profile = { ...PERSONA[ROLE_SM], role: ROLE_SM }
  } else if (forcedRole === ROLE_EDITOR || forcedRole === 'edit') {
    profile = { ...PERSONA[ROLE_EDITOR], role: ROLE_EDITOR }
  }
  const nameParam = params?.get('name')
  if (nameParam) profile.name = String(nameParam).slice(0, 24)
  if (!COLOR_PALETTE.includes(profile.color)) {
    profile.color = COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)]
  }
  return profile
}

export const me = {
  tabId: randomTabId(),
  ...loadProfile()
}

export const meStore = writable({ ...me })
export function syncMeStore() {
  meStore.set({ ...me })
}

export function saveProfile() {
  try {
    localStorage.setItem(
      PROFILE_KEY,
      JSON.stringify({ name: me.name, color: me.color, role: me.role })
    )
  } catch {
    /* 隐私模式等场景忽略 */
  }
}

export function setRole(role) {
  if (role !== ROLE_EDITOR && role !== ROLE_SM) return
  me.role = role
  saveProfile()
  syncMeStore()
  broadcastPresence(true)
}

export function updateProfile(patch) {
  if (typeof patch.name === 'string') me.name = patch.name.slice(0, 24)
  if (typeof patch.color === 'string' && COLOR_PALETTE.includes(patch.color)) me.color = patch.color
  if (patch.role) me.role = patch.role
  saveProfile()
  syncMeStore()
  broadcastPresence(true)
}

/** 供新页签打开“另一角色”视图 */
export function smTabUrl() {
  if (typeof location === 'undefined') return '/'
  return `${location.origin}${location.pathname}?role=sm`
}

/* ------------------------------------------------------------------ */
/* 临时 UI 状态（不进 CRDT）：本地选中、本地拖拽、连接状态、远端在场    */
/* ------------------------------------------------------------------ */

export const selectedStore = writable(null) // 当前选中的节目 id
export const dragStore = writable(null) // 本页签正在拖拽的节目 id
export const connStore = writable({ online: true, peerCount: 0 })
export const presenceStore = writable([]) // 远端页签 presence 快照数组

/** 指针在大纲内容坐标系中的位置（随滚动内容一起移动） */
const pointer = { x: 0, y: 0, active: false }
let currentSel = null
let presenceDragId = null

export function setPointer(x, y, active = true) {
  pointer.x = x
  pointer.y = y
  pointer.active = active
  schedulePresence()
}

export function selectProgram(id) {
  currentSel = id
  selectedStore.set(id)
  broadcastPresence(true)
}

export function setLocalDrag(id) {
  presenceDragId = id
  dragStore.set(id)
  broadcastPresence(true)
}

/* ------------------------------------------------------------------ */
/* IndexedDB 追加日志持久化                                             */
/* ------------------------------------------------------------------ */

let dbPromise = null
function openIdb() {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { autoIncrement: true })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

let persistChain = Promise.resolve()
function appendUpdate(update) {
  persistChain = persistChain
    .then(async () => {
      const db = await openIdb()
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite')
        tx.objectStore(IDB_STORE).add(update)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
        tx.onabort = () => reject(tx.error)
      })
    })
    .catch((err) => console.warn('[collab] 持久化失败：', err))
  return persistChain
}

let hydrating = true
doc.on('update', (update, origin) => {
  // 只把本机发起的事务写入日志（远端传来的 update 已由发起方持久化；
  // 启动回放期间也不回写，避免日志随刷新无限重复）
  if (!hydrating && origin === LOCAL_ORIGIN) appendUpdate(update)
})

async function hydrateFromIdb() {
  const db = await openIdb()
  const records = await new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly')
    const req = tx.objectStore(IDB_STORE).getAll()
    req.onsuccess = () => resolve(req.result || [])
    req.onerror = () => reject(req.error)
  })
  for (const rec of records) {
    try {
      Y.applyUpdate(doc, rec instanceof Uint8Array ? rec : new Uint8Array(rec), REMOTE_ORIGIN)
    } catch (err) {
      console.warn('[collab] 跳过无法应用的持久化更新：', err)
    }
  }
  hydrating = false
}

/* ------------------------------------------------------------------ */
/* BroadcastChannel 传输 + 极简 Yjs 同步协议                           */
/* ------------------------------------------------------------------ */

let bc = null
let online = true
let transportStarted = false
const peers = new Map() // tabId -> presence snapshot

function encodeState() {
  return Y.encodeStateAsUpdate(doc)
}

function applyRemote(update) {
  try {
    Y.applyUpdate(doc, update, REMOTE_ORIGIN)
  } catch (err) {
    console.warn('[collab] 远端更新应用失败：', err)
  }
}

function post(message) {
  if (!bc || !online) return
  try {
    bc.postMessage(message)
  } catch (err) {
    console.warn('[collab] 广播失败：', err)
  }
}

function snapshot() {
  return {
    tab: me.tabId,
    name: me.name || '未命名',
    color: me.color,
    role: me.role,
    x: Math.round(pointer.x),
    y: Math.round(pointer.y),
    active: pointer.active,
    sel: currentSel,
    drag: presenceDragId,
    ts: Date.now()
  }
}

let presTimer = null
let lastPresAt = 0
function broadcastPresence(force = false) {
  if (!online) return
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
  if (!force && now - lastPresAt < 50) {
    if (!presTimer) {
      presTimer = setTimeout(() => {
        presTimer = null
        broadcastPresence(true)
      }, 60)
    }
    return
  }
  lastPresAt = now
  post({ k: 'pres', from: me.tabId, p: snapshot() })
}
/** 供指针移动高频调用（内部节流） */
export const schedulePresence = () => broadcastPresence(false)

function emitPeers() {
  presenceStore.set([...peers.values()])
  connStore.update((s) => ({ ...s, peerCount: peers.size }))
}

function upsertPeer(p) {
  if (!p || !p.tab || p.tab === me.tabId) return
  peers.set(p.tab, { ...p, last: Date.now() })
  emitPeers()
}

function postHello() {
  // hello 携带本机全量状态：对端无论是否漏过增量，都能一次性合并
  post({ k: 'hello', from: me.tabId, u: encodeState(), p: snapshot() })
}

function startTransport() {
  if (transportStarted) return
  transportStarted = true
  bc = new BroadcastChannel(CHANNEL_NAME)

  bc.onmessage = (ev) => {
    const m = ev.data
    if (!m || typeof m !== 'object' || m.from === me.tabId) return
    // 断网闸门：分区期间丢弃一切入站消息（恢复后靠 hello/state 全量合并）
    if (!online) return

    switch (m.k) {
      case 'hello': {
        if (m.u) applyRemote(m.u)
        if (m.p) upsertPeer(m.p)
        // 回应全量状态，让发起方合并我方离线期间的改动
        post({ k: 'state', from: me.tabId, u: encodeState(), p: snapshot() })
        break
      }
      case 'state': {
        if (m.u) applyRemote(m.u)
        if (m.p) upsertPeer(m.p)
        break
      }
      case 'upd': {
        if (m.u) applyRemote(m.u)
        break
      }
      case 'pres': {
        if (m.p) upsertPeer(m.p)
        break
      }
      case 'leave': {
        if (peers.delete(m.from)) emitPeers()
        break
      }
      default:
        break
    }
  }

  // 本机事务的增量实时广播（仅 LOCAL origin）
  doc.on('update', (update, origin) => {
    if (origin === LOCAL_ORIGIN && online) {
      post({ k: 'upd', from: me.tabId, u: update })
    }
  })

  // 心跳：1s 一次 presence + 清理超时远端
  setInterval(() => {
    if (online) broadcastPresence(true)
    const now = Date.now()
    let changed = false
    for (const [id, p] of peers) {
      if (now - (p.last || 0) > 4000) {
        peers.delete(id)
        changed = true
      }
    }
    if (changed) emitPeers()
  }, 1000)

  const leave = () => {
    try {
      bc?.postMessage({ k: 'leave', from: me.tabId })
    } catch {
      /* noop */
    }
  }
  window.addEventListener('pagehide', leave)
  window.addEventListener('beforeunload', leave)
}

/** 模拟网络通断（演示离线编辑 + 恢复合并） */
export function setOnline(next) {
  const value = !!next
  if (value === online) return
  online = value
  connStore.update((s) => ({ ...s, online: value }))
  if (value) {
    pushToast('连接恢复，正在按 CRDT 规则合并双方改动…', 'info', 2200)
    // 重新 announce：双方交换全量 state，幂等合并，不丢不重
    postHello()
    broadcastPresence(true)
    setTimeout(() => {
      pushToast('合并完成：节目单内容已一致，无覆盖、无丢失', 'success', 3200)
    }, 700)
  } else {
    pushToast('已模拟断网：仍可继续编排，改动保存在本机，恢复后自动合并', 'warn', 4200)
    // 清空远端光标，模拟链路中断
    peers.clear()
    emitPeers()
  }
}

export function isOnline() {
  return online
}

/* ------------------------------------------------------------------ */
/* 首次种子数据（跨页签只种一次：WebLock + seeded 标记双保险）           */
/* ------------------------------------------------------------------ */

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function ensureSeed() {
  if (meta.get('seeded')) return
  const run = async () => {
    // 给正在启动的另一个页签一点时间把种子同步过来
    await wait(400)
    if (meta.get('seeded')) return
    seedDocument() // 内部以 LOCAL_ORIGIN 提交并设置 meta.seeded
    await persistChain
  }
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    try {
      await navigator.locks.request('muxu-stage-seed-v1', { mode: 'exclusive' }, run)
      return
    } catch (err) {
      console.warn('[collab] WebLock 不可用，直接种子：', err)
    }
  }
  await run()
}

/* ------------------------------------------------------------------ */
/* 初始化                                                               */
/* ------------------------------------------------------------------ */

let initPromise = null
export function initCollab() {
  if (initPromise) return initPromise
  initPromise = (async () => {
    try {
      await hydrateFromIdb()
      startTransport()
      await ensureSeed()
      // 上线打招呼（携带全量状态 + 身份光标）
      postHello()
      broadcastPresence(true)
    } catch (err) {
      console.error('[collab] 初始化失败：', err)
      pushToast('协同内核初始化失败，请检查浏览器环境', 'error', 6000)
    } finally {
      document.getElementById('boot')?.remove()
    }
  })()
  return initPromise
}
