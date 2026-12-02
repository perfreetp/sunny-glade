// 全局状态：design（蛋糕方案）、selectedIndex（选中层）、ui（视图/面板）、
// analysisState（manifold 分析结果）、eventLog（结构判断日志）。
import { writable, get } from 'svelte/store';
import {
  createDesign,
  wrapAngle,
  shapeLabel,
  TIER_NAMES,
} from './model.js';
import { analyzeDesign, getManifold } from './contact.js';

const STORAGE_KEY = 'fondant-cake-studio:v1';

export const design = writable(null);
export const selectedIndex = writable(1); // 默认选中中层（最能体现上下接触面联动）
export const ui = writable({
  view: 'start', // 'start' | 'studio' | 'diagram'
  leftOpen: true,
  rightOpen: true,
});
export const analysisState = writable({ phase: 'idle', data: null, error: null });
export const manifoldPhase = writable('loading'); // loading | ready | error
export const eventLog = writable([]);

let logSeq = 0;
export function logEvent(text, kind = 'info') {
  const entry = { id: ++logSeq, time: new Date(), text, kind };
  eventLog.update((list) => [entry, ...list].slice(0, 50));
}

export function loadSavedDesign() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (d && Array.isArray(d.tiers) && d.tiers.length === 3 && d.tiers.every((t) => t.shape && typeof t.size === 'number')) {
      return d;
    }
  } catch {
    /* ignore */
  }
  return null;
}

// 自动持久化（滑块拖动时节流写入）
let saveTimer = null;
design.subscribe((d) => {
  if (!d) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
    } catch {
      /* 存储满或隐私模式时忽略 */
    }
  }, 250);
});

// ---------- 分析流水线：design 变化 -> 防抖 -> manifold 布尔计算 ----------
let runToken = 0;
let debounceTimer = null;
let lastIfaceSig = {};

export function startAnalysisLoop() {
  design.subscribe((d) => {
    if (!d) {
      analysisState.set({ phase: 'idle', data: null, error: null });
      return;
    }
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => runAnalysis(d), 55);
  });

  // 预热 wasm
  getManifoldSafe();
}

async function getManifoldSafe() {
  try {
    await getManifold();
    manifoldPhase.set('ready');
  } catch (err) {
    manifoldPhase.set('error');
    console.error('manifold init failed', err);
    logEvent('实体运算内核加载失败，接触面布尔不可用', 'error');
  }
}

async function runAnalysis(d) {
  const token = ++runToken;
  analysisState.update((s) => ({ ...s, phase: 'computing' }));
  try {
    const data = await analyzeDesign(d);
    if (token !== runToken) return;

    // 对比上一次接口状态，产出“重新排布 / 红点 / 悬空”事件日志
    for (const it of data.interfaces) {
      const prev = lastIfaceSig[it.index];
      const cur = { count: it.pillarCount, red: it.redCount, over: it.suggestCenter || it.overhangPct > 25 };
      if (prev) {
        if (prev.count !== cur.count) {
          logEvent(
            `接口${it.index + 1}（${it.label}）柱位重新排布：${prev.count} 根 → ${cur.count} 根（${it.upper.name}尺寸 ${it.upper.size}cm）`,
            'pillar',
          );
        }
        if (prev.red === 0 && cur.red > 0) {
          logEvent(`接口${it.index + 1} 检测到 ${cur.red} 根柱顶从${it.upper.name}边缘露出，已标红点`, 'danger');
        } else if (prev.red > 0 && cur.red === 0) {
          logEvent(`接口${it.index + 1} 柱顶露边已消除，柱位校验恢复`, 'ok');
        }
        if (!prev.over && cur.over) {
          logEvent(`接口${it.index + 1} ${it.upper.name}悬空 ${it.overhangPct}%，超过预警比例`, 'warn');
        }
      }
      lastIfaceSig[it.index] = cur;
    }

    analysisState.set({ phase: 'ready', data, error: null });
  } catch (err) {
    if (token !== runToken) return;
    console.error('analysis failed', err);
    analysisState.set({ phase: 'error', data: null, error: String(err?.message || err) });
  }
}

// ---------- 动作 ----------
export function startNewCake({ guests, shape, name } = {}) {
  const d = createDesign({ guests, shape, name: name?.trim() || undefined });
  lastIfaceSig = {};
  design.set(d);
  selectedIndex.set(1);
  ui.update((u) => ({ ...u, view: 'studio' }));
  logEvent(
    `新建三层蛋糕：${guests} 人 → 底层${shape === 'box' ? '边长' : '直径'} ${d.tiers[0].size}cm；三层尺寸 ${d.tiers.map((t) => t.size).join(' / ')}cm`,
    'create',
  );
}

export function continueSaved() {
  const d = loadSavedDesign();
  if (!d) return false;
  lastIfaceSig = {};
  design.set(d);
  ui.update((u) => ({ ...u, view: 'studio' }));
  logEvent('已恢复上次保存的方案', 'info');
  return true;
}

export function openStart() {
  ui.update((u) => ({ ...u, view: 'start' }));
}
export function openDiagram() {
  ui.update((u) => ({ ...u, view: 'diagram' }));
}
export function backToStudio() {
  ui.update((u) => ({ ...u, view: 'studio' }));
}

export function patchTier(i, patch) {
  design.update((d) => {
    if (!d) return d;
    return { ...d, tiers: d.tiers.map((t, idx) => (idx === i ? { ...t, ...patch } : t)) };
  });
}

export function setTierShape(i, shape) {
  patchTier(i, { shape });
  logEvent(`${TIER_NAMES[i]} 截面切换为${shapeLabel(shape)}（尺寸参数不变）`, 'edit');
}

// 环形把手增量旋转：角度叠加；首次转动时若错位量为 0，给一个基础错位量让上层立刻歪出去
export function rotateSelectedBy(deltaDeg) {
  const i = get(selectedIndex);
  design.update((d) => {
    if (!d) return d;
    const t = d.tiers[i];
    const nextAngle = Math.round(wrapAngle((Number(t.offsetAngle) || 0) + deltaDeg) * 10) / 10;
    const patch = { offsetAngle: nextAngle };
    if ((Number(t.offsetDist) || 0) < 0.4) patch.offsetDist = 1.8;
    return { ...d, tiers: d.tiers.map((x, idx) => (idx === i ? { ...x, ...patch } : x)) };
  });
}

export function beginRingGesture() {
  const i = get(selectedIndex);
  const d = get(design);
  if (!d) return;
  const t = d.tiers[i];
  if ((Number(t.offsetDist) || 0) < 0.4) {
    patchTier(i, { offsetDist: 1.8 });
  }
}

export function setPillarMode(i, mode) {
  design.update((d) => (d ? { ...d, pillarMode: { ...d.pillarMode, [i]: mode } } : d));
  logEvent(`接口${i + 1} 承重柱排布模式 → ${mode === 'auto' ? '自动（按上层尺寸）' : `${mode} 根`}`, 'pillar');
}

export function toggleCenterPillar(i) {
  const d = get(design);
  if (!d) return;
  const next = !d.centerPillars[i];
  design.update((cur) => ({ ...cur, centerPillars: { ...cur.centerPillars, [i]: next } }));
  logEvent(next ? `接口${i + 1} 已在接触区形心添加中柱` : `接口${i + 1} 已移除中柱`, next ? 'pillar' : 'info');
}

export function toggleFlag(key) {
  design.update((d) => (d ? { ...d, flags: { ...d.flags, [key]: !d.flags[key] } } : d));
}

export function patchBoard(patch) {
  design.update((d) => (d ? { ...d, ...patch } : d));
}

export function renameDesign(name) {
  design.update((d) => (d ? { ...d, name } : d));
}

export function resetAll() {
  localStorage.removeItem(STORAGE_KEY);
  design.set(null);
  ui.update((u) => ({ ...u, view: 'start' }));
}
