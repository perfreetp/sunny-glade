/**
 * Paper.js 矢量符号:人形比例尺与家具轮廓
 * 全部使用 Paper 原生 Path / CompoundPath / Group / PointText,按真实尺寸(米)构建
 * ctx = { paper, M, s }  M(mx, myBottom) → paper 坐标(px),s = 每米像素
 */
import { fmtM } from './constants.js';

const REF_STROKE = '#46586b';
const REF_FILL = '#eef3f8';
const HUMAN_STROKE = '#7a4e26';
const HUMAN_FILL = '#f4e4d2';

function line(ctx, x1, y1, x2, y2, opts = {}) {
  const { paper, M } = ctx;
  const p = new paper.Path.Line(M(x1, y1), M(x2, y2));
  p.strokeColor = opts.color || REF_STROKE;
  p.strokeWidth = (opts.width || 0.012) * ctx.s;
  p.strokeCap = 'round';
  if (opts.dash) p.dashArray = opts.dash.map((d) => d * ctx.s);
  return p;
}

function rect(ctx, x, bottom, w, h, opts = {}) {
  const { paper, M } = ctx;
  const tl = M(x, bottom + h);
  const r = new paper.Path.Rectangle(tl, new paper.Size(w * ctx.s, h * ctx.s));
  r.strokeColor = opts.color || REF_STROKE;
  r.strokeWidth = (opts.sw || 0.012) * ctx.s;
  if (opts.fill !== null) {
    r.fillColor = opts.fill || REF_FILL;
    r.fillColor.alpha = opts.alpha ?? 0.85;
  }
  if (opts.dash) r.dashArray = opts.dash.map((d) => d * ctx.s);
  r.strokeJoin = 'round';
  return r;
}

function circle(ctx, cx, cy, r, opts = {}) {
  const { paper, M } = ctx;
  const c = new paper.Path.Circle(M(cx, cy), r * ctx.s);
  c.strokeColor = opts.color || HUMAN_STROKE;
  c.strokeWidth = (opts.sw || 0.012) * ctx.s;
  c.fillColor = opts.fill || HUMAN_FILL;
  return c;
}

function label(ctx, text, x, bottom, size = 0.09, color = REF_STROKE, anchor = 'center') {
  const { paper, M } = ctx;
  const t = new paper.PointText(M(x, bottom));
  t.content = text;
  t.fontSize = size * ctx.s;
  t.fontFamily = "'PingFang SC','Microsoft YaHei',system-ui,sans-serif";
  t.fillColor = color;
  t.justification = anchor === 'left' ? 'left' : anchor === 'right' ? 'right' : 'center';
  return t;
}

/* ————— 人形比例尺(固定 1.75m) ————— */
function drawHuman(ctx, g, d) {
  const cx = d.w / 2;
  // 头
  g.addChild(circle(ctx, cx, 1.62, 0.115));
  // 躯干(带填充的闭合路径:肩→腰→胯)
  const { paper, M } = ctx;
  const torso = new paper.Path({
    segments: [
      M(cx - 0.13, 1.46), M(cx + 0.13, 1.46),
      M(cx + 0.1, 1.18), M(cx + 0.09, 0.95),
      M(cx - 0.09, 0.95), M(cx - 0.1, 1.18)
    ],
    closed: true,
    strokeColor: HUMAN_STROKE,
    strokeWidth: 0.012 * ctx.s,
    fillColor: HUMAN_FILL,
    strokeJoin: 'round'
  });
  g.addChild(torso);
  // 手臂
  g.addChild(line(ctx, cx - 0.13, 1.44, cx - 0.17, 1.0, { color: HUMAN_STROKE }));
  g.addChild(line(ctx, cx + 0.13, 1.44, cx + 0.17, 1.0, { color: HUMAN_STROKE }));
  // 腿
  g.addChild(line(ctx, cx - 0.08, 0.95, cx - 0.1, 0.06, { color: HUMAN_STROKE, width: 0.014 }));
  g.addChild(line(ctx, cx + 0.08, 0.95, cx + 0.1, 0.06, { color: HUMAN_STROKE, width: 0.014 }));
  // 脚
  g.addChild(line(ctx, cx - 0.1, 0.06, cx - 0.17, 0.06, { color: HUMAN_STROKE, width: 0.014 }));
  g.addChild(line(ctx, cx + 0.1, 0.06, cx + 0.17, 0.06, { color: HUMAN_STROKE, width: 0.014 }));
  // 身高标注(人形自带比例尺文字)
  g.addChild(label(ctx, '1.75 m', cx, 1.85, 0.1, HUMAN_STROKE));
}

/* ————— 家具 ————— */
function drawSofa(ctx, g, d) {
  const { w, h } = d;
  g.addChild(rect(ctx, 0, 0, w, h * 0.5));                       // 座框
  g.addChild(rect(ctx, 0.04, h * 0.42, w - 0.08, h * 0.55));     // 靠背
  g.addChild(rect(ctx, 0, h * 0.28, w * 0.09, h * 0.6));         // 左扶手
  g.addChild(rect(ctx, w * 0.91, h * 0.28, w * 0.09, h * 0.6));  // 右扶手
  g.addChild(line(ctx, w * 0.5, h * 0.08, w * 0.5, h * 0.42));   // 坐垫缝
  g.addChild(line(ctx, w * 0.2, 0, w * 0.2, h * 0.12, { width: 0.016 }));
  g.addChild(line(ctx, w * 0.8, 0, w * 0.8, h * 0.12, { width: 0.016 }));
}

function drawBed(ctx, g, d) {
  const { w, h } = d;
  g.addChild(rect(ctx, 0, 0, w, h * 0.42));                      // 床体/床垫
  g.addChild(rect(ctx, 0, h * 0.3, w, h * 0.7));                 // 床头板
  g.addChild(rect(ctx, w * 0.06, h * 0.45, w * 0.4, h * 0.2, { fill: '#f7f2e8', alpha: 0.9 })); // 枕
  g.addChild(rect(ctx, w * 0.54, h * 0.45, w * 0.4, h * 0.2, { fill: '#f7f2e8', alpha: 0.9 }));
  g.addChild(line(ctx, 0, h * 0.42, w, h * 0.42));
}

function drawNightstand(ctx, g, d) {
  const { w, h } = d;
  g.addChild(rect(ctx, 0, 0, w, h));
  g.addChild(line(ctx, 0, h * 0.5, w, h * 0.5));                 // 抽屉缝
  g.addChild(circle(ctx, w / 2, h * 0.72, 0.018, { color: REF_STROKE, fill: REF_FILL }));
  g.addChild(circle(ctx, w / 2, h * 0.25, 0.018, { color: REF_STROKE, fill: REF_FILL }));
}

function drawLamp(ctx, g, d) {
  const { paper, M } = ctx;
  const { w, h } = d;
  const cx = w / 2;
  g.addChild(line(ctx, cx, 0.02, cx, h * 0.55, { width: 0.014 })); // 灯杆
  g.addChild(circle(ctx, cx, 0.03, w * 0.16, { fill: REF_FILL })); // 底座
  // 灯罩(梯形闭合路径)
  const shade = new paper.Path({
    segments: [
      M(cx - w * 0.22, h * 0.55), M(cx + w * 0.22, h * 0.55),
      M(cx + w * 0.42, h), M(cx - w * 0.42, h)
    ],
    closed: true,
    strokeColor: REF_STROKE,
    strokeWidth: 0.012 * ctx.s,
    fillColor: '#fff4d6',
    strokeJoin: 'round'
  });
  g.addChild(shade);
}

function drawFloorLamp(ctx, g, d) {
  const { paper, M } = ctx;
  const { w, h } = d;
  const cx = w / 2;
  const base = new paper.Path.Ellipse(M(cx - w * 0.3, 0.06), M(cx + w * 0.3, 0));
  base.strokeColor = REF_STROKE; base.strokeWidth = 0.012 * ctx.s; base.fillColor = REF_FILL;
  g.addChild(base);
  g.addChild(line(ctx, cx, 0.05, cx, h * 0.78, { width: 0.014 }));
  const shade = new paper.Path({
    segments: [
      M(cx - w * 0.28, h * 0.78), M(cx + w * 0.28, h * 0.78),
      M(cx + w * 0.45, h), M(cx - w * 0.45, h)
    ],
    closed: true,
    strokeColor: REF_STROKE, strokeWidth: 0.012 * ctx.s, fillColor: '#fff4d6'
  });
  g.addChild(shade);
}

function drawChair(ctx, g, d) {
  const { w, h } = d;
  g.addChild(rect(ctx, 0, 0, w, h * 0.12));                      // 座面
  g.addChild(rect(ctx, 0, h * 0.45, w * 0.12, h * 0.55));        // 靠背
  g.addChild(line(ctx, w * 0.12, 0, w * 0.12, h * 0.12, { width: 0.016 }));
  g.addChild(line(ctx, w * 0.88, 0, w * 0.88, h * 0.12, { width: 0.016 }));
  g.addChild(line(ctx, w * 0.12, h * 0.12, w * 0.12, h, { width: 0.014 }));
}

function drawCoffeeTable(ctx, g, d) {
  const { w, h } = d;
  g.addChild(rect(ctx, 0, h * 0.75, w, h * 0.25));               // 台面
  g.addChild(line(ctx, w * 0.12, 0, w * 0.12, h * 0.75, { width: 0.018 }));
  g.addChild(line(ctx, w * 0.88, 0, w * 0.88, h * 0.75, { width: 0.018 }));
}

function drawCabinet(ctx, g, d) {
  const { w, h } = d;
  g.addChild(rect(ctx, 0, 0, w, h));
  g.addChild(line(ctx, w / 2, 0, w / 2, h));
  g.addChild(line(ctx, w / 2 - 0.03, h * 0.2, w / 2 - 0.03, h * 0.8, { width: 0.016 }));
  g.addChild(line(ctx, w / 2 + 0.03, h * 0.2, w / 2 + 0.03, h * 0.8, { width: 0.016 }));
}

const DRAWERS = {
  human: drawHuman,
  sofa3: drawSofa,
  sofa2: drawSofa,
  bed: drawBed,
  nightstand: drawNightstand,
  lamp: drawLamp,
  floorLamp: drawFloorLamp,
  chair: drawChair,
  coffeeTable: drawCoffeeTable,
  cabinet: drawCabinet
};

/**
 * 构建一个参照件 Group
 * 符号先在局部坐标(原点 0,0 = 件左下角)绘制,再整体平移到模型位置 d.x/d.bottom
 */
export function buildReference(ctx, d) {
  const { paper, M } = ctx;
  const g = new paper.Group();
  g.data.modelId = d.id;
  g.data.kind = 'reference';

  const drawer = DRAWERS[d.type] || ((c, gg, dd) => rect(c, 0, 0, dd.w, dd.h));
  const local = new paper.Group();
  drawer(ctx, local, d);

  // 名称 + 实际尺寸标签(脚下)
  const tag = label(ctx, `${d.name} · ${fmtM(d.w)}×${fmtM(d.h)}`, d.w / 2, -0.16, 0.085, REF_STROKE);
  local.addChild(tag);
  // 锁定徽标
  const lock = label(ctx, '🔒', d.w - 0.02, d.h + 0.12, 0.1, '#9aa6b2', 'right');
  local.addChild(lock);

  g.addChild(local);
  // 局部原点(件左下角,模型 0,0)映射到世界后,把 local 平移到位
  local.translate(M(d.x, d.bottom).subtract(M(0, 0)));

  g.data.hitBounds = { x: d.x, bottom: d.bottom, w: d.w, h: d.h };
  return g;
}

/** 警示描边:重叠/越界时调用 */
export function buildHalo(ctx, box, color = '#d64545') {
  const r = rect(ctx, box.x - 0.02, box.bottom - 0.02, box.w + 0.04, box.h + 0.04, {
    color, fill: null, dash: [0.05, 0.04], sw: 0.016
  });
  return r;
}
