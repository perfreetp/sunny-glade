<template>
  <div class="gantt-wrap">
    <!-- 左上角固定块 -->
    <div class="corner" :style="{ width: LABEL_W + 'px', height: AXIS_H + 'px' }">
      {{ viewMode === 'instrument' ? '仪器 / 操作位' : '步骤' }}
    </div>

    <!-- 时间轴（横向同步滚动） -->
    <div class="axis" ref="axisRef" :style="{ left: LABEL_W + 'px', height: AXIS_H + 'px' }">
      <div :style="{ width: totalWidth + 'px', position: 'relative', height: '100%' }">
        <div
          v-for="t in ticks" :key="t.x"
          class="tick" :class="{ major: t.major }"
          :style="{ left: t.x + 'px' }"
        >
          <span v-if="t.major" class="tick-label">{{ t.label }}</span>
        </div>
      </div>
    </div>

    <!-- 左侧行标签（纵向同步滚动） -->
    <div class="labels" ref="labelsRef" :style="{ top: AXIS_H + 'px', width: LABEL_W + 'px' }">
      <div :style="{ height: rows.length * ROW_H + 'px' }">
        <div
          v-for="(row, i) in rows" :key="row.key"
          class="label-row" :style="{ height: ROW_H + 'px' }"
          :title="row.label"
        >
          <span class="label-text">{{ row.label }}</span>
          <el-tag v-if="row.kind" size="small" :type="row.kind === 'instrument' ? 'primary' : 'success'" effect="plain">
            {{ row.kind === 'instrument' ? '仪器' : '工位' }}
          </el-tag>
        </div>
      </div>
    </div>

    <!-- 主画布 -->
    <div
      class="canvas-scroll" ref="bodyRef"
      :style="{ left: LABEL_W + 'px', top: AXIS_H + 'px' }"
      @scroll="onScroll"
    >
      <div class="canvas" :style="{ width: totalWidth + 'px', height: rows.length * ROW_H + 'px' }">
        <!-- 行背景 + 日网格线 -->
        <div
          v-for="(row, i) in rows" :key="'bg' + row.key"
          class="row-bg" :class="{ alt: i % 2 === 1 }"
          :style="{ top: i * ROW_H + 'px', height: ROW_H + 'px', width: totalWidth + 'px' }"
        ></div>
        <div
          v-for="t in ticks" :key="'gl' + t.x"
          class="grid-line" :class="{ major: t.major }"
          :style="{ left: t.x + 'px', height: rows.length * ROW_H + 'px' }"
        ></div>

        <!-- 依赖连线（悬停步骤的直接前驱/后继） -->
        <svg class="dep-svg" :width="totalWidth" :height="rows.length * ROW_H">
          <line
            v-for="(l, i) in depLines" :key="i"
            :x1="l.x1" :y1="l.y1" :x2="l.x2" :y2="l.y2"
            stroke="#e6a23c" stroke-width="1.5" marker-end="url(#arrow)"
          />
          <defs>
            <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 z" fill="#e6a23c" />
            </marker>
          </defs>
        </svg>

        <!-- 步骤块（仅渲染可视窗口内的） -->
        <div
          v-for="b in visibleBlocks" :key="b.step.id"
          class="block"
          :class="[
            'type-' + b.step.type,
            {
              conflict: b.conflict, locked: b.step.locked, cascaded: b.cascaded,
              dragging: b.dragging, flash: b.flash, readonly: !editable,
            },
          ]"
          :style="blockStyle(b)"
          @pointerdown="onBlockDown($event, b)"
          @pointerenter="hoverStep = b.step.id"
          @pointerleave="hoverStep = null"
          :title="blockTitle(b)"
        >
          <span class="block-name">{{ b.step.name }}</span>
          <span v-if="b.step.locked" class="lock-ico">🔒</span>
          <span v-if="b.devDays !== null" class="dev-badge" :class="b.devDays > 0 ? 'late' : 'early'">
            {{ b.devDays > 0 ? '+' : '' }}{{ b.devDays.toFixed(1) }}d
          </span>
          <span
            v-if="editable && !b.step.locked"
            class="resize-handle"
            @pointerdown.stop="onResizeDown($event, b)"
          ></span>
          <!-- 实际执行位置标记 -->
          <span
            v-if="b.step.actualStart != null"
            class="actual-marker"
            :style="{ left: (b.step.actualStart - b.start) * px + 'px' }"
            :title="'实际开始 ' + fmtTime(b.step.actualStart)"
          ></span>
        </div>

        <!-- 拖拽提示 -->
        <div v-if="drag.tip" class="drag-tip" :style="{ left: drag.tipX + 'px', top: drag.tipY + 'px' }">
          {{ drag.tip }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch, onMounted, onBeforeUnmount } from 'vue';
import { ElMessage } from 'element-plus';
import { store, effectiveSteps, conflictStepIds, resourceName } from '../store.js';
import { cascade, fmtTime, fmtDur, deviationDays } from '../../../shared/schedule.js';

const props = defineProps({
  editable: { type: Boolean, default: true },
});
const emit = defineEmits(['apply']);

const LABEL_W = 180;
const AXIS_H = 40;
const ROW_H = 36;

const axisRef = ref(null);
const labelsRef = ref(null);
const bodyRef = ref(null);
const hoverStep = ref(null);

const px = computed(() => store.pxPerMin);
const viewMode = computed(() => store.viewMode);

/* ---------- 视口（横向虚拟化） ---------- */
const view = ref({ left: 0, width: 1600 });
function onScroll() {
  const el = bodyRef.value;
  if (!el) return;
  if (axisRef.value) axisRef.value.scrollLeft = el.scrollLeft;
  if (labelsRef.value) labelsRef.value.scrollTop = el.scrollTop;
  view.value = { left: el.scrollLeft, width: el.clientWidth };
}
let ro;
onMounted(() => {
  ro = new ResizeObserver(() => onScroll());
  if (bodyRef.value) ro.observe(bodyRef.value);
  onScroll();
});
onBeforeUnmount(() => ro && ro.disconnect());

/* ---------- 行 ---------- */
const rows = computed(() => {
  if (viewMode.value === 'instrument') {
    return store.resources.map((r) => ({
      key: 'r' + r.id, label: r.name, kind: r.kind, resourceId: r.id,
    }));
  }
  const sorted = [...store.steps].sort((a, b) => a.start - b.start);
  return sorted.map((s) => ({ key: 's' + s.id, label: s.name, stepId: s.id }));
});

const rowIndexOfStep = computed(() => {
  const m = new Map();
  if (viewMode.value === 'instrument') {
    const idx = new Map(rows.value.map((r, i) => [r.resourceId, i]));
    for (const s of store.steps) m.set(s.id, idx.get(s.resourceId) ?? 0);
  } else {
    rows.value.forEach((r, i) => m.set(r.stepId, i));
  }
  return m;
});

/* ---------- 时间范围与刻度 ---------- */
const horizon = computed(() => {
  let max = 1440 * 2;
  for (const s of store.steps) {
    max = Math.max(max, s.start + s.duration, (s.actualStart ?? 0) + (s.actualDuration ?? 0));
  }
  return max + 1440;
});
const totalWidth = computed(() => Math.ceil(horizon.value * px.value));

const ticks = computed(() => {
  const out = [];
  const p = px.value;
  const dayPx = 1440 * p;
  for (let d = 0; d * 1440 < horizon.value; d++) {
    out.push({ x: d * dayPx, major: true, label: `第${d}天` });
    if (dayPx >= 220) {
      for (const h of [6, 12, 18]) out.push({ x: d * dayPx + h * 60 * p, major: false });
    }
  }
  return out;
});

/* ---------- 块 ---------- */
const blocksByRow = computed(() => {
  const map = new Map();
  const eff = effectiveSteps.value;
  const previewing = store.preview.size > 0;
  for (const s of eff) {
    const ri = rowIndexOfStep.value.get(s.id);
    if (ri == null) continue;
    const cascaded = previewing && store.preview.has(s.id) && s.id !== drag.id;
    const b = {
      step: s,
      start: s.start,
      duration: s.duration,
      row: ri,
      cascaded,
      dragging: s.id === drag.id,
      conflict: conflictStepIds.value.has(s.id),
      flash: store.flashIds.has(s.id),
      devDays: deviationDays(s),
    };
    if (!map.has(ri)) map.set(ri, []);
    map.get(ri).push(b);
  }
  return map;
});

const visibleBlocks = computed(() => {
  const buf = 600 / px.value; // 视口外缓冲（分钟）
  const vStart = view.value.left / px.value - buf;
  const vEnd = (view.value.left + view.value.width) / px.value + buf;
  const out = [];
  for (const list of blocksByRow.value.values()) {
    for (const b of list) {
      if (b.start + b.duration >= vStart && b.start <= vEnd) out.push(b);
    }
  }
  return out;
});

function blockStyle(b) {
  return {
    left: b.start * px.value + 'px',
    top: b.row * ROW_H + 5 + 'px',
    width: Math.max(4, b.duration * px.value) + 'px',
    height: ROW_H - 10 + 'px',
  };
}

function blockTitle(b) {
  const s = b.step;
  let t = `${s.name}\n${s.type} · ${fmtDur(s.duration)} · ${resourceName.value[s.resourceId] || ''}\n计划 ${fmtTime(s.start)}`;
  if (s.actualStart != null) t += `\n实际 ${fmtTime(s.actualStart)}`;
  if (s.locked) t += '\n🔒 里程碑（锁定，不顺延）';
  return t;
}

/* ---------- 依赖连线（悬停） ---------- */
const depLines = computed(() => {
  const id = hoverStep.value;
  if (!id) return [];
  const lines = [];
  const posOf = (sid) => {
    const s = effectiveSteps.value.find((x) => x.id === sid);
    const ri = rowIndexOfStep.value.get(sid);
    if (!s || ri == null) return null;
    return { x1: (s.start + s.duration) * px.value, x2: s.start * px.value, y: ri * ROW_H + ROW_H / 2 };
  };
  const me = posOf(id);
  if (!me) return [];
  for (const d of store.deps) {
    let from, to;
    if (d.stepId === id) { from = posOf(d.dependsOn); to = me; }
    else if (d.dependsOn === id) { from = me; to = posOf(d.stepId); }
    else continue;
    if (from && to) lines.push({ x1: from.x1, y1: from.y, x2: to.x2, y2: to.y });
  }
  return lines;
});

/* ---------- 拖拽 / 拉伸 ---------- */
const drag = reactive({ id: null, mode: null, startX: 0, origStart: 0, origDur: 0, moved: false, tip: null, tipX: 0, tipY: 0 });
let rafId = 0;
let pendingX = 0;

function onBlockDown(e, b) {
  if (!props.editable || b.step.locked) return;
  if (e.button !== 0) return;
  beginDrag(e, b, 'move');
}

function onResizeDown(e, b) {
  if (!props.editable) return;
  beginDrag(e, b, 'resize');
}

function beginDrag(e, b, mode) {
  drag.id = b.step.id;
  drag.mode = mode;
  drag.startX = e.clientX;
  drag.origStart = b.step.start;
  drag.origDur = b.step.duration;
  drag.moved = false;
  window.addEventListener('pointermove', onDragMove);
  window.addEventListener('pointerup', onDragUp, { once: true });
  e.preventDefault();
}

function onDragMove(e) {
  pendingX = e.clientX;
  if (!rafId) rafId = requestAnimationFrame(applyDragFrame);
  // 提示位置
  const rect = bodyRef.value?.getBoundingClientRect();
  if (rect) {
    drag.tipX = e.clientX - rect.left + bodyRef.value.scrollLeft + 12;
    drag.tipY = e.clientY - rect.top + bodyRef.value.scrollTop - 30;
  }
}

function applyDragFrame() {
  rafId = 0;
  const dx = pendingX - drag.startX;
  if (!drag.moved && Math.abs(dx) < 3) return;
  drag.moved = true;
  const dMin = dx / px.value;
  const direct = new Map();
  if (drag.mode === 'move') {
    const newStart = snap(drag.origStart + dMin);
    direct.set(drag.id, { start: newStart });
    drag.tip = `${fmtTime(newStart)}（拖动中，松手落库）`;
  } else {
    const newDur = snap(drag.origDur + dMin, 5);
    direct.set(drag.id, { start: drag.origStart, duration: newDur });
    drag.tip = `时长 ${fmtDur(newDur)}（拖动中，松手落库）`;
  }
  // 本地级联预览（不落库）
  const result = cascade(store.steps, store.deps, direct);
  store.preview = result.changes;
  store.previewClamped = result.clamped;
  if (result.clamped && result.blockedBy) {
    drag.tip += ` ⚠ 被里程碑「${result.blockedBy.name}」拦截`;
  }
}

function onDragUp() {
  window.removeEventListener('pointermove', onDragMove);
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  const wasMoved = drag.moved;
  const changes = store.preview;
  const clamped = store.previewClamped;
  drag.id = null; drag.mode = null; drag.tip = null;
  store.preview = new Map();
  store.previewClamped = false;
  if (!wasMoved || !changes || changes.size === 0) return;

  if (clamped) {
    ElMessage.warning('已到达里程碑锁定边界：里程碑步骤不顺延，其前序步骤被拦截在此');
  }
  const payload = [...changes.entries()].map(([id, v]) => ({
    id, start: v.start, duration: v.duration, resourceId: v.resourceId,
  }));
  emit('apply', payload);
}

function snap(v, unit = 5) {
  return Math.max(0, Math.round(v / unit) * unit);
}

/* ---------- 冲突定位 ---------- */
watch(
  () => store.focusRequest,
  (req) => {
    if (!req || !bodyRef.value) return;
    const x = req.time * px.value;
    bodyRef.value.scrollLeft = Math.max(0, x - bodyRef.value.clientWidth / 3);
    // 步骤视角下也滚动到对应行
    if (viewMode.value === 'step' && req.ids?.length) {
      const ri = rowIndexOfStep.value.get(req.ids[0]);
      if (ri != null) bodyRef.value.scrollTop = Math.max(0, ri * ROW_H - 200);
    }
    onScroll();
  }
);
</script>

<style scoped>
.gantt-wrap { position: relative; width: 100%; height: 100%; overflow: hidden; background: #fff; }
.corner {
  position: absolute; left: 0; top: 0; z-index: 6;
  display: flex; align-items: center; padding: 0 12px;
  font-weight: 600; font-size: 13px; color: #606266;
  background: #f5f7fa; border-right: 1px solid #dcdfe6; border-bottom: 1px solid #dcdfe6;
  box-sizing: border-box;
}
.axis {
  position: absolute; top: 0; right: 0; z-index: 5; overflow: hidden;
  background: #f5f7fa; border-bottom: 1px solid #dcdfe6;
}
.tick { position: absolute; top: 24px; bottom: 0; width: 1px; background: #e4e7ed; }
.tick.major { top: 0; background: #c0c4cc; }
.tick-label { position: absolute; top: 3px; left: 4px; font-size: 12px; color: #606266; white-space: nowrap; }
.labels {
  position: absolute; left: 0; bottom: 0; z-index: 5; overflow: hidden;
  background: #fff; border-right: 1px solid #dcdfe6;
}
.label-row {
  display: flex; align-items: center; gap: 6px; padding: 0 8px;
  border-bottom: 1px solid #ebeef5; box-sizing: border-box; font-size: 12px; color: #303133;
}
.label-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
.canvas-scroll { position: absolute; right: 0; bottom: 0; overflow: auto; }
.canvas { position: relative; }
.row-bg { position: absolute; left: 0; background: #fff; border-bottom: 1px solid #f2f3f5; box-sizing: border-box; }
.row-bg.alt { background: #fafbfc; }
.grid-line { position: absolute; top: 0; width: 1px; background: #f2f3f5; }
.grid-line.major { background: #e4e7ed; }
.dep-svg { position: absolute; left: 0; top: 0; pointer-events: none; z-index: 3; }

.block {
  position: absolute; z-index: 4;
  border-radius: 4px; padding: 0 6px;
  font-size: 11px; line-height: 1; color: #fff;
  display: flex; align-items: center; gap: 4px;
  cursor: grab; user-select: none; touch-action: none;
  box-shadow: 0 1px 2px rgba(0,0,0,.15);
  overflow: hidden; box-sizing: border-box;
  will-change: left, width;
}
.block.readonly { cursor: default; }
.block-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
.type-前处理 { background: #409eff; }
.type-孵育 { background: #67c23a; }
.type-离心 { background: #e6a23c; }
.type-检测 { background: #9b59b6; }
.block.locked { background: #606266; cursor: not-allowed; border: 1px dashed #f56c6c; }
.block.conflict { background: #f56c6c !important; outline: 2px solid #c45656; }
.block.cascaded { opacity: .55; outline: 1px dashed #fff; }
.block.dragging { opacity: .9; outline: 2px solid #303133; z-index: 8; }
.block.flash { animation: flash 0.8s ease-in-out 3; }
@keyframes flash { 50% { outline: 3px solid #e6a23c; transform: scale(1.04); } }
.lock-ico { font-size: 10px; }
.dev-badge {
  font-size: 10px; padding: 1px 4px; border-radius: 3px; font-weight: 700; flex-shrink: 0;
}
.dev-badge.late { background: #fef0f0; color: #f56c6c; }
.dev-badge.early { background: #f0f9eb; color: #67c23a; }
.resize-handle {
  position: absolute; right: 0; top: 0; bottom: 0; width: 7px;
  cursor: ew-resize; background: rgba(255,255,255,.35);
  border-radius: 0 4px 4px 0;
}
.actual-marker {
  position: absolute; bottom: -1px; width: 0; height: 0;
  border-left: 5px solid transparent; border-right: 5px solid transparent;
  border-bottom: 7px solid #303133;
}
.drag-tip {
  position: absolute; z-index: 20; pointer-events: none;
  background: rgba(48,49,51,.92); color: #fff; font-size: 12px;
  padding: 4px 8px; border-radius: 4px; white-space: nowrap;
}
</style>
