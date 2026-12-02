/**
 * 排程核心算法（前后端共用）。
 * 时间单位：分钟，起点为计划第 0 天 00:00。
 *
 * step: { id, name, type, start, duration, resourceId, locked, actualStart, actualDuration }
 * deps: [{ stepId, dependsOn }]  dependsOn 是前序步骤
 */

/** 构建索引 */
export function buildIndex(steps, deps) {
  const byId = new Map(steps.map((s) => [s.id, s]));
  const preds = new Map(); // stepId -> [predId]
  const succs = new Map(); // stepId -> [succId]
  for (const s of steps) {
    preds.set(s.id, []);
    succs.set(s.id, []);
  }
  for (const d of deps) {
    if (!byId.has(d.stepId) || !byId.has(d.dependsOn)) continue;
    preds.get(d.stepId).push(d.dependsOn);
    succs.get(d.dependsOn).push(d.stepId);
  }
  return { byId, preds, succs };
}

/**
 * 计算每个步骤允许的最晚开始时间（不推动任何锁定里程碑）。
 * 锁定步骤的 latest = 它自己的 start；其余步骤 latest = min(后继 latest - 自身时长)。
 */
export function computeLatestStarts(steps, deps) {
  const { preds, succs } = buildIndex(steps, deps);
  const byId = new Map(steps.map((s) => [s.id, s]));
  const latest = new Map();
  const visiting = new Set();
  function ls(id) {
    if (latest.has(id)) return latest.get(id);
    const step = byId.get(id);
    if (step.locked) {
      latest.set(id, step.start);
      return step.start;
    }
    if (visiting.has(id)) return Infinity; // 环保护
    visiting.add(id);
    let v = Infinity;
    for (const sid of succs.get(id) || []) {
      v = Math.min(v, ls(sid) - step.duration);
    }
    visiting.delete(id);
    latest.set(id, v);
    return v;
  }
  for (const s of steps) ls(s.id);
  return latest;
}

/**
 * 依赖链顺延（级联）。
 * 给定一组直接修改 changes: Map(id -> {start, duration, resourceId})，
 * 返回 { changes: Map(全部变更), blockedBy: 锁定的里程碑步骤 | null, clamped: 是否被里程碑钳制 }
 *
 * 规则：
 *  - 每个步骤开始时间 >= max(前序结束时间)
 *  - 锁定（里程碑）步骤绝不动；若级联要求它动，则改为钳制被拖动步骤的开始时间并标记 clamped
 */
export function cascade(steps, deps, directChanges) {
  const { byId, preds, succs } = buildIndex(steps, deps);
  const work = new Map(steps.map((s) => [s.id, { ...s }]));
  const changes = new Map();

  // 先钳制：被拖步骤不能晚于 latest（否则会把里程碑顶走）
  const latest = computeLatestStarts(steps, deps);
  let clamped = false;
  let blockedBy = null;
  for (const [id, ch] of directChanges) {
    const cur = work.get(id);
    if (!cur || cur.locked) continue;
    let start = Math.max(0, Math.round(ch.start));
    const lim = latest.get(id);
    if (start > lim) {
      start = Math.max(0, lim);
      clamped = true;
      blockedBy = findBlockingMilestone(id, start, { byId, preds, succs }, work);
    }
    cur.start = start;
    if (ch.duration != null) cur.duration = Math.max(5, Math.round(ch.duration));
    if (ch.resourceId != null) cur.resourceId = ch.resourceId;
    changes.set(id, { start: cur.start, duration: cur.duration, resourceId: cur.resourceId });
  }

  // 前向传播：拓扑序松弛
  const inDeg = new Map(steps.map((s) => [s.id, preds.get(s.id).length]));
  const queue = [];
  for (const [id, ch] of changes) {
    // 被直接修改的步骤可能也会顶到后继
    for (const sid of succs.get(id)) queue.push(sid);
  }
  // 用 Kahn 从变更点出发做松弛；为简单起见做全图拓扑（步骤数百，开销可忽略）
  const order = topoOrder(steps, preds, succs);
  const dirty = new Set(changes.keys());
  let changed = true;
  // 单趟拓扑序即可（依赖只指向更靠前的节点）
  for (const id of order) {
    const step = work.get(id);
    let required = 0;
    let hasPred = false;
    for (const pid of preds.get(id)) {
      const p = work.get(pid);
      required = Math.max(required, p.start + p.duration);
      hasPred = true;
    }
    if (!hasPred) continue;
    if (step.locked) {
      if (step.start < required) {
        // 里程碑被顶：理论上已被钳制避免；兜底记录
        clamped = true;
        blockedBy = blockedBy || step;
      }
      continue;
    }
    if (step.start < required) {
      step.start = required;
      if (!changes.has(id)) {
        changes.set(id, { start: step.start, duration: step.duration, resourceId: step.resourceId });
      } else {
        changes.get(id).start = step.start;
      }
    }
  }
  return { changes, clamped, blockedBy };
}

/** 找出拦住 movedId 的里程碑步骤（沿依赖链向下找第一个 locked） */
function findBlockingMilestone(movedId, start, idx, work) {
  const { succs, byId } = idx;
  const seen = new Set();
  const stack = [...(succs.get(movedId) || [])];
  while (stack.length) {
    const id = stack.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    const s = work.get(id);
    if (s.locked) return s;
    for (const n of succs.get(id) || []) stack.push(n);
  }
  return null;
}

function topoOrder(steps, preds, succs) {
  const inDeg = new Map();
  for (const s of steps) inDeg.set(s.id, preds.get(s.id).length);
  const queue = steps.filter((s) => inDeg.get(s.id) === 0).map((s) => s.id);
  const order = [];
  while (queue.length) {
    const id = queue.shift();
    order.push(id);
    for (const sid of succs.get(id)) {
      inDeg.set(sid, inDeg.get(sid) - 1);
      if (inDeg.get(sid) === 0) queue.push(sid);
    }
  }
  // 若有环（不该有），把剩余追加保证不丢
  if (order.length < steps.length) {
    for (const s of steps) if (!order.includes(s.id)) order.push(s.id);
  }
  return order;
}

/**
 * 资源冲突检测：同一资源同一时段被两项占用。
 * 返回 [{ a: stepA, b: stepB, resourceId, overlapStart, overlapEnd }]
 */
export function findConflicts(steps) {
  const byRes = new Map();
  for (const s of steps) {
    if (!byRes.has(s.resourceId)) byRes.set(s.resourceId, []);
    byRes.get(s.resourceId).push(s);
  }
  const conflicts = [];
  for (const [resourceId, list] of byRes) {
    list.sort((x, y) => x.start - y.start);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const aEnd = a.start + a.duration;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.start >= aEnd) break;
        conflicts.push({
          a,
          b,
          resourceId,
          overlapStart: b.start,
          overlapEnd: Math.min(aEnd, b.start + b.duration),
        });
      }
    }
  }
  return conflicts;
}

/**
 * 为步骤在某资源上找下一个不冲突的可用时段（从当前开始时间起向后找）。
 */
export function findNextFreeSlot(step, steps, fromStart) {
  const same = steps
    .filter((s) => s.resourceId === step.resourceId && s.id !== step.id)
    .sort((a, b) => a.start - b.start);
  let t = Math.max(0, fromStart);
  for (let iter = 0; iter < 10000; iter++) {
    let moved = false;
    for (const s of same) {
      if (t < s.start + s.duration && t + step.duration > s.start) {
        t = s.start + s.duration;
        moved = true;
      }
    }
    if (!moved) return t;
  }
  return t;
}

/** 版本快照对比：返回 [{stepId, name, field, before, after}] */
export function diffSnapshots(beforeSteps, afterSteps) {
  const before = new Map(beforeSteps.map((s) => [s.stepId ?? s.id, s]));
  const diffs = [];
  for (const a of afterSteps) {
    const b = before.get(a.stepId ?? a.id);
    if (!b) {
      diffs.push({ stepId: a.stepId ?? a.id, name: a.name, field: '新增', before: '-', after: fmtTime(a.start ?? a.startMin) });
      continue;
    }
    const bs = b.start ?? b.startMin;
    const bd = b.duration ?? b.durationMin;
    const as_ = a.start ?? a.startMin;
    const ad = a.duration ?? a.durationMin;
    if (bs !== as_) diffs.push({ stepId: a.stepId ?? a.id, name: a.name, field: '开始时间', before: fmtTime(bs), after: fmtTime(as_) });
    if (bd !== ad) diffs.push({ stepId: a.stepId ?? a.id, name: a.name, field: '时长', before: fmtDur(bd), after: fmtDur(ad) });
    if ((b.resourceId ?? b.resource_id) !== (a.resourceId ?? a.resource_id)) {
      diffs.push({ stepId: a.stepId ?? a.id, name: a.name, field: '资源', before: String(b.resourceId ?? b.resource_id), after: String(a.resourceId ?? a.resource_id) });
    }
  }
  return diffs;
}

export function fmtTime(min) {
  if (min == null) return '-';
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = Math.round(min % 60);
  return `D${d} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function fmtDur(min) {
  if (min == null) return '-';
  if (min >= 1440) return `${(min / 1440).toFixed(1)}d`;
  if (min >= 60) return `${(min / 60).toFixed(1)}h`;
  return `${min}min`;
}

/** 偏差天数（实际 vs 计划） */
export function deviationDays(step) {
  if (step.actualStart == null) return null;
  return (step.actualStart - step.start) / 1440;
}
