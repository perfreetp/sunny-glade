// 教室平面合规引擎：根据房间尺寸、门区与已摆放教具的几何位置，
// 计算容纳数、前排距黑板、后排距黑板、纵向通道最小净宽，并产出标红用的违规项。
// 依据《中小学校设计规范》GB 50099 的常用控制值：
//  - 普通教室前排课桌前缘距黑板 ≥ 2200mm
//  - 后排课桌后缘距黑板：小学 ≤ 8000mm，中学/高中/中职 ≤ 9000mm
//  - 纵向走道净宽 ≥ 600mm
import type { PlacedInstance, Room, School } from './types';

export const RULES = {
  FRONT_CLEARANCE_MM: 2200,
  AISLE_MIN_MM: 600,
  AISLE_CANDIDATE_MIN_MM: 250, // 小于该间隙视为组内间距，不计入通道
  PROJECTION_OVERLAP_MM: 150, // 侧向间隙计算时要求 y 投影有足够重叠
  DOOR_CLEAR_MM: 900,
} as const;

export interface Rect {
  uid: string;
  productId: string;
  x: number;
  y: number;
  w: number;
  d: number;
  x2: number;
  y2: number;
  seats: number;
  category: string;
  label: string;
}

export interface Violation {
  code: string;
  level: 'error' | 'warn';
  title: string;
  message: string;
  actual?: number;
  required?: number;
  shortfall?: number;
  uids: string[];
}

export interface RoomCompliance {
  roomId: string;
  seatCount: number;
  capacity: number;
  seatUtilizationPct: number;
  frontClearanceMm: number | null;
  backDistanceMm: number | null;
  aisleWidthMm: number | null;
  rowGapMm: number | null;
  overlapPairs: number;
  violations: Violation[];
  flaggedUids: string[];
  status: 'compliant' | 'warning' | 'violation';
}

export interface FootprintLike {
  w: number;
  d: number;
  seats: number;
  category: string;
  name?: string;
}

export function toRect(inst: PlacedInstance, fp: FootprintLike | undefined): Rect {
  const w0 = fp?.w ?? 600;
  const d0 = fp?.d ?? 450;
  const w = inst.rotated ? d0 : w0;
  const d = inst.rotated ? w0 : d0;
  return {
    uid: inst.uid,
    productId: inst.productId,
    x: inst.x,
    y: inst.y,
    w,
    d,
    x2: inst.x + w,
    y2: inst.y + d,
    seats: fp?.seats ?? 1,
    category: fp?.category ?? 'desk-chair',
    label: fp?.name ?? inst.productId,
  };
}

function overlapLength(a1: number, a2: number, b1: number, b2: number): number {
  return Math.min(a2, b2) - Math.max(a1, b1);
}

function intersects(a: Rect, b: Rect): boolean {
  return overlapLength(a.x, a.x2, b.x, b.x2) > 1 && overlapLength(a.y, a.y2, b.y, b.y2) > 1;
}

/** 门区净空矩形（门开在下墙，door.y 为门区内缘） */
export function doorZone(room: Room, door: Room['doors'][number]) {
  if (door.wall === 'bottom') return { x: door.x, y: door.y, w: door.w, h: room.depthMm - door.y };
  if (door.wall === 'top') return { x: door.x, y: 0, w: door.w, h: door.y };
  if (door.wall === 'left') return { x: 0, y: door.y, w: door.y, h: door.w };
  return { x: room.widthMm - door.y, y: door.y, w: door.y, h: door.w };
}

export function evaluateRoom(
  room: Room,
  instances: PlacedInstance[],
  footprintOf: (productId: string) => FootprintLike | undefined,
  school?: School | null,
): RoomCompliance {
  const violations: Violation[] = [];
  const flagged = new Set<string>();
  const flag = (uids: string[]) => uids.forEach((u) => flagged.add(u));

  const rects: Rect[] = instances.map((inst) => toRect(inst, footprintOf(inst.productId)));
  const desks = rects.filter((r) => r.category === 'desk-chair');

  // 1) 越界
  for (const r of rects) {
    if (r.x < -1 || r.y < -1 || r.x2 > room.widthMm + 1 || r.y2 > room.depthMm + 1) {
      violations.push({
        code: 'out-of-room', level: 'error', title: '教具超出教室边界',
        message: `「${r.label}」摆放位置超出 ${room.name} 的平面范围，请移回室内。`,
        uids: [r.uid],
      });
      flag([r.uid]);
    }
  }

  // 2) 两两重叠
  let overlapPairs = 0;
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i];
      const b = rects[j];
      if (intersects(a, b)) {
        overlapPairs += 1;
        violations.push({
          code: 'overlap', level: 'error', title: '教具相互重叠',
          message: `「${a.label}」与「${b.label}」占地重叠，无法实际摆放。`,
          uids: [a.uid, b.uid],
        });
        flag([a.uid, b.uid]);
      }
    }
  }

  // 3) 遮挡门区
  for (const door of room.doors) {
    const z = doorZone(room, door);
    for (const r of rects) {
      const hitX = overlapLength(r.x, r.x2, z.x, z.x + z.w) > 1;
      const hitY = overlapLength(r.y, r.y2, z.y, z.y + z.h) > 1;
      if (hitX && hitY) {
        violations.push({
          code: 'door-blocked', level: 'error', title: '教具遮挡出入口',
          message: `「${r.label}」占用了 ${room.name} 的门区净空，影响疏散。`,
          uids: [r.uid],
        });
        flag([r.uid]);
      }
    }
  }

  // 4) 容纳数（按占地座位数汇总）
  const seatCount = rects.reduce((s, r) => s + Math.max(0, r.seats), 0);
  const capacity = room.capacity || 0;
  const seatUtilizationPct = capacity > 0 ? Math.round((seatCount / capacity) * 100) : 0;
  if (capacity > 0 && seatCount > capacity) {
    violations.push({
      code: 'over-capacity', level: 'error', title: '容纳数超过教室额定容量',
      message: `当前已布置 ${seatCount} 个座位，超过 ${room.name} 额定容量 ${capacity} 座，超出 ${seatCount - capacity} 座。`,
      actual: seatCount, required: capacity, shortfall: seatCount - capacity,
      uids: desks.map((d) => d.uid),
    });
    flag(desks.map((d) => d.uid));
  }

  // 5) 前排课桌前缘距黑板（黑板位于 y=0 上墙）
  let frontClearanceMm: number | null = null;
  if (desks.length > 0) {
    frontClearanceMm = Math.min(...desks.map((d) => d.y));
    if (frontClearanceMm < RULES.FRONT_CLEARANCE_MM) {
      const frontUids = desks.filter((d) => Math.abs(d.y - frontClearanceMm!) <= 1).map((d) => d.uid);
      violations.push({
        code: 'front-clearance', level: 'error', title: '前排课桌距黑板不足',
        message: `前排课桌前缘距黑板仅 ${frontClearanceMm} mm，规范要求不小于 ${RULES.FRONT_CLEARANCE_MM} mm（2.2 m）。`,
        actual: frontClearanceMm, required: RULES.FRONT_CLEARANCE_MM,
        shortfall: RULES.FRONT_CLEARANCE_MM - frontClearanceMm, uids: frontUids,
      });
      flag(frontUids);
    }
  }

  // 6) 后排课桌后缘距黑板上限
  const maxBack = school?.stageMaxBackMm ?? 9000;
  let backDistanceMm: number | null = null;
  if (desks.length > 0) {
    backDistanceMm = Math.max(...desks.map((d) => d.y2));
    if (backDistanceMm > maxBack) {
      const backUids = desks.filter((d) => Math.abs(d.y2 - backDistanceMm!) <= 1).map((d) => d.uid);
      violations.push({
        code: 'back-distance', level: 'error', title: '后排课桌距黑板过远',
        message: `后排课桌后缘距黑板 ${backDistanceMm} mm，${school?.type || '该学段'}要求不大于 ${maxBack} mm。`,
        actual: backDistanceMm, required: maxBack, shortfall: backDistanceMm - maxBack, uids: backUids,
      });
      flag(backUids);
    }
  }

  // 7) 纵向通道最小净宽（侧向间隙扫描：成对家具 + 两侧墙，取有效通道候选的最小值）
  const aisleCandidates: { gap: number; uids: string[] }[] = [];
  for (let i = 0; i < rects.length; i++) {
    const a = rects[i];
    // 到左/右墙
    if (a.x >= RULES.AISLE_CANDIDATE_MIN_MM) aisleCandidates.push({ gap: a.x, uids: [a.uid] });
    if (room.widthMm - a.x2 >= RULES.AISLE_CANDIDATE_MIN_MM) {
      aisleCandidates.push({ gap: room.widthMm - a.x2, uids: [a.uid] });
    }
    for (let j = i + 1; j < rects.length; j++) {
      const b = rects[j];
      const yOverlap = overlapLength(a.y, a.y2, b.y, b.y2);
      if (yOverlap < RULES.PROJECTION_OVERLAP_MM) continue;
      let gap: number | null = null;
      if (a.x2 <= b.x && b.x - a.x2 >= 0) gap = b.x - a.x2;
      else if (b.x2 <= a.x && a.x - b.x2 >= 0) gap = a.x - b.x2;
      if (gap !== null && gap >= RULES.AISLE_CANDIDATE_MIN_MM) {
        aisleCandidates.push({ gap, uids: [a.uid, b.uid] });
      }
    }
  }
  let aisleWidthMm: number | null = null;
  if (aisleCandidates.length > 0) {
    const min = aisleCandidates.reduce((m, c) => (c.gap < m.gap ? c : m), aisleCandidates[0]);
    aisleWidthMm = Math.round(min.gap);
    if (aisleWidthMm < RULES.AISLE_MIN_MM) {
      violations.push({
        code: 'aisle-narrow', level: 'error', title: '纵向通道宽度不足',
        message: `最窄纵向通道净宽 ${aisleWidthMm} mm，规范要求不小于 ${RULES.AISLE_MIN_MM} mm（0.6 m），还差 ${RULES.AISLE_MIN_MM - aisleWidthMm} mm。`,
        actual: aisleWidthMm, required: RULES.AISLE_MIN_MM,
        shortfall: RULES.AISLE_MIN_MM - aisleWidthMm, uids: min.uids,
      });
      flag(min.uids);
    }
  } else if (rects.length > 0) {
    violations.push({
      code: 'aisle-missing', level: 'error', title: '未检测到有效通道',
      message: '家具之间未留出 ≥250 mm 的通行间隙，请重新排布留出通道。',
      uids: [],
    });
  }

  // 8) 同列排间净距（信息指标，过小给警告）
  let rowGapMm: number | null = null;
  if (desks.length > 1) {
    const gaps: number[] = [];
    for (let i = 0; i < desks.length; i++) {
      for (let j = i + 1; j < desks.length; j++) {
        const a = desks[i];
        const b = desks[j];
        const xOverlap = overlapLength(a.x, a.x2, b.x, b.x2);
        if (xOverlap < Math.min(a.w, b.w) * 0.6) continue;
        if (a.y2 <= b.y) gaps.push(b.y - a.y2);
        else if (b.y2 <= a.y) gaps.push(a.y - b.y2);
      }
    }
    const positive = gaps.filter((g) => g >= 0);
    if (positive.length) rowGapMm = Math.round(Math.min(...positive));
    if (rowGapMm !== null && rowGapMm < 350) {
      violations.push({
        code: 'row-gap', level: 'warn', title: '排间净距偏紧',
        message: `同列课桌排间净距仅 ${rowGapMm} mm，学生落座与通行较局促，建议 ≥ 450 mm。`,
        actual: rowGapMm, required: 450, shortfall: 450 - rowGapMm,
        uids: [],
      });
    }
  }

  const hasError = violations.some((v) => v.level === 'error');
  const status: RoomCompliance['status'] = hasError ? 'violation' : violations.length ? 'warning' : 'compliant';

  return {
    roomId: room.id, seatCount, capacity, seatUtilizationPct,
    frontClearanceMm, backDistanceMm, aisleWidthMm, rowGapMm,
    overlapPairs, violations, flaggedUids: Array.from(flagged), status,
  };
}

export function evaluateAll(
  rooms: Room[],
  layouts: Record<string, PlacedInstance[]>,
  footprintOf: (productId: string) => FootprintLike | undefined,
  school?: School | null,
): Record<string, RoomCompliance> {
  const out: Record<string, RoomCompliance> = {};
  for (const room of rooms) {
    out[room.id] = evaluateRoom(room, layouts[room.id] || [], footprintOf, school);
  }
  return out;
}
