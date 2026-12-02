/**
 * Paper.js 场景引擎
 * 所有图元均为 Paper 原生 Path / Group / PointText / Raster
 * 模型单位:米(原点=墙底左角,y 向上);Paper 单位:px,每米 s 像素
 */
import paper from 'paper';
import {
  fmtM,
  LOOM_WIDTHS,
  DESIGNER_VISIBLE,
  CLIENT_VISIBLE
} from './constants.js';
import { constrainTapestry, analyzeRelations, humanHitsText, clamp, rectsOverlap } from './geometry.js';
import { buildReference, buildHalo } from './paperSymbols.js';

const COL = {
  wall: '#5b6b7d',
  wallFill: '#fbfaf7',
  grid: '#e7e2d8',
  tap: '#8a6a3f',
  tapFill: '#cbb68f',
  dim: '#37608f',
  anno: '#b0622e',
  warn: '#d64545',
  ok: '#3d8a52',
  handle: '#2f6fb5',
  clientLine: '#b4632f'
};

export class PaperScene {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;
    paper.setup(canvas);
    this.paper = paper;
    this.role = 'designer';
    this.drawMode = null;          // null | 'wall'
    this.visible = { ...DESIGNER_VISIBLE };
    this.drag = null;
    this.liveSpec = null;
    this.relations = [];
    this.blockedRef = null;
    this.suppressRender = false;
    this.handleDefs = [];
    this.refHitBoxes = [];
    this.root = new paper.Group({ name: 'root' });
    this._resize = () => this.render();
    window.addEventListener('resize', this._resize);
    this._bind();
  }

  /* ================= 坐标变换 ================= */

  _computeView() {
    const rect = this.canvas.getBoundingClientRect();
    this.cssW = rect.width;
    this.cssH = rect.height;
    // Paper 按 CSS 像素管理 viewSize,画布内部自动适配 devicePixelRatio
    if (Math.abs(paper.view.viewSize.width - rect.width) > 1 || Math.abs(paper.view.viewSize.height - rect.height) > 1) {
      paper.view.viewSize = new paper.Size(rect.width, rect.height);
    }
    const pad = { x: 78, top: 104, bottom: 78 };
    const availW = rect.width - pad.x * 2;
    const availH = rect.height - pad.top - pad.bottom;
    this.s = Math.min(availW / this.doc.wall.w, availH / this.doc.wall.h);
    this.ox = (rect.width - this.doc.wall.w * this.s) / 2;
    this.oy = pad.top;
  }

  /** 模型(米,底左原点,y上) → Paper 坐标(px,顶左,y下) */
  M(mx, myBottom) {
    return new paper.Point(this.ox + mx * this.s, this.oy + (this.doc.wall.h - myBottom) * this.s);
  }
  /** Paper/屏幕 → 模型 */
  screenToModel(point) {
    return { x: (point.x - this.ox) / this.s, bottom: this.doc.wall.h - (point.y - this.oy) / this.s };
  }

  /* ================= 数据接入 ================= */

  setDoc(doc) {
    this.doc = doc;
    if (this.bgRaster) { this.bgRaster.remove(); this.bgRaster = null; }
    if (doc.bgImage?.dataUrl) this._loadBg(doc.bgImage);
    this.render();
  }

  setRole(role) {
    this.role = role;
    this.visible = role === 'client' ? { ...CLIENT_VISIBLE } : { ...DESIGNER_VISIBLE };
    this.render();
  }

  setDrawWall(on) {
    this.drawMode = on ? 'wall' : null;
    this.canvas.style.cursor = on ? 'crosshair' : 'default';
  }

  _loadBg(bg) {
    const raster = new paper.Raster({ source: bg.dataUrl, position: new paper.Point(-9999, -9999) });
    this.pendingBg = bg;
    raster.onLoad = () => {
      if (this.bgRaster && this.bgRaster !== raster) this.bgRaster.remove();
      this.bgRaster = raster;
      this._placeBg(this.pendingBg || bg);
      this.render();
    };
    raster.onError = () => raster.remove();
  }

  _placeBg(bg) {
    if (!this.bgRaster || !this.doc) return;
    const fitW = bg.fitW ?? this.doc.wall.w;
    const scale = (fitW * this.s) / this.bgRaster.width;
    this.bgRaster.scaling = new paper.Point(scale, scale);
    this.bgRaster.position = this.M(fitW / 2, this.doc.wall.h / 2);
    this.bgRaster.opacity = bg.opacity ?? 0.35;
  }

  /* ================= 全量渲染 ================= */

  render() {
    if (!this.doc || this.suppressRender) return;
    this._computeView();
    this.root.removeChildren();
    this._placeBg(this.doc.bgImage || {});
    if (this.bgRaster) {
      this.bgRaster.visible = this.visible.bg && this.role !== 'client';
      if (this.bgRaster.visible) this.root.addChild(this.bgRaster);
    }
    this._drawGridAndWall();
    this._drawTapestry();
    this._drawReferences();
    this._drawDimensions();
    this._drawWallPreview();
    this._updateRelations();
    paper.view.update();
  }

  _drawWallPreview() {
    if (this.drawMode !== 'wall' || !this.drag || this.drag.kind !== 'wall') return;
    const { start, current } = this.drag;
    const x1 = Math.min(start.x, current.x);
    const b1 = Math.min(start.bottom, current.bottom);
    const w = Math.abs(current.x - start.x);
    const h = Math.abs(current.bottom - start.bottom);
    const g = new paper.Group({ parent: this.root });
    const r = new paper.Path.Rectangle(this.M(x1, b1 + h), this.M(x1 + w, b1));
    r.strokeColor = COL.handle; r.strokeWidth = 1.6; r.dashArray = [7, 5];
    r.fillColor = COL.handle; r.fillColor.alpha = 0.08; r.parent = g;
    // 标签放框内顶部,避免与画布上方的尺寸线碰撞
    const t = new paper.PointText(this.M(x1 + w / 2, b1 + h - 0.14));
    t.content = `新墙面 ${w.toFixed(2)} × ${h.toFixed(2)} m`;
    t.fontSize = 12;
    t.fontFamily = "'PingFang SC','Microsoft YaHei',system-ui,sans-serif";
    t.fillColor = COL.handle; t.justification = 'center'; t.parent = g;
  }

  _drawGridAndWall() {
    const g = new paper.Group({ parent: this.root });
    const { w, h } = this.doc.wall;
    // 网格:每 0.5m 一条
    for (let x = 0; x <= w + 0.001; x += 0.5) {
      const ln = new paper.Path.Line(this.M(x, 0), this.M(x, h));
      ln.strokeColor = COL.grid; ln.strokeWidth = 1; ln.parent = g;
    }
    for (let y = 0; y <= h + 0.001; y += 0.5) {
      const ln = new paper.Path.Line(this.M(0, y), this.M(w, y));
      ln.strokeColor = COL.grid; ln.strokeWidth = 1; ln.parent = g;
    }
    // 墙面基准框
    const wallRect = new paper.Path.Rectangle(this.M(0, h), this.M(w, 0));
    wallRect.strokeColor = COL.wall;
    wallRect.strokeWidth = 2;
    wallRect.fillColor = COL.wallFill;
    wallRect.parent = g;
    // 地面线加粗
    const floor = new paper.Path.Line(this.M(-0.15, 0), this.M(w + 0.15, 0));
    floor.strokeColor = COL.wall; floor.strokeWidth = 2.5; floor.parent = g;
    const t = new paper.PointText(this.M(0, h + 0.34));
    t.content = `墙面基准框 · ${fmtM(w)} × ${fmtM(h)} · ${this.doc.wall.name || ''}`;
    t.fontSize = 13;
    t.fontFamily = "'PingFang SC','Microsoft YaHei',system-ui,sans-serif";
    t.fillColor = COL.wall;
    t.justification = 'left';
    t.parent = g;
    g.sendToBack();
    if (this.bgRaster && this.bgRaster.visible) this.bgRaster.insertBelow(g);
  }

  /* —— 挂毯主体 + 对位框 + 色卡 —— */
  _drawTapestry() {
    if (!this.visible.tapestry) return;
    const tap = this.doc.tapestry;
    const g = new paper.Group({ parent: this.root, name: 'tapestry' });
    g.data.kind = 'tapestry';
    const client = this.role === 'client';

    const body = new paper.Path.Rectangle(this.M(tap.x, tap.bottom + tap.h), this.M(tap.x + tap.w, tap.bottom));
    body.strokeColor = client ? COL.clientLine : COL.tap;
    body.strokeWidth = client ? 1.6 : 2;
    body.dashArray = client ? [8, 5] : null;
    if (!client) {
      body.fillColor = tap.fill || COL.tapFill;
      body.fillColor.alpha = 0.92;
    }
    body.parent = g;

    if (!client) {
      // 图案对位框(inset 网格)
      const p = tap.pattern || { inset: 0.12, rows: 3, cols: 4 };
      const ix = tap.x + p.inset, ib = tap.bottom + p.inset;
      const iw = tap.w - p.inset * 2, ih = tap.h - p.inset * 2;
      const frame = new paper.Path.Rectangle(this.M(ix, ib + ih), this.M(ix + iw, ib));
      frame.strokeColor = '#fff8ea'; frame.strokeWidth = 1.2;
      frame.dashArray = [4, 3]; frame.fillColor = null; frame.parent = g;
      for (let c = 1; c < p.cols; c++) {
        const gx = ix + (iw * c) / p.cols;
        const ln = new paper.Path.Line(this.M(gx, ib), this.M(gx, ib + ih));
        ln.strokeColor = '#fff8ea'; ln.strokeWidth = 0.8; ln.dashArray = [3, 3]; ln.parent = g;
      }
      for (let r = 1; r < p.rows; r++) {
        const gy = ib + (ih * r) / p.rows;
        const ln = new paper.Path.Line(this.M(ix, gy), this.M(ix + iw, gy));
        ln.strokeColor = '#fff8ea'; ln.strokeWidth = 0.8; ln.dashArray = [3, 3]; ln.parent = g;
      }
      // 挂毯名称文字
      const name = new paper.PointText(this.M(tap.x + tap.w / 2, tap.bottom + tap.h - 0.08));
      name.content = '挂毯 TAPESTRY';
      name.fontSize = Math.max(10, 0.11 * this.s);
      name.fontFamily = "'PingFang SC','Microsoft YaHei',system-ui,sans-serif";
      name.fillColor = '#5d4426'; name.justification = 'center'; name.parent = g;

      // 色卡编号贴在挂毯上
      for (const cc of tap.colorCards || []) {
        const cx = tap.x + cc.fx * tap.w;
        const cy = tap.bottom + cc.fy * tap.h;
        const chip = 0.16;
        const sw = new paper.Path.Rectangle(
          this.M(cx - chip / 2, cy + chip / 2),
          new paper.Size(chip * this.s, chip * this.s)
        );
        sw.fillColor = cc.color; sw.strokeColor = '#fff'; sw.strokeWidth = 1.2; sw.parent = g;
        const no = new paper.PointText(this.M(cx, cy - chip / 2 - 0.03));
        no.content = cc.no;
        no.fontSize = Math.max(8, 0.075 * this.s);
        no.fontFamily = "'PingFang SC','Microsoft YaHei',system-ui,sans-serif";
        no.fillColor = '#3a2f22'; no.justification = 'center'; no.parent = g;
      }
    } else {
      const ghost = new paper.PointText(this.M(tap.x + tap.w / 2, tap.bottom + tap.h / 2));
      ghost.content = '挂毯轮廓(甲方视图)';
      ghost.fontSize = 12;
      ghost.fontFamily = "'PingFang SC','Microsoft YaHei',system-ui,sans-serif";
      ghost.fillColor = COL.clientLine; ghost.justification = 'center'; ghost.parent = g;
    }

    // 拖边手柄(仅设计师)
    if (this.role === 'designer') this._drawHandles(g, tap);
  }

  _drawHandles(g, tap) {
    const handles = ['tl', 't', 'tr', 'l', 'r', 'bl', 'b', 'br', 'move'];
    this.handleDefs = [];
    const mk = (key, mx, my, size) => {
      const c = new paper.Path.Rectangle({
        point: this.M(mx, my).subtract(new paper.Point(size / 2, size / 2)),
        size: new paper.Size(size, size),
        fillColor: '#fff',
        strokeColor: COL.handle,
        strokeWidth: 1.4,
        parent: g
      });
      c.data.handle = key;
      this.handleDefs.push({ key, center: this.M(mx, my), r: size / 2 + 4 });
    };
    const sz = 9;
    const pts = [
      ['tl', tap.x, tap.bottom + tap.h], ['t', tap.x + tap.w / 2, tap.bottom + tap.h],
      ['tr', tap.x + tap.w, tap.bottom + tap.h], ['l', tap.x, tap.bottom + tap.h / 2],
      ['r', tap.x + tap.w, tap.bottom + tap.h / 2], ['bl', tap.x, tap.bottom],
      ['b', tap.x + tap.w / 2, tap.bottom], ['br', tap.x + tap.w, tap.bottom]
    ];
    for (const [key, mx, my] of pts) mk(key, mx, my, sz);
  }

  /* —— 参照层:锁住不被误改,仅允许平移 —— */
  _drawReferences() {
    if (!this.visible.reference) return;
    const g = new paper.Group({ parent: this.root, name: 'references' });
    this.refHitBoxes = [];
    const ctx = { paper, M: (x, b) => this.M(x, b), s: this.s };
    for (const d of this.doc.references) {
      const item = buildReference(ctx, d);
      item.parent = g;
      this.refHitBoxes.push({ id: d.id, x: d.x, bottom: d.bottom, w: d.w, h: d.h, floorOnly: !!d.floorOnly });
      if (this.blockedRef === d.id) {
        const halo = buildHalo(ctx, d, COL.warn);
        halo.parent = g;
      }
    }
  }

  /* —— 尺寸标注:随尺寸/悬挂高度联动 —— */
  _drawDimensions() {
    if (!this.visible.annotation) return;
    const g = new paper.Group({ parent: this.root, name: 'annotations' });
    const { w: ww, h: wh } = this.doc.wall;
    const tap = this.doc.tapestry;

    // 墙宽(底)、墙高(左)
    this._dimH(g, 0, ww, -0.34, fmtM(ww), COL.dim);
    this._dimV(g, 0, wh, -0.4, fmtM(wh), COL.dim);

    // 挂毯宽度(挂毯上方)
    this._dimH(g, tap.x, tap.x + tap.w, tap.bottom + tap.h + 0.14, `W ${fmtM(tap.w)}`, COL.anno);
    // 挂毯高度(右侧)
    this._dimV(g, tap.x + tap.w, tap.bottom, tap.bottom + tap.h, `H ${fmtM(tap.h)}`, COL.anno, 0.18);
    // 离地悬挂高度(挂毯左侧,从地面到挂毯底)
    this._dimV(g, tap.x, 0, tap.bottom, `离地 ${fmtM(tap.bottom)}`, COL.anno, -0.22);
    // 左右留边
    this._dimH(g, 0, tap.x, tap.bottom - 0.24, `左边距 ${fmtM(tap.x)}`, COL.anno);
    this._dimH(g, tap.x + tap.w, ww, tap.bottom - 0.24, `右边距 ${fmtM(ww - tap.x - tap.w)}`, COL.anno);

    // 整幅规格提示(拖动后常驻显示最近规格)
    const showSpec = this.liveSpec;
    if (showSpec) {
      const bubble = new paper.PointText(this.M(tap.x + tap.w / 2, tap.bottom + tap.h + 0.34));
      const over = tap.w > 3.5;
      bubble.content = over
        ? `⚠ 超出可织幅宽,已贴边停住 · 最近整幅 ${showSpec.toFixed(1)} m`
        : `最近整幅规格 ${showSpec.toFixed(1)} m(可选 ${LOOM_WIDTHS.map((v) => v.toFixed(1)).join(' / ')} m)`;
      bubble.fontSize = 12;
      bubble.fontFamily = "'PingFang SC','Microsoft YaHei',system-ui,sans-serif";
      bubble.fillColor = over ? COL.warn : COL.ok;
      bubble.justification = 'center';
      bubble.parent = g;
    }
  }

  /** 水平尺寸线(x1→x2,固定模型高度 y) */
  _dimH(g, x1, x2, y, text, color) {
    const p1 = this.M(x1, y), p2 = this.M(x2, y);
    const ext1 = new paper.Path.Line(this.M(x1, y + 0.08), this.M(x1, y - 0.08));
    const ext2 = new paper.Path.Line(this.M(x2, y + 0.08), this.M(x2, y - 0.08));
    const ln = new paper.Path.Line(p1, p2);
    for (const pth of [ext1, ext2, ln]) { pth.strokeColor = color; pth.strokeWidth = 1; pth.parent = g; }
    this._arrows(g, p1, p2, color);
    const t = new paper.PointText(this.M((x1 + x2) / 2, y + 0.12));
    t.content = text; t.fontSize = 11;
    t.fontFamily = "'PingFang SC','Microsoft YaHei',system-ui,sans-serif";
    t.fillColor = color; t.justification = 'center'; t.parent = g;
  }

  /** 垂直尺寸线(固定模型 x,bottom b1→b2) */
  _dimV(g, x, b1, b2, text, color, offset = 0) {
    const xx = x + offset;
    const p1 = this.M(xx, b1), p2 = this.M(xx, b2);
    const ext1 = new paper.Path.Line(this.M(xx - 0.08, b1), this.M(xx + 0.08, b1));
    const ext2 = new paper.Path.Line(this.M(xx - 0.08, b2), this.M(xx + 0.08, b2));
    const ln = new paper.Path.Line(p1, p2);
    for (const pth of [ext1, ext2, ln]) { pth.strokeColor = color; pth.strokeWidth = 1; pth.parent = g; }
    this._arrows(g, p1, p2, color);
    const mid = new paper.Point((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
    const t = new paper.PointText(mid.add(new paper.Point(-6, 0)));
    t.content = text; t.fontSize = 11;
    t.fontFamily = "'PingFang SC','Microsoft YaHei',system-ui,sans-serif";
    t.fillColor = color; t.justification = 'right'; t.parent = g;
  }

  _arrows(g, p1, p2, color) {
    const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    const size = 7;
    for (const [tip, dir] of [[p1, ang], [p2, ang + Math.PI]]) {
      const tri = new paper.Path({
        segments: [
          tip,
          tip.add(new paper.Point(Math.cos(dir + 0.42), Math.sin(dir + 0.42)).multiply(size)),
          tip.add(new paper.Point(Math.cos(dir - 0.42), Math.sin(dir - 0.42)).multiply(size))
        ],
        closed: true,
        fillColor: color,
        parent: g
      });
    }
  }

  /* ================= 关系分析 ================= */

  _updateRelations() {
    if (!this.doc) return;
    this.relations = analyzeRelations(this.doc.tapestry, this.doc.references);
    const warnings = [];
    for (const r of this.relations) {
      if (r.overlap && r.type !== 'human') {
        warnings.push(`${r.name} 与挂毯投影重叠(家具在参照层,位于挂毯之下)`);
      }
      // 床头灯类:检查是否被挂毯压住
      if (r.type === 'lamp' || r.type === 'floorLamp') {
        if (rectsOverlap(this.doc.tapestry, r.box)) warnings.push(`⚠ ${r.name} 可能被挂毯压住,请移动参照件确认`);
      }
    }
    // 干涉解除即清除画布级警示(人形避让的瞬时警示由拖动逻辑自行管理)
    if (!this.drag && !this.blockedRef) {
      this.callbacks.onWarning?.(warnings.length ? warnings[0] : null);
    }
    this.callbacks.onRelations?.(this.relations, warnings);
  }

  /* ================= 交互 ================= */

  _bind() {
    const tool = new paper.Tool();
    this.tool = tool;
    tool.onMouseMove = (e) => this._move(e);
    tool.onMouseDown = (e) => this._down(e);
    tool.onMouseDrag = (e) => this._drag(e);
    tool.onMouseUp = (e) => this._up(e);
  }

  _hitHandle(point) {
    if (this.role !== 'designer' || !this.handleDefs) return null;
    for (const h of this.handleDefs) {
      if (point.getDistance(h.center) <= h.r) return h.key;
    }
    return null;
  }

  _hitRef(point) {
    if (!this.visible.reference || !this.refHitBoxes) return null;
    const m = this.screenToModel(point);
    for (const b of this.refHitBoxes) {
      if (m.x >= b.x - 0.05 && m.x <= b.x + b.w + 0.05 && m.bottom >= b.bottom - 0.05 && m.bottom <= b.bottom + b.h + 0.15) {
        return b;
      }
    }
    return null;
  }

  _hitTapestry(point) {
    if (this.role !== 'designer' || !this.visible.tapestry) return false;
    const t = this.doc.tapestry;
    const m = this.screenToModel(point);
    return m.x >= t.x && m.x <= t.x + t.w && m.bottom >= t.bottom && m.bottom <= t.bottom + t.h;
  }

  _move(e) {
    if (this.drawMode === 'wall') { this.canvas.style.cursor = 'crosshair'; return; }
    const h = this._hitHandle(e.point);
    if (h) {
      const cur = {
        tl: 'nwse-resize', t: 'ns-resize', tr: 'nesw-resize', l: 'ew-resize',
        r: 'ew-resize', bl: 'nesw-resize', b: 'ns-resize', br: 'nwse-resize'
      }[h] || 'move';
      this.canvas.style.cursor = cur;
      return;
    }
    if (this._hitRef(e.point)) { this.canvas.style.cursor = 'grab'; return; }
    if (this._hitTapestry(e.point)) { this.canvas.style.cursor = 'move'; return; }
    this.canvas.style.cursor = 'default';
  }

  _down(e) {
    // 墙面拉框
    if (this.drawMode === 'wall') {
      const m = this.screenToModel(e.point);
      this.drag = { kind: 'wall', start: m, current: m };
      return;
    }
    // 挂毯手柄
    const h = this._hitHandle(e.point);
    if (h) {
      const t = this.doc.tapestry;
      this.drag = {
        kind: 'tap-resize', handle: h,
        orig: { ...t }, start: this.screenToModel(e.point)
      };
      return;
    }
    // 挂毯整体移动
    if (this._hitTapestry(e.point)) {
      this.drag = { kind: 'tap-move', orig: { ...this.doc.tapestry }, start: this.screenToModel(e.point) };
      return;
    }
    // 参照件平移(锁定层:只允许平移,不允许缩放/旋转)
    const ref = this._hitRef(e.point);
    if (ref) {
      this.drag = { kind: 'ref', ref, start: this.screenToModel(e.point), lastGood: { x: ref.x, bottom: ref.bottom } };
      this.canvas.style.cursor = 'grabbing';
    }
  }

  _drag(e) {
    if (!this.drag) return;
    const d = this.drag;
    if (d.kind === 'wall') {
      d.current = this.screenToModel(e.point);
      this.callbacks.onWallPreview?.(d.start, d.current);
      this.render(); // 重绘以叠加拉框预览矩形
      return;
    }
    if (d.kind === 'ref') {
      const m = this.screenToModel(e.point);
      const dx = m.x - d.start.x;
      const db = m.bottom - d.start.bottom;
      let nx = clamp(d.lastGood.x + dx, 0, this.doc.wall.w - d.ref.w);
      let nb = d.ref.floorOnly ? 0 : clamp(d.lastGood.bottom + db, 0, this.doc.wall.h - d.ref.h);
      // 人形避让:不允许压住挂毯文字带
      const refData = this.doc.references.find((r) => r.id === d.ref.id);
      if (refData?.type === 'human') {
        const trial = { ...refData, x: nx, bottom: nb };
        if (humanHitsText(trial, this.doc.tapestry)) {
          this.blockedRef = refData.id;
          this.callbacks.onWarning?.('人形不能压住挂毯文字/色卡编号,已在该位置停住');
          this.render();
          return;
        }
      }
      this.blockedRef = null;
      this.callbacks.onWarning?.(null);
      this.suppressRender = true;      // 高频拖动:跳过 store 触发的全量渲染
      this.callbacks.onRefMove?.(d.ref.id, nx, nb);
      return;
    }
    if (d.kind === 'tap-move') {
      const m = this.screenToModel(e.point);
      const dx = m.x - d.start.x, db = m.bottom - d.start.bottom;
      const res = constrainTapestry(
        d.orig,
        { x: d.orig.x + dx, bottom: d.orig.bottom + db },
        this.doc.wall
      );
      this._applyLiveTap(res);
      return;
    }
    if (d.kind === 'tap-resize') {
      const m = this.screenToModel(e.point);
      const o = d.orig;
      let changed = {};
      const leftish = d.handle.includes('l');
      const rightish = d.handle.includes('r');
      const topish = d.handle === 'tl' || d.handle === 't' || d.handle === 'tr';
      const bottomish = d.handle === 'bl' || d.handle === 'b' || d.handle === 'br';
      if (leftish) {
        const nx = clamp(m.x, 0, o.x + o.w - 0.3);
        changed = { x: nx, w: o.x + o.w - nx };
      } else if (rightish) {
        changed = { w: m.x - o.x };
      }
      if (topish) changed.h = (o.bottom + o.h) - m.bottom;
      else if (bottomish) {
        const nb = clamp(m.bottom, 0, o.bottom + o.h - 0.3);
        changed = { ...changed, bottom: nb, h: o.bottom + o.h - nb };
      }
      const res = constrainTapestry(o, changed, this.doc.wall);
      this.liveSpec = res.hints.nearestSpec;
      this._applyLiveTap(res);
      if (res.warnings.length) this.callbacks.onWarning?.(res.warnings[0]);
      else this.callbacks.onWarning?.(null);
    }
  }

  _applyLiveTap(res) {
    // 高频本地更新:直接改文档并轻量渲染,由 store 在 mouseup 时正式 commit
    Object.assign(this.doc.tapestry, res.values);
    this.callbacks.onTapLive?.(res.values, res.margins, res.hints, this.liveSpec);
    this.render();
  }

  _up(e) {
    if (!this.drag) return;
    const d = this.drag;
    if (d.kind === 'wall') {
      const a = d.start, b = d.current;
      const w = Math.max(0.8, Math.abs(b.x - a.x));
      const h = Math.max(0.8, Math.abs(b.bottom - a.bottom));
      this.callbacks.onWallCommit?.({ w, h, name: this.doc.wall.name });
    } else if (d.kind === 'tap-resize' || d.kind === 'tap-move') {
      this.callbacks.onTapCommit?.(structuredClone(this.doc.tapestry), this.liveSpec);
    }
    this.drag = null;
    this.suppressRender = false;
    this.canvas.style.cursor = 'default';
    this.render();                 // 拖动期间被 suppress 的远端 op 在此合并呈现
  }

  /* ================= 素材投放 ================= */

  /** 从素材库拖到画布上的落点(屏幕坐标) */
  dropLibrary(item, point) {
    const m = this.screenToModel(point);
    const x = clamp(m.x - item.w / 2, 0, this.doc.wall.w - item.w);
    const bottom = item.floorOnly ? 0 : clamp(Math.max(0, m.bottom - item.h / 2), 0, this.doc.wall.h - item.h);
    this.callbacks.onRefDrop?.({
      id: `r_${Math.random().toString(36).slice(2, 9)}`,
      type: item.type, name: item.name, x, bottom, w: item.w, h: item.h
    });
  }

  /* ================= 导出 ================= */

  /**
   * 导出立面确认稿(SVG 矢量 / PNG 位图)
   * 带尺寸标注、配色编号与标题栏
   */
  export(kind, doc) {
    const prevRole = this.role;
    const prevVisible = { ...this.visible };
    this.role = 'designer';
    this.visible = { bg: true, tapestry: true, reference: true, annotation: true };
    this.render();
    this._drawTitleBlock(doc);
    paper.view.update();

    const stamp = new Date().toISOString().slice(0, 10);
    const baseName = `立面确认稿_${doc.wall.name || 'wall'}_${stamp}`;
    let url;
    try {
      if (kind === 'svg') {
        const svg = paper.project.exportSVG({ asString: true, bounds: 'content' });
        url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
        this._download(url, `${baseName}.svg`);
      } else {
        // Paper 的 View 无 toDataURL,直接取底层 canvas(其分辨率已含 devicePixelRatio)
        url = this.canvas.toDataURL('image/png');
        this._download(url, `${baseName}.png`);
      }
    } finally {
      if (kind === 'svg' && url) setTimeout(() => URL.revokeObjectURL(url), 4000);
      this.role = prevRole;
      this.visible = prevVisible;
      this.render();
    }
  }

  _drawTitleBlock(doc) {
    const g = new paper.Group({ parent: this.root });
    const { w: ww, h: wh } = this.doc.wall;
    const tap = doc.tapestry;
    const y = -0.62;
    const x0 = 0;
    const line = new paper.Path.Line(this.M(x0, y), this.M(ww, y));
    line.strokeColor = COL.wall; line.strokeWidth = 1.2; line.parent = g;
    const t1 = new paper.PointText(this.M(x0, y - 0.05));
    t1.content = `立面确认稿 · ${doc.wall.name} · 墙面 ${fmtM(ww)}×${fmtM(wh)} · 挂毯 ${fmtM(tap.w)}×${fmtM(tap.h)} · 离地 ${fmtM(tap.bottom)}`;
    t1.fontSize = 13; t1.fontFamily = "'PingFang SC','Microsoft YaHei',system-ui,sans-serif";
    t1.fillColor = '#22303c'; t1.justification = 'left'; t1.parent = g;
    const cards = (tap.colorCards || []).map((c) => `${c.no}:${c.color}`).join('   ');
    const t2 = new paper.PointText(this.M(x0, y - 0.28));
    t2.content = `配色编号 ${cards}   ·   导出日期 ${new Date().toISOString().slice(0, 10)}   ·   设计师 / 甲方 / 软装确认签字:________`;
    t2.fontSize = 11; t2.fontFamily = "'PingFang SC','Microsoft YaHei',system-ui,sans-serif";
    t2.fillColor = '#5b6b7d'; t2.justification = 'left'; t2.parent = g;
  }

  _download(url, filename) {
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
  }

  destroy() {
    window.removeEventListener('resize', this._resize);
    this.tool?.remove();
    paper.project.clear();
  }
}
