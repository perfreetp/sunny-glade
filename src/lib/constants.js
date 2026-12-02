/**
 * 全局常量与领域规则
 * 模型单位统一为「米」,Paper.js 世界坐标单位为「厘米」(1 m = 100 单位)
 * 墙原点在墙底左角,模型 y 轴向上;Paper y 轴向下,换算时取反
 */

// —— 单位 ——
export const CM_PER_M = 100;
export const mToPaper = (m) => m * CM_PER_M;
export const paperToM = (u) => u / CM_PER_M;
export const roundM = (m, step = 0.01) => Math.round(m / step) * step;
export const fmtM = (m) => `${roundM(m).toFixed(2)} m`;
export const fmtMM = (m) => `${Math.round(m * 1000)} mm`;

// —— 织造规格 ——
// 可织幅宽档位(整幅规格)
export const LOOM_WIDTHS = [2.8, 3.0, 3.5];
export const MAX_LOOM_WIDTH = 3.5;
// 拖动时与整幅规格的软吸附距离(米)
export const LOOM_SNAP_TOL = 0.04;
// 贴边判定容差
export const EDGE_TOL = 0.015;

// —— 参照 ——
export const HUMAN_HEIGHT = 1.75;
export const HUMAN_WIDTH = 0.5;

// —— 默认墙面(可按铺装区域重新拉框) ——
export const DEFAULT_WALL = { w: 5.2, h: 3.0, name: '主卧床头立面 A' };

// —— 色卡默认配色(编号即织造色号) ——
export const DEFAULT_COLOR_CARDS = [
  { id: 'cc1', no: 'C-01', color: '#b78a55', fx: 0.12, fy: 0.92 },
  { id: 'cc2', no: 'C-02', color: '#7c8f6a', fx: 0.37, fy: 0.92 },
  { id: 'cc3', no: 'C-03', color: '#3f5d7a', fx: 0.62, fy: 0.92 },
  { id: 'cc4', no: 'C-04', color: '#d9c9a8', fx: 0.87, fy: 0.92 }
];

export const DEFAULT_TAPESTRY = {
  x: 0.9,
  bottom: 1.05,
  w: 2.4,
  h: 1.5,
  fill: '#cbb68f',
  pattern: { inset: 0.12, rows: 3, cols: 4 },
  colorCards: DEFAULT_COLOR_CARDS
};

// —— 图层 ——
export const LAYER_DEFS = [
  { key: 'bg', label: '底图(平面/立面导入)' },
  { key: 'tapestry', label: '挂毯' },
  { key: 'reference', label: '参照层(家具/人形,锁定)' },
  { key: 'annotation', label: '尺寸标注' }
];

// 甲方视图:只开参照层 + 尺寸标注(挂毯以虚线轮廓保留)
export const CLIENT_VISIBLE = { bg: false, tapestry: true, reference: true, annotation: true };
export const DESIGNER_VISIBLE = { bg: true, tapestry: true, reference: true, annotation: true };

export const STORAGE_KEY = 'tapestry-studio-doc-v1';
export const CHANNEL_NAME = 'tapestry-studio-collab-v1';

// 取最近的整幅规格
export function nearestLoomWidth(w) {
  let best = LOOM_WIDTHS[0];
  for (const spec of LOOM_WIDTHS) {
    if (Math.abs(spec - w) < Math.abs(best - w)) best = spec;
  }
  return best;
}
