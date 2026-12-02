/**
 * 排版约束引擎
 * 全部以「米」为模型单位,墙原点在墙底左角,y 向上
 */
import { MAX_LOOM_WIDTH, LOOM_WIDTHS, LOOM_SNAP_TOL, EDGE_TOL, nearestLoomWidth } from './constants.js';

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/**
 * 挂毯尺寸约束
 * @param {{w:number,h:number,bottom:number,x:number}} cur 当前值
 * @param {object} changed 本次修改的字段
 * @param {{w:number,h:number}} wall 墙面尺寸
 * @returns {{values:object, hints:object, warnings:string[]}}
 */
export function constrainTapestry(cur, changed, wall) {
  let { w, h, bottom, x } = { ...cur, ...changed };
  const warnings = [];
  const hints = {};

  // 1) 幅宽约束:宽度超过可织幅宽 3.5m 时贴边停住
  if (w > MAX_LOOM_WIDTH) {
    w = MAX_LOOM_WIDTH;
    warnings.push(`已达最大可织幅宽 ${MAX_LOOM_WIDTH.toFixed(1)} m,贴边停住`);
  }
  w = clamp(w, 0.3, wall.w);
  h = clamp(h, 0.3, wall.h);

  // 2) 拖任意一条边 → 另一方向按幅宽档位联动
  //    思路:任一尺寸改变时,把当前宽度向最近整幅规格软吸附(容差内),
  //    并按该整幅的经向比例给出建议高度(用户仍可继续拖,仅在容差内吸附)
  if (changed.w !== undefined || changed.h !== undefined) {
    const spec = nearestLoomWidth(w);
    hints.nearestSpec = spec;
    hints.withinSnap = Math.abs(spec - w) <= LOOM_SNAP_TOL;
    if (hints.withinSnap && changed.w !== undefined) {
      // 宽度靠近整幅 → 吸附到整幅规格(如 2.8 / 3.0 / 3.5)
      w = spec;
    }
    if (changed.h !== undefined) {
      // 拖高度边时,若宽度处于空档,提示最近整幅;宽度本身不被强行改写
      hints.heightDrive = true;
    }
  }

  // 3) 离地高度与左右留边:夹住,保证挂毯不出墙
  bottom = clamp(bottom, 0, wall.h - h);
  x = clamp(x, 0, wall.w - w);

  // 4) 贴边检测(用于标注提示)
  hints.atLeft = x <= EDGE_TOL;
  hints.atRight = wall.w - (x + w) <= EDGE_TOL;
  hints.atFloor = bottom <= EDGE_TOL;
  hints.atCeil = wall.h - (bottom + h) <= EDGE_TOL;

  // 左右留边
  const marginL = x;
  const marginR = wall.w - x - w;

  return {
    values: { w: round(w), h: round(h), bottom: round(bottom), x: round(x) },
    hints,
    warnings,
    margins: { left: round(marginL), right: round(marginR) }
  };
}

const round = (v) => Math.round(v * 1000) / 1000;

/** 当前宽度对应/建议的整幅规格列表提示 */
export function specInfo(w) {
  const nearest = nearestLoomWidth(w);
  return {
    nearest,
    overMax: w > MAX_LOOM_WIDTH,
    options: LOOM_WIDTHS.map((s) => ({ spec: s, active: Math.abs(s - w) <= LOOM_SNAP_TOL }))
  };
}

/** 矩形相交检测(模型坐标) */
export function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.bottom < b.bottom + b.h &&
    a.bottom + a.h > b.bottom
  );
}

/**
 * 参照件与挂毯的关系分析
 * 家具在参照层(挂毯之下),人形参与文字避让
 */
export function analyzeRelations(tap, refs) {
  const items = [];
  for (const r of refs) {
    const box = { x: r.x, bottom: r.bottom, w: r.w, h: r.h };
    const overlap = rectsOverlap(tap, box);
    let relation = 'free';
    if (overlap) {
      // 垂直方向上参照件是否越过挂毯底边
      const crossesBottom = r.bottom < tap.bottom && r.bottom + r.h > tap.bottom;
      relation = crossesBottom ? 'cross' : 'behind';
    } else if (r.bottom + r.h <= tap.bottom + 0.02) {
      relation = 'below';
    }
    items.push({ id: r.id, type: r.type, name: r.name, overlap, relation, box });
  }
  return items;
}

/**
 * 人形避让挂毯文字:返回人形是否压住挂毯上的标注/色卡文字区域
 * 文字带位于挂毯顶部内缩区与底部色卡区
 */
export function humanHitsText(human, tap) {
  if (human.type !== 'human') return false;
  const topBand = {
    x: tap.x + 0.05,
    bottom: tap.bottom + tap.h - 0.28,
    w: tap.w - 0.1,
    h: 0.28
  };
  const cardBand = {
    x: tap.x,
    bottom: tap.bottom,
    w: tap.w,
    h: 0.22
  };
  const hb = { x: human.x, bottom: human.bottom, w: human.w, h: human.h };
  return rectsOverlap(hb, topBand) || rectsOverlap(hb, cardBand);
}

/** 两点距离(米) */
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
