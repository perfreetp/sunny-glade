// 分层结构图（交给组装师）的独立 SVG 生成器。
// 一张竖版图纸：标题/比值徽章、侧视堆叠尺寸链、整体俯视总览、底板平面、
// 两张接口柱位平面、每层尺寸表、柱位坐标表、结构风险提示、签署栏。
// 可直接 {@html} 渲染或下载 .svg。
import { shapeLabel } from './model.js';

const W = 1240;
const H = 1960;
const FONT = `"Segoe UI","Microsoft YaHei","PingFang SC",system-ui,sans-serif`;

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function txt(x, y, str, opts = {}) {
  const {
    size = 16, fill = '#3d3327', weight = 400, anchor = 'start',
    family = FONT, opacity = 1, halo = false,
  } = opts;
  const haloAttr = halo ? ` stroke="#fffdf9" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round"` : '';
  return `<text x="${x}" y="${y}" font-family='${family}' font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" opacity="${opacity}"${haloAttr}>${esc(str)}</text>`;
}

function fmtAngle(a) {
  return `${Math.round(Number(a) * 10) / 10}°`;
}

function rect(x, y, w, h, attrs = {}) {
  const { fill = '#fff', stroke = '#e3d9c8', sw = 1.5, rx = 10 } = attrs;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
}

function card(x, y, w, h, title) {
  let s = rect(x, y, w, h, { fill: '#fffdf9', stroke: '#e4dac7', sw: 1.5, rx: 16 });
  s += txt(x + 22, y + 38, title, { size: 21, weight: 700, fill: '#2e2418' });
  s += `<line x1="${x + 22}" y1="${y + 52}" x2="${x + w - 22}" y2="${y + 52}" stroke="#ece2d0" stroke-width="1.5"/>`;
  return s;
}

// 按显示宽度折行：CJK/全角字符算 1 个单位，ASCII 算 0.55
function wrapUnits(str, maxUnits) {
  const lines = [];
  let line = '';
  let units = 0;
  const weight = (ch) => (/[⺀-鿿　-〿＀-￯]/.test(ch) ? 1 : 0.55);
  for (const ch of String(str)) {
    const w = weight(ch);
    if (units + w > maxUnits && line) {
      lines.push(line);
      line = ch;
      units = w;
    } else {
      line += ch;
      units += w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function wrappedTxt(x, y, str, maxUnits, lineH, opts = {}) {
  return wrapUnits(str, maxUnits)
    .map((ln, i) => txt(x, y + i * lineH, ln, opts))
    .join('');
}

function markerDefs() {
  return `<defs>
    <marker id="arrowOrange" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill="#ef8a1c"/>
    </marker>
  </defs>`;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function attrsString(attrs) {
  const parts = [];
  if (attrs.fill !== undefined) parts.push(`fill="${attrs.fill}"`);
  if (attrs.stroke !== undefined) parts.push(`stroke="${attrs.stroke}"`);
  if (attrs.sw !== undefined) parts.push(`stroke-width="${attrs.sw}"`);
  if (attrs.opacity !== undefined) parts.push(`opacity="${attrs.opacity}"`);
  if (attrs.dash) parts.push(`stroke-dasharray="${attrs.dash}"`);
  return parts.join(' ');
}

function fpShape(m, tier, center, attrs) {
  if (tier.shape === 'box') {
    const x = m.X(center.x - tier.size / 2);
    const y = m.Y(center.z - tier.size / 2);
    const wpx = tier.size * m.ps;
    return rect(x, y, wpx, wpx, { ...attrs, rx: 6 });
  }
  return `<circle cx="${m.X(center.x)}" cy="${m.Y(center.z)}" r="${(tier.size / 2) * m.ps}" ${attrsString(attrs)}/>`;
}

function planMapper(cardX, cardY, cardW, cardH, bounds) {
  const regionX = cardX + 24;
  const regionY = cardY + 64;
  const regionW = cardW - 48;
  const regionH = cardH - 150;
  const bcx = (bounds.minX + bounds.maxX) / 2;
  const bcz = (bounds.minZ + bounds.maxZ) / 2;
  const bw = Math.max(1, bounds.maxX - bounds.minX);
  const bh = Math.max(1, bounds.maxZ - bounds.minZ);
  const ps = Math.min(regionW / bw, regionH / bh);
  const cxr = regionX + regionW / 2;
  const cyr = regionY + regionH / 2;
  return { ps, X: (wx) => cxr + (wx - bcx) * ps, Y: (wz) => cyr + (wz - bcz) * ps };
}

// ---------- ① 侧视堆叠与尺寸链 ----------
function buildElevation(design, a, x, y, w, h) {
  const cx = x + w / 2;
  const yBase = y + h - 96;
  const Hc = a.vertical.stackHeight;
  const centers = a.centers;
  const maxElevW = Math.max(
    a.board.width,
    ...design.tiers.map((t, i) => Math.abs(centers[i].x) * 2 + t.size + 2),
  );
  const es = Math.min(11, (w - 170) / maxElevW, (h - 170) / (Hc + 1.2));
  const Y = (wy) => yBase - wy * es;
  const X = (wx) => cx + wx * es;
  let s = '';

  // 底板
  const boardHpx = 0.7 * es;
  s += rect(X(-a.board.width / 2), Y(-0.7), a.board.width * es, boardHpx, {
    fill: '#e7d2a3', stroke: '#b3945c', sw: 1.5, rx: 3,
  });
  s += txt(cx, Y(-0.7) + 17, a.board.shape === 'round' ? `圆形底板 Ø${a.board.diameter}` : `方形底板 ${a.board.side}×${a.board.side}`, {
    size: 13, weight: 600, fill: '#6f5726', anchor: 'middle',
  });

  for (let i = 0; i < design.tiers.length; i++) {
    const t = design.tiers[i];
    const c = centers[i];
    const y0 = a.vertical.cakeY0[i];
    if (i >= 1) {
      const yIf = a.vertical.interfaceY[i - 1];
      const bw = t.size + 1.2;
      s += rect(X(c.x - bw / 2), Y(yIf + 0.25), bw * es, 0.25 * es, {
        fill: '#f4eedd', stroke: '#c9bb97', sw: 1, rx: 2,
      });
    }
    const tw = t.size * es;
    const th = t.height * es;
    const tx = X(c.x) - tw / 2;
    const ty = Y(y0 + t.height);
    s += rect(tx, ty, tw, th, {
      fill: t.color, stroke: shade(t.color, -28), sw: 1.6, rx: Math.min(7, th * 0.18),
    });
    s += `<line x1="${tx + 3}" y1="${ty + 3}" x2="${tx + tw - 3}" y2="${ty + 3}" stroke="${shade(t.color, 45)}" stroke-width="2.5" stroke-linecap="round" opacity="0.8"/>`;
    s += txt(X(c.x), ty + th / 2 + 5, `${t.name} ${t.shape === 'box' ? '方' : '圆'} ${t.size}`, {
      size: 14, weight: 700, fill: 'rgba(60,40,30,0.82)', anchor: 'middle',
    });
    s += txt(tx + tw + 8, ty + th / 2 + 5, `h=${t.height}`, { size: 13, fill: '#6b5d4f' });
  }

  // 柱与红点
  for (const it of a.interfaces) {
    const yIf = it.interfaceY;
    for (const p of it.pillars) {
      const px = X(p.x);
      const pw = Math.max(3.5, p.r * 2 * es);
      const topY = Y(yIf + 0.35);
      const botY = Y(yIf - 0.7);
      s += rect(px - pw / 2, topY, pw, Math.max(4, botY - topY), {
        fill: p.exposedUpper ? '#d9534f' : p.kind === 'center' ? '#8d97a8' : '#cfa06a',
        stroke: 'rgba(80,60,40,0.5)', sw: 0.8, rx: pw / 2,
      });
      if (p.exposedUpper) {
        s += `<circle cx="${px}" cy="${Y(yIf + 0.42)}" r="6.5" fill="#ff2b2b" stroke="#fff" stroke-width="2"/>`;
      }
    }
  }

  // 总高尺寸链（左侧竖排）
  const dimX = X(-a.board.width / 2) - 26;
  s += `<line x1="${dimX}" y1="${Y(0)}" x2="${dimX}" y2="${Y(Hc)}" stroke="#8a5a17" stroke-width="1.6"/>`;
  s += `<line x1="${dimX - 7}" y1="${Y(0)}" x2="${dimX + 7}" y2="${Y(0)}" stroke="#8a5a17" stroke-width="1.6"/>`;
  s += `<line x1="${dimX - 7}" y1="${Y(Hc)}" x2="${dimX + 7}" y2="${Y(Hc)}" stroke="#8a5a17" stroke-width="1.6"/>`;
  s += `<text transform="translate(${dimX - 14},${(Y(0) + Y(Hc)) / 2}) rotate(-90)" font-family='${FONT}' font-size="15" font-weight="700" fill="#8a5a17" text-anchor="middle">总高 H = ${Hc.toFixed(1)} cm</text>`;

  // 底层直径尺寸（下方）
  const dyDim = yBase + 42;
  const d0 = design.tiers[0].size;
  s += `<line x1="${X(-d0 / 2)}" y1="${dyDim}" x2="${X(d0 / 2)}" y2="${dyDim}" stroke="#5b44d6" stroke-width="1.6"/>`;
  s += `<line x1="${X(-d0 / 2)}" y1="${dyDim - 7}" x2="${X(-d0 / 2)}" y2="${dyDim + 7}" stroke="#5b44d6" stroke-width="1.6"/>`;
  s += `<line x1="${X(d0 / 2)}" y1="${dyDim - 7}" x2="${X(d0 / 2)}" y2="${dyDim + 7}" stroke="#5b44d6" stroke-width="1.6"/>`;
  s += txt(cx, dyDim + 24, `底层${design.tiers[0].shape === 'box' ? '边长' : '直径 Ø'} ${d0} cm　（H/D₀ = ${a.ratio.toFixed(2)}）`, {
    size: 15, weight: 700, fill: '#5b44d6', anchor: 'middle',
  });
  return s;
}

// ---------- ② 整体俯视总览 ----------
function buildOverview(design, a, x, y, w, h) {
  let s = card(x, y, w, h, '② 整体俯视 · 错位与柱位总览');
  const b = a.board;
  const xs = [-b.width / 2, b.width / 2];
  const zs = [-b.depth / 2, b.depth / 2];
  a.centers.forEach((c, i) => {
    xs.push(c.x - design.tiers[i].size / 2, c.x + design.tiers[i].size / 2);
    zs.push(c.z - design.tiers[i].size / 2, c.z + design.tiers[i].size / 2);
  });
  for (const it of a.interfaces) for (const p of it.pillars) { xs.push(p.x); zs.push(p.z); }
  const pad = 3;
  const m = planMapper(x, y, w, h, {
    minX: Math.min(...xs) - pad, maxX: Math.max(...xs) + pad,
    minZ: Math.min(...zs) - pad, maxZ: Math.max(...zs) + pad,
  });

  // 底板
  if (b.shape === 'round') {
    s += `<circle cx="${m.X(0)}" cy="${m.Y(0)}" r="${b.radius * m.ps}" fill="#f3e7cb" stroke="#b3945c" stroke-width="2"/>`;
  } else {
    s += rect(m.X(-b.side / 2), m.Y(-b.side / 2), b.side * m.ps, b.side * m.ps, {
      fill: '#f3e7cb', stroke: '#b3945c', sw: 2, rx: 8,
    });
  }
  // 各层（自下而上）
  design.tiers.forEach((t, i) => {
    s += fpShape(m, t, a.centers[i], { fill: t.color, stroke: shade(t.color, -40), sw: 1.6, opacity: 0.55 });
  });
  // 错位箭头
  for (let i = 1; i < design.tiers.length; i++) {
    const c0 = a.centers[i - 1];
    const c1 = a.centers[i];
    const t = design.tiers[i];
    if (t.offsetDist > 0.05) {
      s += `<line x1="${m.X(c0.x)}" y1="${m.Y(c0.z)}" x2="${m.X(c1.x)}" y2="${m.Y(c1.z)}" stroke="#ef8a1c" stroke-width="2" marker-end="url(#arrowOrange)"/>`;
    }
  }
  // 全部柱位小点
  for (const it of a.interfaces) {
    for (const p of it.pillars) {
      const pr = Math.max(3, p.r * m.ps * 0.8);
      s += `<circle cx="${m.X(p.x)}" cy="${m.Y(p.z)}" r="${pr}" fill="${p.exposedUpper ? '#ff2b2b' : p.kind === 'center' ? '#8d97a8' : '#cfa06a'}" stroke="#4a3a28" stroke-width="0.8"/>`;
    }
  }
  s += wrappedTxt(x + 22, y + h - 92, '橙箭头=逐层错位方向；柱点颜色同接口详图，红点=柱顶露边。', 18, 16, {
    size: 12.5, fill: '#7a6a58',
  });
  s += txt(x + 22, y + h - 46, `底板 ${b.shape === 'round' ? `Ø${b.diameter}` : `${b.side}×${b.side}`} cm；总高 ${a.vertical.stackHeight.toFixed(1)} cm`, {
    size: 12.5, weight: 600, fill: '#5d4f40',
  });
  s += txt(x + 22, y + h - 24, `H/D₀ = ${a.ratio.toFixed(2)}（${a.ratioInfo.label}）`, {
    size: 13, weight: 700, fill: a.ratioInfo.level === 'danger' ? '#c62828' : a.ratioInfo.level === 'watch' ? '#e08600' : '#2e7d32',
  });
  return s;
}

// ---------- ③ 底板与底层平面 ----------
function buildBoardPlan(design, a, x, y, w, h) {
  let s = card(x, y, w, h, '③ 底板 · 底层基准平面');
  const b = a.board;
  const m = planMapper(x, y, w, h, {
    minX: -b.width / 2 - 1, maxX: b.width / 2 + 1,
    minZ: -b.depth / 2 - 1, maxZ: b.depth / 2 + 1,
  });
  if (b.shape === 'round') {
    s += `<circle cx="${m.X(0)}" cy="${m.Y(0)}" r="${b.radius * m.ps}" fill="#f3e7cb" stroke="#b3945c" stroke-width="2"/>`;
  } else {
    s += rect(m.X(-b.side / 2), m.Y(-b.side / 2), b.side * m.ps, b.side * m.ps, {
      fill: '#f3e7cb', stroke: '#b3945c', sw: 2, rx: 8,
    });
  }
  const t0 = design.tiers[0];
  s += fpShape(m, t0, a.centers[0], { fill: t0.color, stroke: shade(t0.color, -40), sw: 2, opacity: 0.85 });
  const dimY = m.Y(b.depth / 2) + 20;
  s += `<line x1="${m.X(-b.width / 2)}" y1="${dimY}" x2="${m.X(b.width / 2)}" y2="${dimY}" stroke="#8a6d3b" stroke-width="1.4"/>`;
  s += txt(m.X(0), dimY + 18, `底板 ${b.shape === 'round' ? `Ø ${b.diameter}` : `${b.side} × ${b.side}`} cm`, {
    size: 14, weight: 700, fill: '#7a5c22', anchor: 'middle',
  });
  s += wrappedTxt(x + 22, y + h - 88, `底板每边超出底层 ${design.boardMargin} cm；底板中心 = 坐标原点 (0,0)。`, 16, 16, {
    size: 12.5, fill: '#7a6a58',
  });
  s += txt(x + 22, y + h - 32, `底层 ${shapeLabel(t0.shape)}：${t0.size} cm，高 ${t0.height} cm`, {
    size: 12.5, fill: '#5d4f40', weight: 600,
  });
  return s;
}

// ---------- 接口柱位平面 ----------
function buildInterfacePlan(design, a, i, x, y, w, h) {
  const it = a.interfaces[i];
  const lower = design.tiers[i];
  const upper = design.tiers[i + 1];
  const cl = a.centers[i];
  const cu = a.centers[i + 1];
  let s = card(x, y, w, h, `接口${i + 1}　${it.label}　接触面与柱位平面`);

  const xs = [cl.x - lower.size / 2, cl.x + lower.size / 2, cu.x - upper.size / 2, cu.x + upper.size / 2];
  const zs = [cl.z - lower.size / 2, cl.z + lower.size / 2, cu.z - upper.size / 2, cu.z + upper.size / 2];
  for (const p of it.pillars) { xs.push(p.x - p.r, p.x + p.r); zs.push(p.z - p.r, p.z + p.r); }
  const pad = 2.5;
  const m = planMapper(x, y, w, h, {
    minX: Math.min(...xs) - pad, maxX: Math.max(...xs) + pad,
    minZ: Math.min(...zs) - pad, maxZ: Math.max(...zs) + pad,
  });

  // 过下层中心的坐标轴线
  s += `<line x1="${m.X(Math.min(...xs) - pad)}" y1="${m.Y(cl.z)}" x2="${m.X(Math.max(...xs) + pad)}" y2="${m.Y(cl.z)}" stroke="#d8cdb8" stroke-width="1" stroke-dasharray="4 4"/>`;
  s += `<line x1="${m.X(cl.x)}" y1="${m.Y(Math.min(...zs) - pad)}" x2="${m.X(cl.x)}" y2="${m.Y(Math.max(...zs) + pad)}" stroke="#d8cdb8" stroke-width="1" stroke-dasharray="4 4"/>`;

  // 下层（淡虚线）
  s += fpShape(m, lower, cl, { fill: lower.color, stroke: shade(lower.color, -45), sw: 1.6, opacity: 0.28, dash: '6 4' });
  // 布尔接触面
  if (it.contactPolygon.length >= 3) {
    const pts = it.contactPolygon.map((p) => `${m.X(p.x)},${m.Y(p.z)}`).join(' ');
    s += `<polygon points="${pts}" fill="#26c6da" fill-opacity="0.28" stroke="#0097a7" stroke-width="1.6"/>`;
  }
  // 上层
  s += fpShape(m, upper, cu, { fill: upper.color, stroke: shade(upper.color, -45), sw: 2.2, opacity: 0.82 });

  // 错位箭头
  if (upper.offsetDist > 0.05) {
    s += `<line x1="${m.X(cl.x)}" y1="${m.Y(cl.z)}" x2="${m.X(cu.x)}" y2="${m.Y(cu.z)}" stroke="#ef8a1c" stroke-width="2.4" marker-end="url(#arrowOrange)"/>`;
    s += txt(m.X((cl.x + cu.x) / 2), m.Y((cl.z + cu.z) / 2) - 8, `错位 ${upper.offsetDist}cm @ ${fmtAngle(upper.offsetAngle)}`, {
      size: 12.5, weight: 700, fill: '#b35400', anchor: 'middle', halo: true,
    });
  }

  // 柱位
  for (const p of it.pillars) {
    const px = m.X(p.x);
    const py = m.Y(p.z);
    const pr = Math.max(4, p.r * m.ps);
    if (p.exposedUpper) {
      s += `<circle cx="${px}" cy="${py}" r="${pr + 4.5}" fill="none" stroke="#ff2b2b" stroke-width="2.2"/>`;
    }
    s += `<circle cx="${px}" cy="${py}" r="${pr}" fill="${p.exposedUpper ? '#ff2b2b' : p.kind === 'center' ? '#8d97a8' : '#cfa06a'}" stroke="#4a3a28" stroke-width="1.2"/>`;
    s += txt(px + pr + 3, py + 4, p.label, { size: 11.5, weight: 700, fill: p.exposedUpper ? '#c62828' : '#4a3a28' });
  }

  const statusColor = it.redCount > 0 ? '#c62828' : it.suggestCenter ? '#e08600' : '#2e7d32';
  const statusText = it.redCount > 0
    ? `⚠ ${it.redCount} 根柱顶露边（红点），须重排或减小错位`
    : it.suggestCenter
      ? `悬空 ${it.overhangPct}% 超阈值，建议加中柱`
      : `柱位校验通过 · 悬空 ${it.overhangPct}%`;
  s += txt(x + 22, y + h - 78, `接触面（manifold 实体布尔）：${it.contactArea} cm²　接触率 ${Math.round(it.overlapRatio * 100)}%`, {
    size: 13, fill: '#007986', weight: 600,
  });
  s += txt(x + 22, y + h - 52, `承重柱 ${it.pillarCount} 根${it.centerAdded ? ' + 中柱 1（接触形心）' : ''}（${it.pillarMode === 'auto' ? '按上层尺寸自动排布' : `指定 ${it.pillarMode} 根`}）`, {
    size: 13, fill: '#5d4f40',
  });
  s += txt(x + 22, y + h - 26, statusText, { size: 13.5, weight: 700, fill: statusColor });
  return s;
}

// ---------- 表格 ----------
function table(x, y, w, headers, rows, colW, opts = {}) {
  const rowH = opts.rowH || 30;
  const headH = 38;
  let s = rect(x, y, w, headH + rows.length * rowH + 12, { fill: '#fff', stroke: '#e4dac7', sw: 1.5, rx: 12 });
  s += rect(x, y, w, headH, { fill: '#f3ead8', stroke: 'none', rx: 12 });
  s += `<rect x="${x}" y="${y + headH - 12}" width="${w}" height="12" fill="#f3ead8"/>`;
  let cx = x;
  headers.forEach((hd, k) => {
    s += txt(cx + colW[k] / 2, y + 25, hd, { size: 14, weight: 700, fill: '#5d4a33', anchor: 'middle' });
    cx += colW[k];
  });
  rows.forEach((row, r) => {
    const ry = y + headH + r * rowH;
    if (r % 2 === 1) s += `<rect x="${x + 1}" y="${ry}" width="${w - 2}" height="${rowH}" fill="#faf6ec"/>`;
    s += `<line x1="${x + 12}" y1="${ry + rowH}" x2="${x + w - 12}" y2="${ry + rowH}" stroke="#f0e8d6" stroke-width="1"/>`;
    let ccx = x;
    row.forEach((cell, k) => {
      const val = typeof cell === 'object' ? cell.t : cell;
      const fill = typeof cell === 'object' && cell.color ? cell.color : '#3d3327';
      const weight = typeof cell === 'object' && cell.bold ? 700 : 400;
      s += txt(ccx + colW[k] / 2, ry + rowH / 2 + 5, val, { size: 13.5, fill, weight, anchor: 'middle' });
      ccx += colW[k];
    });
  });
  return { svg: s, height: headH + rows.length * rowH + 12 };
}

function buildTables(design, a, y) {
  let s = '';
  const tierHeaders = ['层位', '形状', '直径/边长', '高度', '错位量', '错位角'];
  const cw1 = [86, 78, 118, 86, 96, 92]; // sum 556
  const rows1 = design.tiers.map((t, i) => [
    { t: t.name, bold: true },
    shapeLabel(t.shape),
    t.shape === 'box' ? `${t.size}（边长）` : `Ø ${t.size}`,
    `${t.height}`,
    i === 0 ? '基准层' : `${t.offsetDist}`,
    i === 0 ? '—' : fmtAngle(t.offsetAngle),
  ]);
  rows1.push([
    { t: '底板', bold: true },
    design.boardShape === 'round' ? '圆形' : '方形',
    a.board.shape === 'round' ? `Ø ${a.board.diameter}` : `${a.board.side}×${a.board.side}`,
    '0.7 厚',
    '—',
    '—',
  ]);
  rows1.push([
    { t: '合计', bold: true },
    '—',
    `D₀=${design.tiers[0].size}`,
    `H=${a.vertical.stackHeight.toFixed(1)}`,
    `H/D₀=${a.ratio.toFixed(2)}`,
    { t: a.ratioInfo.label, color: a.ratioInfo.level === 'danger' ? '#c62828' : a.ratioInfo.level === 'watch' ? '#e08600' : '#2e7d32', bold: true },
  ]);
  const t1 = table(40, y, 580, tierHeaders, rows1, cw1, { rowH: 34 });
  s += t1.svg;
  s += txt(40, y + t1.height + 26, '注：尺寸单位均为 cm；错位量为该层中心相对下层中心的水平偏移，角度以 +X 为 0°、+Z 为 90°。', {
    size: 12.5, fill: '#8a7a64',
  });

  const pillarRows = [];
  for (const it of a.interfaces) {
    for (const p of it.pillars) {
      pillarRows.push([
        { t: p.label, bold: true },
        it.label,
        p.role,
        `${p.x}`,
        `${p.z}`,
        `${(p.r * 2).toFixed(1)}`,
        {
          t: p.exposedUpper ? '露边·红点' : '正常',
          color: p.exposedUpper ? '#c62828' : '#2e7d32',
          bold: p.exposedUpper,
        },
      ]);
    }
  }
  const headers2 = ['柱号', '层间', '类型', 'X', 'Z', '柱径', '状态'];
  const cw2 = [58, 132, 66, 62, 62, 58, 84]; // sum 522
  const t2 = table(660, y, 540, headers2, pillarRows, cw2, { rowH: 27 });
  s += t2.svg;
  s += txt(660, y + t2.height + 26, '坐标原点为底板中心；X 向右、Z 向前（见各平面卡片轴线）。红点柱须在组装前调整柱位或减小错位。', {
    size: 12.5, fill: '#8a7a64',
  });
  return s;
}

function buildWarnings(a, y) {
  const x = 40;
  const w = 1200;
  let bodyH;
  let s = '';
  if (a.risks.length === 0) {
    bodyH = 44;
    s += card(x, y, w, 58 + bodyH + 14, '⑦ 结构校验结论与运输提示');
    s += `<circle cx="${x + 26}" cy="${y + 96}" r="9" fill="#2e7d32"/>`;
    s += txt(x + 46, y + 102, '全部校验通过：承重柱无露边红点、层间悬空比例在阈值内、总高/底径比例稳健，可按图组装。', {
      size: 17, weight: 600, fill: '#2e7d32',
    });
    return { svg: s, height: 58 + bodyH + 14 };
  }

  const items = a.risks.slice(0, 3).map((r) => {
    const tag = r.level === 'danger' ? '危险' : r.level === 'warn' ? '预警' : '提示';
    const lines = wrapUnits(`[${tag}] ${r.text}`, 74).slice(0, 2);
    return { r, lines };
  });
  bodyH = items.reduce((sum, it) => sum + it.lines.length * 19 + 10, 0);
  const h = 58 + bodyH + 12;
  s += card(x, y, w, h, '⑦ 结构校验结论与运输提示');
  let cy = y + 86;
  for (const it of items) {
    const color = it.r.level === 'danger' ? '#d32f2f' : it.r.level === 'warn' ? '#e08600' : '#1976d2';
    s += `<circle cx="${x + 26}" cy="${cy - 5}" r="7" fill="${color}"/>`;
    it.lines.forEach((ln, li) => {
      s += txt(x + 46, cy + li * 19, ln, { size: 15, fill: '#4a3d2c' });
    });
    cy += it.lines.length * 19 + 10;
  }
  return { svg: s, height: h };
}

// ---------- 主入口 ----------
export function renderDiagramSvg(design, analysis) {
  const a = analysis;
  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const badgeColor = a.ratioInfo.level === 'danger' ? '#c62828' : a.ratioInfo.level === 'watch' ? '#e08600' : '#2e7d32';

  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family='${FONT}'>`;
  svg += markerDefs();
  svg += `<rect x="0" y="0" width="${W}" height="${H}" fill="#fbf8f2"/>`;

  svg += txt(44, 62, '多层翻糖蛋糕 · 分层结构组装图', { size: 36, weight: 800, fill: '#2b2118' });
  svg += txt(46, 98, `${design.name || '未命名蛋糕'}　｜　客户人数 ${design.guests}　｜　图纸生成 ${dateStr}　｜　单位：cm`, {
    size: 17, fill: '#7a6a58',
  });
  svg += `<line x1="40" y1="118" x2="1200" y2="118" stroke="#d9cdb6" stroke-width="2"/>`;
  svg += rect(906, 30, 294, 66, { fill: badgeColor, stroke: 'none', rx: 14 });
  svg += txt(1053, 58, `H / D₀ = ${a.ratio.toFixed(2)}`, { size: 24, weight: 800, fill: '#fff', anchor: 'middle' });
  svg += txt(1053, 82, a.ratioInfo.label, { size: 15, weight: 600, fill: 'rgba(255,255,255,0.92)', anchor: 'middle' });

  // 第一行：侧视 + 整体总览 + 底板平面
  svg += buildElevation(design, a, 40, 140, 560, 560);
  svg += buildOverview(design, a, 620, 140, 290, 560);
  svg += buildBoardPlan(design, a, 930, 140, 270, 560);

  // 第二行：两张接口柱位平面
  svg += buildInterfacePlan(design, a, 0, 40, 730, 580, 500);
  svg += buildInterfacePlan(design, a, 1, 640, 730, 560, 500);

  // 表格与结论
  svg += buildTables(design, a, 1258);
  const warnBlock = buildWarnings(a, 1650);
  svg += warnBlock.svg;

  const footerY = 1650 + warnBlock.height + 24;
  svg += `<line x1="40" y1="${footerY}" x2="1200" y2="${footerY}" stroke="#d9cdb6" stroke-width="1.5"/>`;
  svg += txt(44, footerY + 28, '本图由「翻糖蛋糕结构工作台」依据当前参数与 manifold-3d 实体布尔校验生成，供组装师按图施工；红点柱位与预警项须现场复核。', {
    size: 12.5, fill: '#9a8a72',
  });
  svg += txt(1200, footerY + 56, '组装师签字：____________　日期：________', {
    size: 15, fill: '#5d4f40', weight: 600, anchor: 'end',
  });

  svg += '</svg>';
  return svg;
}
