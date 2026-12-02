// 翻糖蛋糕结构工作台 —— 纯数据模型与二维几何/柱位排布算法
// 单位：厘米(cm)，three.js 世界坐标：Y 轴向上，X/Z 为水平面。
// 每层的 offsetAngle 是“该层中心相对下一层中心”的偏移方向角（世界 XZ 平面，
// 0° = +X，90° = +Z）；偏移沿堆叠逐级累加，所以转动某层的角度会带动其上方所有层。

export const PILLAR_RADIUS = 0.5;          // 普通承重柱(纸杯/塑料栓)半径 cm (Ø10mm)
export const CENTER_PILLAR_RADIUS = 1.15;  // 中柱半径 cm
export const BOARD_THICKNESS = 0.25;       // 每层之间蛋糕托板厚度
export const BASE_BOARD_THICKNESS = 0.7;   // 底板厚度
export const CONTACT_PROBE_T = 0.4;        // manifold 接触布尔探针厚度
export const OVERHANG_LIMIT = 0.28;        // 上层悬空面积占比预警阈值 28%
export const RED_CLEARANCE = 0.02;         // 柱顶露边判定容差
export const RATIO_WATCH = 1.08;           // H / 底层直径 偏高阈值
export const RATIO_DANGER = 1.22;          // 高瘦运输风险阈值
export const PITCH_FACTOR = 0.55;          // 柱位节圆半径 = 下层半宽 * 系数
export const MAX_OFFSET_DIST = 10;         // 错位量上限 cm
export const SIZE_MIN = 8;
export const SIZE_MAX = 46;
export const HEIGHT_MIN = 5;
export const HEIGHT_MAX = 20;

// 客户人数 -> 建议底层直径(cm)。参考派对份量化：圆形/方形同取“尺寸”参数。
export const SERVING_TABLE = [
  { maxGuests: 6, size: 16, label: '6 人以内' },
  { maxGuests: 12, size: 20, label: '7–12 人' },
  { maxGuests: 20, size: 24, label: '13–20 人' },
  { maxGuests: 32, size: 28, label: '21–32 人' },
  { maxGuests: 45, size: 32, label: '33–45 人' },
  { maxGuests: 60, size: 36, label: '46–60 人' },
  { maxGuests: 80, size: 40, label: '61–80 人' },
  { maxGuests: 120, size: 44, label: '81–120 人' },
];

export function bottomSizeForGuests(guests) {
  const g = Math.max(1, Math.min(200, Math.round(Number(guests) || 1)));
  return (SERVING_TABLE.find((r) => g <= r.maxGuests) || SERVING_TABLE.at(-1)).size;
}

export function servingLabelForGuests(guests) {
  const g = Math.max(1, Math.min(200, Math.round(Number(guests) || 1)));
  return (SERVING_TABLE.find((r) => g <= r.maxGuests) || SERVING_TABLE.at(-1)).label;
}

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const round1 = (v) => Math.round(v * 10) / 10;
export const round2 = (v) => Math.round(v * 100) / 100;

export function wrapAngle(a) {
  let x = a % 360;
  if (x < 0) x += 360;
  return x;
}

// 最短角差（度），用于环形把手的增量拖拽
export function shortestAngleDelta(fromDeg, toDeg) {
  return ((((toDeg - fromDeg) % 360) + 540) % 360) - 180;
}

let idCounter = 0;
export function uid(prefix = 'id') {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

export const TIER_NAMES = ['底层', '中层', '顶层'];
export const TIER_COLORS = ['#e79ab2', '#f0cd86', '#8fcfbd'];
export const TIER_COLORS_ALT = ['#d98aa6', '#e8b96a', '#74b8a6'];

// 新建一个标准三层蛋糕：底层尺寸由人数决定，往上按比例收分。
export function createDesign({ guests = 24, name = '客户定制三层蛋糕', shape = 'cylinder' } = {}) {
  const d0 = bottomSizeForGuests(guests);
  const sizes = [d0, round1(d0 * 0.72), round1(d0 * 0.52)];
  const heights = [
    round1(clamp(d0 * 0.36, 7.5, 13)),
    round1(clamp(d0 * 0.33, 6.5, 12)),
    round1(clamp(d0 * 0.3, 6, 11)),
  ];
  const tiers = TIER_NAMES.map((tname, i) => ({
    id: uid('tier'),
    name: tname,
    shape, // 'cylinder' | 'box'，每层可独立切换
    size: sizes[i], // 圆柱=直径；方体=边长
    height: heights[i],
    color: TIER_COLORS[i],
    offsetDist: 0, // 相对下一层中心的错位量
    offsetAngle: 0, // 错位方向角(度)
  }));
  return {
    schema: 1,
    name,
    guests: Math.round(Number(guests) || 24),
    createdAt: new Date().toISOString(),
    tiers,
    boardShape: 'square', // 'square' | 'round'
    boardMargin: 4, // 底板每边超出底层的余量 cm
    pillarRadius: PILLAR_RADIUS,
    // 每个层间接口的柱数模式：'auto' | 2 | 3 | 4
    pillarMode: { 0: 'auto', 1: 'auto' },
    // 是否在该接口追加中柱
    centerPillars: { 0: false, 1: false },
    flags: {
      showContact: true,
      showGuides: true,
      showPillars: true,
      autoRotate: false,
    },
  };
}

// 各层世界中心（XZ）。第 0 层固定在底板中心原点；偏移逐级累加。
export function tierCenters(tiers) {
  const centers = [{ x: 0, z: 0 }];
  for (let i = 1; i < tiers.length; i++) {
    const t = tiers[i];
    const a = (t.offsetAngle * Math.PI) / 180;
    const d = Number(t.offsetDist) || 0;
    centers.push({
      x: round2(centers[i - 1].x + d * Math.cos(a)),
      z: round2(centers[i - 1].z + d * Math.sin(a)),
    });
  }
  return centers;
}

// 各层蛋糕底面 Y、各接触面(下层顶面)Y、蛋糕总高。
export function tierVertical(tiers) {
  const cakeY0 = [0];
  const interfaceY = [];
  for (let i = 0; i < tiers.length; i++) {
    interfaceY.push(round2(cakeY0[i] + tiers[i].height));
    if (i < tiers.length - 1) cakeY0.push(round2(interfaceY[i] + BOARD_THICKNESS));
  }
  return {
    cakeY0,
    interfaceY,
    stackHeight: round2(interfaceY[tiers.length - 1]), // 不含底板
    totalHeight: round2(interfaceY[tiers.length - 1] + BASE_BOARD_THICKNESS),
  };
}

// 二维 footprint（世界 XZ 平面）
export function footprintOf(tier, center) {
  if (tier.shape === 'box') {
    return {
      kind: 'box',
      cx: center.x,
      cz: center.z,
      hx: tier.size / 2,
      hz: tier.size / 2,
    };
  }
  return { kind: 'circle', cx: center.x, cz: center.z, r: tier.size / 2 };
}

export function footprintArea(tier) {
  return tier.shape === 'box' ? tier.size * tier.size : Math.PI * (tier.size / 2) ** 2;
}

// 外接圆半径（用于环形把手半径）
export function circumRadius(tier) {
  return tier.shape === 'box' ? (tier.size / 2) * Math.SQRT2 : tier.size / 2;
}

// 点到 footprint 边界的有向距离：>0 在内部，<0 在外部；值为到边界的近似距离
export function signedEdgeDist(fp, x, z) {
  if (fp.kind === 'circle') {
    return fp.r - Math.hypot(x - fp.cx, z - fp.cz);
  }
  return Math.min(fp.hx - Math.abs(x - fp.cx), fp.hz - Math.abs(z - fp.cz));
}

export function diskFullyInside(fp, x, z, radius, tol = 0.03) {
  return signedEdgeDist(fp, x, z) >= radius - tol;
}

// 柱数自动规则：按上层（被支撑层）尺寸/荷载分档，改中间层直径时会触发 2↔3
export function autoPillarCount(upperTier) {
  const s = upperTier.size;
  if (s < 19) return 2;
  if (s < 27) return 3;
  return 4;
}

export const PILLAR_COUNT_LABEL = { 2: '两根', 3: '三根', 4: '四根' };

// 标准柱位槽位：锚定在“下层”局部坐标系（柱是插在下层蛋糕里的），
// 节圆半径按下层尺寸取系数，并可被上层安全半径 clamp（保证居中时柱不顶边）；
// 角度槽位固定，因此上层错位时柱位不会跟着跑，正好用来检验柱顶是否从上层边缘露出。
export function pillarSlots(count, lowerTier, maxPitch = Infinity) {
  const half = lowerTier.size / 2;
  const pitch = Math.min(half * PITCH_FACTOR, maxPitch);
  const baseAngles = {
    2: [0, 180],
    3: [0, 120, 240],
    4: [45, 135, 225, 315],
  }[count] || [0, 180];
  return baseAngles.map((deg) => {
    const a = (deg * Math.PI) / 180;
    return {
      lx: round2(pitch * Math.cos(a)),
      lz: round2(pitch * Math.sin(a)),
      slotAngle: deg,
    };
  });
}

// 底板尺寸（方形/圆形），每边余量 boardMargin
export function boardDimensions(design) {
  const bottom = design.tiers[0];
  const span = round1(bottom.size + design.boardMargin * 2);
  if (design.boardShape === 'round') {
    return { shape: 'round', diameter: span, radius: span / 2, width: span, depth: span };
  }
  return { shape: 'square', side: span, width: span, depth: span };
}

export function ratioStatus(ratio) {
  if (ratio >= RATIO_DANGER) {
    return { level: 'danger', label: '高瘦 · 运输风险', hint: '总高/底径 ≥ 1.22，重心高、易倾倒，建议加大底层直径或降低层高，并加固底板与中柱。' };
  }
  if (ratio >= RATIO_WATCH) {
    return { level: 'watch', label: '偏高 · 注意固定', hint: '总高/底径接近上限，运输前请用底板固定并检查承重柱。' };
  }
  return { level: 'ok', label: '比例稳健', hint: '总高与底层直径比例在安全区间。' };
}

export function interfaceLabel(i) {
  return `${TIER_NAMES[i]} → ${TIER_NAMES[i + 1]}`;
}

// 给 UI / 日志用的简短尺寸描述
export function sizeText(tier) {
  return tier.shape === 'box' ? `边长 ${tier.size} cm` : `Ø ${tier.size} cm`;
}

export function shapeLabel(shape) {
  return shape === 'box' ? '方体' : '圆柱';
}
