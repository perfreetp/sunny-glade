import { reactive, computed } from 'vue';
import { findConflicts } from '../../shared/schedule.js';

/** 全局状态（轻量 store，不引 pinia） */
export const store = reactive({
  plans: [],
  plan: null,          // 当前计划元信息
  resources: [],
  steps: [],
  deps: [],
  viewMode: 'instrument', // instrument | step
  pxPerMin: 0.35,         // 缩放
  preview: new Map(),     // 拖拽预览: id -> {start, duration, resourceId}
  previewClamped: false,
  focusRequest: null,     // {time, ids, nonce} 冲突定位
  flashIds: new Set(),
  showConflicts: true,
});

/** 应用预览后的“有效步骤” */
export const effectiveSteps = computed(() => {
  if (!store.preview || store.preview.size === 0) return store.steps;
  return store.steps.map((s) => {
    const p = store.preview.get(s.id);
    return p ? { ...s, ...p } : s;
  });
});

/** 冲突对（基于有效步骤，拖动时实时刷新） */
export const conflicts = computed(() => findConflicts(effectiveSteps.value));

export const conflictStepIds = computed(() => {
  const set = new Set();
  for (const c of conflicts.value) { set.add(c.a.id); set.add(c.b.id); }
  return set;
});

export const resourceName = computed(() => {
  const m = {};
  for (const r of store.resources) m[r.id] = r.name;
  return m;
});

export function requestFocus(timeMin, ids) {
  store.focusRequest = { time: timeMin, ids, nonce: Date.now() };
  store.flashIds = new Set(ids);
  setTimeout(() => { store.flashIds = new Set(); }, 2600);
}
