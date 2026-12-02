/**
 * 文档存储 + 同文档跨标签页协同
 * - localStorage 持久化(同一浏览器即「同一份文档」)
 * - BroadcastChannel 实时同步
 * - 参照件移动:高频 op,带版本号 v 与来源 origin,两端同时拖同一参照件时按 v 裁决、平局按 origin
 * - 结构性修改(挂毯/墙/素材增删/配色):整体状态,按 version 裁决
 */
import { writable } from 'svelte/store';
import {
  STORAGE_KEY,
  CHANNEL_NAME,
  DEFAULT_WALL,
  DEFAULT_TAPESTRY
} from './constants.js';

const ORIGIN = `${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36)}`;

function freshDoc() {
  return {
    version: 1,
    wall: { ...DEFAULT_WALL },
    bgImage: null, // { dataUrl, opacity, fitW } 仅本地持久化,不进广播
    tapestry: structuredClone(DEFAULT_TAPESTRY),
    references: [
      // 默认放一个人形 + 一张双人床,方便开箱即用
      {
        id: rid('human'),
        type: 'human',
        name: '人形比例尺 1.75m',
        x: 0.25,
        bottom: 0,
        w: 0.5,
        h: 1.75,
        v: 0,
        origin: ORIGIN
      },
      {
        id: rid('bed'),
        type: 'bed',
        name: '双人床(床头)',
        x: 2.6,
        bottom: 0,
        w: 1.8,
        h: 1.1,
        v: 0,
        origin: ORIGIN
      }
    ]
  };
}

export function rid(prefix = 'r') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return freshDoc();
    const doc = JSON.parse(raw);
    // 轻量结构校验
    if (!doc.wall || !doc.tapestry || !Array.isArray(doc.references)) return freshDoc();
    return doc;
  } catch {
    return freshDoc();
  }
}

class DocStore {
  constructor() {
    this.doc = load();
    this.store = writable(this.doc);
    this.saveTimer = null;
    this.channel = null;
    try {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (e) => this.onRemote(e.data);
      // 上线握手:让已打开的标签页回传最新状态
      this.post({ kind: 'hello', origin: ORIGIN });
    } catch {
      this.channel = null;
    }
    // 跨标签页 storage 事件兜底(例如 BroadcastChannel 不可用时)
    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const remote = JSON.parse(e.newValue);
          if (remote.version > this.doc.version) this.replace(remote, false);
        } catch { /* ignore */ }
      }
    });
  }

  subscribe = (fn) => this.store.subscribe(fn);
  get = () => this.doc;

  /* ————— 本地提交 ————— */

  /** 结构性修改:改完整体广播,version+1 */
  commit(mutator) {
    mutator(this.doc);
    this.doc.version += 1;
    this.persist();
    this.store.set(this.doc);
    this.post({ kind: 'state', doc: this.stripBg(this.doc), origin: ORIGIN });
  }

  /** 参照件拖动:高频 op,只带增量与版本号 */
  moveRef(id, x, bottom) {
    const ref = this.doc.references.find((r) => r.id === id);
    if (!ref) return;
    ref.x = x;
    ref.bottom = bottom;
    ref.v = (ref.v || 0) + 1;
    ref.origin = ORIGIN;
    this.persist();
    this.store.set(this.doc);
    this.post({ kind: 'op', op: { type: 'ref-move', id, x, bottom, v: ref.v }, origin: ORIGIN });
  }

  addRef(item) {
    this.commit((d) => {
      d.references.push({ ...item, v: 0, origin: ORIGIN });
    });
  }

  removeRef(id) {
    this.commit((d) => {
      d.references = d.references.filter((r) => r.id !== id);
    });
  }

  resetDoc() {
    const fresh = freshDoc();
    this.doc = fresh;
    this.persist();
    this.store.set(this.doc);
    this.post({ kind: 'state', doc: this.stripBg(fresh), origin: ORIGIN });
  }

  /* ————— 远端消息 ————— */

  onRemote(msg) {
    if (!msg || msg.origin === ORIGIN) return;
    if (msg.kind === 'hello') {
      this.post({ kind: 'welcome', doc: this.stripBg(this.doc), origin: ORIGIN });
      return;
    }
    if (msg.kind === 'welcome' || msg.kind === 'state') {
      const remote = msg.doc;
      if (remote.version >= this.doc.version) {
        this.replace(remote, true);
      }
      return;
    }
    if (msg.kind === 'op' && msg.op.type === 'ref-move') {
      this.applyMoveOp(msg.op, msg.origin);
    }
  }

  /**
   * 两端同时改同一参照件的合并:
   * op.v > 本地 v → 接受;相等时比较 origin 字符串,稳定裁决,避免回环抖动
   */
  applyMoveOp(op, fromOrigin) {
    const ref = this.doc.references.find((r) => r.id === op.id);
    if (!ref) return;
    const localV = ref.v || 0;
    const take = op.v > localV || (op.v === localV && fromOrigin > (ref.origin || ''));
    if (!take) return;
    ref.x = op.x;
    ref.bottom = op.bottom;
    ref.v = op.v;
    ref.origin = fromOrigin;
    this.persist();
    this.store.set(this.doc);
  }

  replace(remote, keepBg) {
    const bg = keepBg === false ? remote.bgImage : this.doc.bgImage;
    this.doc = { ...remote, bgImage: bg ?? remote.bgImage ?? null };
    this.persist();
    this.store.set(this.doc);
  }

  /* ————— 基础设施 ————— */

  stripBg(doc) {
    const clone = structuredClone(doc);
    clone.bgImage = null; // dataUrl 可能很大,不进广播;各端各自导入
    return clone;
  }

  post(msg) {
    try { this.channel?.postMessage(msg); } catch { /* ignore */ }
  }

  persist() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.doc)); } catch { /* 配额超限时忽略 */ }
    }, 250);
  }
}

export const docStore = new DocStore();
export { ORIGIN };
