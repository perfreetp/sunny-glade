// three.js 场景控制器：负责蛋糕模型渲染、选中高亮、环形错位把手交互、
// 承重柱/红点、接触布尔面片、尺寸参考线。与 Svelte 解耦，通过 sync() 同步状态。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  BOARD_THICKNESS,
  BASE_BOARD_THICKNESS,
  circumRadius,
  tierCenters,
  tierVertical,
  wrapAngle,
  shortestAngleDelta,
} from './model.js';

const PILLAR_VIS_H = 1.0;
const DOT_Y_OFFSET = 0.42;

function disposeObject(root) {
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose?.();
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of mats) {
      for (const key of ['map', 'alphaMap', 'emissiveMap']) {
        if (m[key]) m[key].dispose?.();
      }
      m.dispose?.();
    }
  });
}

function makeLabel(text, opts = {}) {
  const {
    color = '#5b4636',
    bg = 'rgba(255,255,255,0.88)',
    fontSize = 40,
    scaleY = 1.5,
    bold = true,
    border = null,
  } = opts;
  const padX = 20;
  const padY = 12;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const font = `${bold ? '700' : '500'} ${fontSize}px "Segoe UI","Microsoft YaHei","PingFang SC",system-ui,sans-serif`;
  ctx.font = font;
  const tw = Math.ceil(ctx.measureText(text).width);
  canvas.width = Math.max(64, tw + padX * 2);
  canvas.height = fontSize + padY * 2;
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  if (bg) {
    const r = 18;
    const w = canvas.width;
    const h = canvas.height;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(2, 2, w - 4, h - 4, r);
    else ctx.rect(2, 2, w - 4, h - 4);
    ctx.fillStyle = bg;
    ctx.fill();
    if (border) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = border;
      ctx.stroke();
    }
  }
  ctx.fillStyle = color;
  ctx.fillText(text, padX, canvas.height / 2 + 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  const aspect = canvas.width / canvas.height;
  sprite.scale.set(scaleY * aspect, scaleY, 1);
  sprite.renderOrder = 2000;
  return sprite;
}

function makeRedHaloTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,45,45,0.95)');
  g.addColorStop(0.35, 'rgba(255,60,60,0.55)');
  g.addColorStop(1, 'rgba(255,60,60,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CakeScene {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.cb = callbacks;
    this.design = null;
    this.analysis = null;
    this.selectedIndex = 1;
    this.pulseDots = [];
    this.ringPickables = [];
    this.tierMeshes = [];
    this.ringDragging = false;

    const w = Math.max(320, container.clientWidth);
    const h = Math.max(320, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const dom = this.renderer.domElement;
    dom.style.display = 'block';
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.style.touchAction = 'none';
    container.appendChild(dom);
    this.dom = dom;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf4f0e9);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 600);
    this.camera.position.set(44, 34, 56);

    // 灯光
    const hemi = new THREE.HemisphereLight(0xfff7ec, 0xc9bdae, 1.15);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(30, 52, 26);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 160;
    key.shadow.camera.left = -48;
    key.shadow.camera.right = 48;
    key.shadow.camera.top = 48;
    key.shadow.camera.bottom = -48;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xdfe9ff, 0.55);
    fill.position.set(-34, 24, -28);
    this.scene.add(fill);

    // 地面 + 淡网格
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(140, 72),
      new THREE.MeshStandardMaterial({ color: 0xece6da, roughness: 1, metalness: 0 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -BASE_BOARD_THICKNESS - 0.02;
    ground.receiveShadow = true;
    this.scene.add(ground);
    const grid = new THREE.GridHelper(140, 70, 0xd2c8b8, 0xe2dacd);
    grid.position.y = -BASE_BOARD_THICKNESS - 0.01;
    grid.material.transparent = true;
    grid.material.opacity = 0.32;
    grid.material.depthWrite = false;
    this.scene.add(grid);

    // 指针事件必须先于 OrbitControls 注册，环形把手命中时才能 stopImmediatePropagation
    this._onPointerDown = this.onPointerDown.bind(this);
    this._onPointerMove = this.onPointerMove.bind(this);
    this._onPointerUp = this.onPointerUp.bind(this);
    dom.addEventListener('pointerdown', this._onPointerDown);
    dom.addEventListener('pointermove', this._onPointerMove);
    dom.addEventListener('pointerup', this._onPointerUp);
    dom.addEventListener('pointercancel', this._onPointerUp);

    this.controls = new OrbitControls(this.camera, dom);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 190;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.target.set(0, 11, 0);
    this.controls.autoRotateSpeed = 0.9;

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.haloTexture = makeRedHaloTexture();

    this.modelGroup = new THREE.Group();
    this.scene.add(this.modelGroup);

    this.ro = new ResizeObserver(() => this.onResize());
    this.ro.observe(container);

    this.clock = new THREE.Clock();
    this.raf = 0;
    this.tick = this.tick.bind(this);
    this.raf = requestAnimationFrame(this.tick);
  }

  onResize() {
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(320, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  frameView(data) {
    const H = data?.vertical?.stackHeight ?? 24;
    const bw = data?.board?.width ?? 32;
    const bd = data?.board?.depth ?? 32;
    const target = new THREE.Vector3(0, H * 0.42, 0);
    // 需要完整入镜的内容包围盒：底板、尺寸参考线、比值标签、环形把手范围
    const hx = bw / 2 + 5;
    const hz = bd / 2 + 5;
    const yMin = -1.6;
    const yMax = H + 2.6;
    const pts = [];
    for (const x of [-hx, hx]) for (const y of [yMin, yMax]) for (const z of [-hz, hz]) {
      pts.push(new THREE.Vector3(x, y, z));
    }
    // 固定一个 3/4 俯视角，迭代求解距离使包围盒投影落在 NDC 0.86 内（兼容竖/横栏宽比）
    const dir = new THREE.Vector3(0.62, 0.4, 0.78).normalize();
    let d = 60;
    for (let iter = 0; iter < 4; iter++) {
      this.camera.position.copy(target).addScaledVector(dir, d);
      this.camera.lookAt(target);
      this.camera.updateMatrixWorld(true);
      this.camera.matrixWorldInverse.copy(this.camera.matrixWorld).invert();
      let maxN = 0.001;
      for (const p of pts) {
        const v = p.clone().project(this.camera);
        maxN = Math.max(maxN, Math.abs(v.x), Math.abs(v.y));
      }
      d *= maxN / 0.86;
    }
    this.controls.target.copy(target);
    this.camera.position.copy(target).addScaledVector(dir, d);
    this.controls.update();
  }

  setAutoRotate(on) {
    this.controls.autoRotate = !!on;
  }

  setSelected(i) {
    this.selectedIndex = i;
  }

  // ---------- 状态同步 / 重建 ----------
  sync(design, analysis, selectedIndex) {
    if (!design) {
      this.design = null;
      this.analysis = null;
      return;
    }
    this.design = design;
    this.analysis = analysis;
    if (typeof selectedIndex === 'number') this.selectedIndex = selectedIndex;

    this.scene.remove(this.modelGroup);
    disposeObject(this.modelGroup);
    this.modelGroup = new THREE.Group();
    this.scene.add(this.modelGroup);
    this.pulseDots = [];
    this.ringPickables = [];
    this.tierMeshes = [];

    const centers = analysis?.centers || tierCenters(design.tiers);
    const vertical = analysis?.vertical || tierVertical(design.tiers);
    const board = analysis?.board || {
      shape: design.boardShape,
      side: design.tiers[0].size + design.boardMargin * 2,
      width: design.tiers[0].size + design.boardMargin * 2,
      depth: design.tiers[0].size + design.boardMargin * 2,
      radius: (design.tiers[0].size + design.boardMargin * 2) / 2,
    };
    const flags = design.flags || {};

    this.buildBaseBoard(board);
    for (let i = 0; i < design.tiers.length; i++) {
      this.buildTier(i, design.tiers[i], centers[i], vertical.cakeY0[i], i === this.selectedIndex);
      if (i >= 1) this.buildTierBoard(design.tiers[i], centers[i], vertical.cakeY0[i]);
    }
    if (flags.showPillars !== false && analysis) this.buildPillars(analysis);
    if (flags.showContact !== false && analysis) this.buildContactPatches(analysis);
    if (flags.showGuides !== false) this.buildGuides(design, analysis, board, vertical);
    if (this.selectedIndex >= 1) {
      this.buildRingHandle(this.selectedIndex, design.tiers[this.selectedIndex], centers[this.selectedIndex], vertical.cakeY0[this.selectedIndex]);
      this.buildOffsetSpoke(this.selectedIndex, design.tiers, centers, vertical);
    }

    this.modelGroup.updateMatrixWorld(true);
  }

  buildBaseBoard(board) {
    let geo;
    if (board.shape === 'round') {
      geo = new THREE.CylinderGeometry(board.radius, board.radius, BASE_BOARD_THICKNESS, 96);
    } else {
      geo = new RoundedBoxGeometry(board.width, BASE_BOARD_THICKNESS, board.depth, 3, 0.22);
    }
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0xead9b8, roughness: 0.72, metalness: 0.02 }),
    );
    mesh.position.y = -BASE_BOARD_THICKNESS / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.modelGroup.add(mesh);

    // 底板边缘描线
    const edge = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo, 28),
      new THREE.LineBasicMaterial({ color: 0xc2a878, transparent: true, opacity: 0.55 }),
    );
    edge.position.copy(mesh.position);
    this.modelGroup.add(edge);
  }

  buildTier(i, tier, center, y0, selected) {
    const g = new THREE.Group();
    g.position.set(center.x, y0, center.z);
    this.modelGroup.add(g);

    let geo;
    if (tier.shape === 'box') {
      const r = Math.min(0.9, tier.size * 0.06, tier.height * 0.18);
      geo = new RoundedBoxGeometry(tier.size, tier.height, tier.size, 4, r);
    } else {
      geo = new THREE.CylinderGeometry(tier.size / 2, tier.size / 2, tier.height, 96, 1);
    }
    const color = new THREE.Color(tier.color);
    const mat = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.46,
      metalness: 0,
      clearcoat: 0.32,
      clearcoatRoughness: 0.55,
      envMapIntensity: 0.5,
    });
    if (selected) {
      mat.emissive = color.clone();
      mat.emissiveIntensity = 0.18;
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = tier.height / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.tierIndex = i;
    g.add(mesh);
    this.tierMeshes.push(mesh);

    // 顶部糖霜圆边（圆柱）
    if (tier.shape === 'cylinder') {
      const rimGeo = new THREE.TorusGeometry(tier.size / 2 - 0.14, 0.3, 14, 96);
      const rimMat = new THREE.MeshStandardMaterial({
        color: color.clone().lerp(new THREE.Color(0xffffff), 0.18),
        roughness: 0.5,
      });
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = tier.height - 0.18;
      rim.castShadow = true;
      g.add(rim);
    }
  }

  // 每层蛋糕下方的托板（与该层同中心，板底恰好落在下层接触面 Y）
  buildTierBoard(tier, center, y0) {
    const g = new THREE.Group();
    g.position.set(center.x, y0, center.z);
    this.modelGroup.add(g);
    const pad = 0.6;
    let geo;
    if (tier.shape === 'box') {
      geo = new RoundedBoxGeometry(tier.size + pad * 2, BOARD_THICKNESS, tier.size + pad * 2, 2, 0.12);
    } else {
      geo = new THREE.CylinderGeometry(tier.size / 2 + pad, tier.size / 2 + pad, BOARD_THICKNESS, 96);
    }
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color: 0xf3ecdb, roughness: 0.85 }),
    );
    mesh.position.y = -BOARD_THICKNESS / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  }

  buildPillars(analysis) {
    for (const it of analysis.interfaces) {
      const yIf = it.interfaceY;
      for (const p of it.pillars) {
        const centerY = yIf - 0.15;
        const geo = new THREE.CylinderGeometry(p.r, p.r, PILLAR_VIS_H, p.kind === 'center' ? 28 : 20);
        let mat;
        if (p.kind === 'center') {
          mat = new THREE.MeshStandardMaterial({ color: 0x8d97a8, metalness: 0.62, roughness: 0.32 });
        } else if (p.exposedUpper) {
          mat = new THREE.MeshStandardMaterial({ color: 0xd9534f, roughness: 0.55 });
        } else {
          mat = new THREE.MeshStandardMaterial({ color: 0xcfa06a, roughness: 0.85 });
        }
        const pillar = new THREE.Mesh(geo, mat);
        pillar.position.set(p.x, centerY, p.z);
        pillar.castShadow = true;
        this.modelGroup.add(pillar);

        if (p.exposedUpper) {
          const dotY = yIf + DOT_Y_OFFSET;
          const dot = new THREE.Mesh(
            new THREE.SphereGeometry(0.52, 22, 16),
            new THREE.MeshBasicMaterial({ color: 0xff2b2b, depthTest: false }),
          );
          dot.position.set(p.x, dotY, p.z);
          dot.renderOrder = 3000;
          this.modelGroup.add(dot);

          const haloMat = new THREE.SpriteMaterial({
            map: this.haloTexture,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            opacity: 0.7,
          });
          const halo = new THREE.Sprite(haloMat);
          halo.position.set(p.x, dotY, p.z);
          halo.scale.set(2.6, 2.6, 1);
          halo.renderOrder = 2999;
          this.modelGroup.add(halo);
          this.pulseDots.push({ dot, halo, phase: Math.random() * Math.PI * 2 });
        }
      }
    }
  }

  buildContactPatches(analysis) {
    const s = this.selectedIndex;
    for (const it of analysis.interfaces) {
      if (!(it.index === s - 1 || it.index === s)) continue;
      const poly = it.contactPolygon;
      if (!poly || poly.length < 3) continue;
      const y = it.interfaceY + 0.03;

      const shape = new THREE.Shape();
      shape.moveTo(poly[0].x, poly[0].z);
      for (let k = 1; k < poly.length; k++) shape.lineTo(poly[k].x, poly[k].z);
      shape.closePath();
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(Math.PI / 2);
      const patch = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: 0x26c6da,
          transparent: true,
          opacity: 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      patch.position.y = y;
      patch.renderOrder = 5;
      this.modelGroup.add(patch);

      const pts = poly.map((p) => new THREE.Vector3(p.x, it.interfaceY + 0.06, p.z));
      const line = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x0097a7, transparent: true, opacity: 0.95 }),
      );
      line.renderOrder = 6;
      this.modelGroup.add(line);

      const label = makeLabel(`接触面 ${it.contactArea} cm²`, {
        color: '#007986',
        bg: 'rgba(255,255,255,0.9)',
        fontSize: 34,
        scaleY: 1.15,
      });
      label.position.set(it.contactCentroid.x, it.interfaceY + 0.95, it.contactCentroid.z);
      this.modelGroup.add(label);
    }
  }

  buildGuides(design, analysis, board, vertical) {
    const d0 = design.tiers[0].size;
    const H = vertical.stackHeight;
    const bw = board.width;
    const bd = board.depth;
    const gx = -bw / 2 - 3.4;
    const gz = bd / 2 + 1.6;
    const accent = 0xb07a2f;
    const purple = 0x7c5cff;

    const addLine = (points, color, opacity = 0.9) => {
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity }),
      );
      this.modelGroup.add(line);
      return line;
    };
    const tick = (x, y, z, along = 'x', len = 0.8, color = accent) => {
      if (along === 'x') addLine([new THREE.Vector3(x - len, y, z), new THREE.Vector3(x + len, y, z)], color);
      else addLine([new THREE.Vector3(x, y - len, z), new THREE.Vector3(x, y + len, z)], color);
    };

    // 总高竖线
    addLine([new THREE.Vector3(gx, 0, gz), new THREE.Vector3(gx, H, gz)], accent);
    tick(gx, 0, gz);
    tick(gx, H, gz);
    const hLabel = makeLabel(`总高 H ${H.toFixed(1)} cm`, { color: '#8a5a17', fontSize: 38, scaleY: 1.4 });
    hLabel.position.set(gx - 2.6, H / 2, gz);
    this.modelGroup.add(hLabel);

    // 底层直径横线（前方）
    const dz = bd / 2 + 3.4;
    const dy = 0.12;
    addLine([new THREE.Vector3(-d0 / 2, dy, dz), new THREE.Vector3(d0 / 2, dy, dz)], purple);
    tick(-d0 / 2, dy, dz, 'y', 0.7, purple);
    tick(d0 / 2, dy, dz, 'y', 0.7, purple);
    const dLabel = makeLabel(`底层 ${design.tiers[0].shape === 'box' ? '边长' : '直径 Ø'} ${d0} cm`, {
      color: '#5b44d6',
      fontSize: 36,
      scaleY: 1.35,
    });
    dLabel.position.set(0, 1.15, dz);
    this.modelGroup.add(dLabel);

    // 与 D0 等长的紫色参考竖段，和总高并排，直观看比值
    const rx = gx + 1.9;
    addLine([new THREE.Vector3(rx, 0, gz), new THREE.Vector3(rx, d0, gz)], purple, 0.85);
    tick(rx, d0, gz, 'x', 0.55, purple);
    const rLabel = makeLabel(`D₀=${d0}`, { color: '#5b44d6', fontSize: 32, scaleY: 1.1, bg: 'rgba(255,255,255,0.8)' });
    rLabel.position.set(rx + 1.5, d0 + 0.9, gz);
    this.modelGroup.add(rLabel);

    // 比值标签
    const ratio = analysis?.ratio ?? H / d0;
    const info = analysis?.ratioInfo;
    const ratioColor = info?.level === 'danger' ? '#d32f2f' : info?.level === 'watch' ? '#e08600' : '#2e7d32';
    const ratioLabel = makeLabel(`H/D₀ = ${ratio.toFixed(2)}  ${info?.label ?? ''}`, {
      color: ratioColor,
      fontSize: 36,
      scaleY: 1.35,
      border: ratioColor,
    });
    ratioLabel.position.set(gx + 1.5, H + 1.7, gz);
    this.modelGroup.add(ratioLabel);
  }

  buildOffsetSpoke(i, tiers, centers, vertical) {
    const s = i;
    const yMid = vertical.cakeY0[s] + tiers[s].height / 2;
    const a = centers[s - 1];
    const b = centers[s];
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(a.x, yMid, a.z),
        new THREE.Vector3(b.x, yMid, b.z),
      ]),
      new THREE.LineBasicMaterial({ color: 0xff9f1c, transparent: true, opacity: 0.85 }),
    );
    line.renderOrder = 1200;
    this.modelGroup.add(line);
  }

  buildRingHandle(i, tier, center, y0) {
    const yMid = y0 + tier.height / 2;
    const hg = new THREE.Group();
    hg.position.set(center.x, yMid, center.z);
    this.modelGroup.add(hg);
    this.handleGroup = hg;

    const Rh = Math.max(4.6, circumRadius(tier) + 1.7);
    this.ringRadius = Rh;
    const ang = (wrapAngle(tier.offsetAngle) * Math.PI) / 180;

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(Rh, 0.2, 16, 128),
      new THREE.MeshBasicMaterial({ color: 0xff9f1c, depthTest: false, transparent: true, opacity: 0.95 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.renderOrder = 1500;
    hg.add(ring);

    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 24, 18),
      new THREE.MeshBasicMaterial({ color: 0xff6d00, depthTest: false }),
    );
    knob.position.set(Rh * Math.cos(ang), 0, Rh * Math.sin(ang));
    knob.renderOrder = 1501;
    hg.add(knob);

    // 透明加粗拾取体
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    const hitRing = new THREE.Mesh(new THREE.TorusGeometry(Rh, 1.2, 8, 96), hitMat);
    hitRing.rotation.x = Math.PI / 2;
    hitRing.userData.handle = 'ring';
    hg.add(hitRing);
    this.ringPickables.push(hitRing);

    const hitKnob = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 10), hitMat);
    hitKnob.position.copy(knob.position);
    hitKnob.userData.handle = 'knob';
    hg.add(hitKnob);
    this.ringPickables.push(hitKnob);

    const hint = makeLabel('拖动环形把手旋转错位角度', {
      color: '#b35400',
      bg: 'rgba(255,247,237,0.92)',
      fontSize: 32,
      scaleY: 1.15,
    });
    hint.position.set(0, 1.0, Rh + 1.9);
    hg.add(hint);
  }

  // ---------- 指针交互 ----------
  updateNdc(e) {
    const rect = this.dom.getBoundingClientRect();
    this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  planePointAt(e, planeY) {
    this.updateNdc(e);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY);
    const out = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(plane, out) ? out : null;
  }

  onPointerDown(e) {
    if (!this.design) return;
    this.updateNdc(e);
    this.raycaster.setFromCamera(this.ndc, this.camera);

    const handleHits = this.raycaster.intersectObjects(this.ringPickables, false);
    if (handleHits.length > 0 && this.handleGroup) {
      // 抢先于 OrbitControls 的 pointerdown（本监听器先注册）
      e.stopImmediatePropagation();
      e.preventDefault();
      this.ringDragging = true;
      this.controls.enabled = false;
      try {
        this.dom.setPointerCapture(e.pointerId);
      } catch {
        /* noop */
      }
      this.cb.onRingBegin?.();
      const planeY = this.handleGroup.position.y;
      const p = this.planePointAt(e, planeY);
      if (p) {
        this.ringPivot = this.handleGroup.position.clone();
        this.ringLastAng = Math.atan2(p.z - this.ringPivot.z, p.x - this.ringPivot.x);
      }
      this.dom.style.cursor = 'grabbing';
      return;
    }

    const tierHits = this.raycaster.intersectObjects(this.tierMeshes, false);
    if (tierHits.length > 0) {
      this.cb.onSelectTier?.(tierHits[0].object.userData.tierIndex);
    }
  }

  onPointerMove(e) {
    if (this.ringDragging) {
      if (!this.handleGroup || !this.ringPivot) return;
      const planeY = this.ringPivot.y; // 手势期间用按下时的环心高度平面
      const p = this.planePointAt(e, planeY);
      if (!p) return;
      const ang = Math.atan2(p.z - this.ringPivot.z, p.x - this.ringPivot.x);
      const deltaDeg = shortestAngleDelta((this.ringLastAng * 180) / Math.PI, (ang * 180) / Math.PI);
      if (Math.abs(deltaDeg) > 0.01) this.cb.onRingDelta?.(deltaDeg);
      this.ringLastAng = ang;
      return;
    }
    if (e.buttons !== 0) return;
    // 悬停光标
    this.updateNdc(e);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    if (this.raycaster.intersectObjects(this.ringPickables, false).length > 0) {
      this.dom.style.cursor = 'grab';
    } else if (this.raycaster.intersectObjects(this.tierMeshes, false).length > 0) {
      this.dom.style.cursor = 'pointer';
    } else {
      this.dom.style.cursor = '';
    }
  }

  onPointerUp(e) {
    if (!this.ringDragging) return;
    this.ringDragging = false;
    this.controls.enabled = true;
    try {
      this.dom.releasePointerCapture(e.pointerId);
    } catch {
      /* noop */
    }
    this.dom.style.cursor = '';
  }

  tick() {
    this.raf = requestAnimationFrame(this.tick);
    const t = this.clock.getElapsedTime();
    this.controls.update();
    for (const d of this.pulseDots) {
      const k = 1 + 0.16 * Math.sin(t * 5 + d.phase);
      d.dot.scale.setScalar(k);
      const s = 2.5 + 0.4 * Math.sin(t * 5 + d.phase);
      d.halo.scale.set(s, s, 1);
      d.halo.material.opacity = 0.55 + 0.25 * Math.sin(t * 5 + d.phase);
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.dom.removeEventListener('pointerdown', this._onPointerDown);
    this.dom.removeEventListener('pointermove', this._onPointerMove);
    this.dom.removeEventListener('pointerup', this._onPointerUp);
    this.dom.removeEventListener('pointercancel', this._onPointerUp);
    this.controls.dispose();
    disposeObject(this.modelGroup);
    this.haloTexture.dispose();
    this.renderer.dispose();
    if (this.dom.parentElement === this.container) this.container.removeChild(this.dom);
  }
}
