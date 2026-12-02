// 接触布尔与柱位校验核心：不直接依赖 manifold 的加载方式，
// 浏览器端由 contact.js 注入已初始化的 Manifold 顶层模块；Node 冒烟脚本同理。
//
// 坐标约定：manifold 的 XY 平面对应蛋糕世界 XZ 平面，manifold 的 Z 轴
// （探针厚度方向 / 挤出方向）对应蛋糕世界 Y（堆叠方向）。
import {
  CONTACT_PROBE_T as T,
  OVERHANG_LIMIT,
  PILLAR_RADIUS,
  CENTER_PILLAR_RADIUS,
  tierCenters,
  tierVertical,
  footprintOf,
  footprintArea,
  signedEdgeDist,
  autoPillarCount,
  pillarSlots,
  boardDimensions,
  ratioStatus,
  wrapAngle,
  round2,
} from './model.js';

function polygonCentroid(poly) {
  let a2 = 0;
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const f = p.x * q.z - q.x * p.z;
    a2 += f;
    cx += (p.x + q.x) * f;
    cz += (p.z + q.z) * f;
  }
  if (Math.abs(a2) < 1e-9) {
    return { x: poly[0]?.x ?? 0, z: poly[0]?.z ?? 0 };
  }
  return { x: cx / (3 * a2), z: cz / (3 * a2) };
}

function contourArea(poly) {
  let a2 = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a2 += p.x * q.z - q.x * p.z;
  }
  return Math.abs(a2) / 2;
}

// 用薄层“探针实体”做两个层截面的实体布尔交集，得到真实接触面。
function contactThroughBoolean(Manifold, lowerTier, upperTier, lowerCenter, upperCenter) {
  const seg = 80;
  const makeProbe = (tier, center) => {
    let solid;
    if (tier.shape === 'box') {
      solid = Manifold.cube([tier.size, tier.size, T], true);
    } else {
      solid = Manifold.cylinder(T, tier.size / 2, tier.size / 2, seg, true);
    }
    return solid.translate([center.x, center.z, 0]);
  };

  const lowerProbe = makeProbe(lowerTier, lowerCenter);
  const upperProbe = makeProbe(upperTier, upperCenter);
  const contact3d = lowerProbe.intersect(upperProbe);

  const result = {
    area: 0,
    polygon: [],
    centroid: { x: (lowerCenter.x + upperCenter.x) / 2, z: (lowerCenter.z + upperCenter.z) / 2 },
    bbox: null,
    ok: false,
  };

  try {
    if (!contact3d.isEmpty() && contact3d.volume() > 1e-8) {
      result.area = contact3d.volume() / T;
      const bb = contact3d.boundingBox();
      result.bbox = {
        minX: bb.min[0], maxX: bb.max[0], minZ: bb.min[1], maxZ: bb.max[1],
      };
      // 在探针中面(z=0)切出接触轮廓，用于 3D 高亮与结构图绘制
      const section = contact3d.slice(0);
      if (!section.isEmpty()) {
        const contours = section.toPolygons();
        let best = null;
        let bestArea = -1;
        for (const c of contours) {
          const poly = c.map(([x, y]) => ({ x: round2(x), z: round2(y) }));
          const a = contourArea(poly);
          if (a > bestArea) {
            bestArea = a;
            best = poly;
          }
        }
        if (best && best.length >= 3) {
          result.polygon = best;
          result.centroid = polygonCentroid(best);
          result.ok = true;
        }
        section.delete?.();
      }
    }
  } finally {
    contact3d.delete?.();
    lowerProbe.delete?.();
    upperProbe.delete?.();
  }
  return result;
}

function buildPillarSpecs(design, i, centers, contactCentroid) {
  const tiers = design.tiers;
  const lower = tiers[i];
  const upper = tiers[i + 1];
  const cl = centers[i];
  const mode = design.pillarMode?.[i] ?? 'auto';
  const count = mode === 'auto' ? autoPillarCount(upper) : Number(mode) || 2;
  // 节圆上限：居中对齐时柱圆盘（含半径与边距）必须落在上层投影内，
  // 防止“下层变大、柱圈跟着外扩而顶到更小的上层边缘”的误排布；
  // 错位造成的越界仍由下方逐根校验以红点暴露。
  const fpUpperCentered = footprintOf(upper, centers[i + 1]);
  const upperSafe = fpUpperCentered.kind === 'circle' ? fpUpperCentered.r : Math.min(fpUpperCentered.hx, fpUpperCentered.hz);
  const pitchCap = Math.max(1.2, upperSafe - (design.pillarRadius || PILLAR_RADIUS) - 0.35);
  const slots = pillarSlots(count, lower, pitchCap);

  const pillars = slots.map((s, k) => ({
    id: `if${i}-ring-${k}`,
    kind: 'ring',
    label: `${i + 1}-${k + 1}`,
    role: '承重柱',
    r: design.pillarRadius || PILLAR_RADIUS,
    x: round2(cl.x + s.lx),
    z: round2(cl.z + s.lz),
    slotAngle: s.slotAngle,
  }));

  if (design.centerPillars?.[i]) {
    pillars.push({
      id: `if${i}-center`,
      kind: 'center',
      label: `${i + 1}-中`,
      role: '中柱',
      r: CENTER_PILLAR_RADIUS,
      // 中柱落在布尔接触区的形心（同时处于上下两层投影内）
      x: round2(contactCentroid.x),
      z: round2(contactCentroid.z),
      slotAngle: null,
    });
  }

  // 逐根判断柱顶是否从上层边缘露出（柱圆盘与上层边界的关系），
  // 同时检查是否落在下层之外（理论上自动排布不会，兜底校验）。
  const fpUpper = footprintOf(upper, centers[i + 1]);
  const fpLower = footprintOf(lower, cl);
  for (const p of pillars) {
    p.edgeUpper = round2(signedEdgeDist(fpUpper, p.x, p.z));
    p.edgeLower = round2(signedEdgeDist(fpLower, p.x, p.z));
    p.exposedUpper = p.edgeUpper < p.r - 0.01;
    p.exposedLower = p.edgeLower < p.r - 0.01;
  }
  return { count, mode, pillars };
}

export function computeAnalysis(design, Manifold) {
  const centers = tierCenters(design.tiers);
  const vertical = tierVertical(design.tiers);
  const d0 = design.tiers[0].size;
  const ratio = round2(vertical.stackHeight / d0);
  const ratioInfo = ratioStatus(ratio);
  const board = boardDimensions(design);

  const interfaces = [];
  const risks = [];
  let redTotal = 0;
  let overhangMax = 0;

  for (let i = 0; i < design.tiers.length - 1; i++) {
    const lowerTier = design.tiers[i];
    const upperTier = design.tiers[i + 1];
    const lowerCenter = centers[i];
    const upperCenter = centers[i + 1];

    const contact = contactThroughBoolean(
      Manifold, lowerTier, upperTier, lowerCenter, upperCenter,
    );

    const lowerArea = footprintArea(lowerTier);
    const upperArea = footprintArea(upperTier);
    const overhangRatio = Math.max(0, Math.min(1, 1 - contact.area / upperArea));
    const overhangPct = Math.round(overhangRatio * 100);
    overhangMax = Math.max(overhangMax, overhangRatio);

    const { count, mode, pillars } = buildPillarSpecs(design, i, centers, contact.centroid);
    const redPillars = pillars.filter((p) => p.exposedUpper);
    const lowerOut = pillars.filter((p) => p.exposedLower);
    redTotal += redPillars.length;

    const centerAdded = !!design.centerPillars?.[i];
    const suggestCenter = overhangRatio > OVERHANG_LIMIT && !centerAdded;

    const warnings = [];
    if (redPillars.length > 0) {
      const names = redPillars.map((p) => p.label).join('、');
      warnings.push({
        level: 'danger',
        text: `${redPillars.length} 根柱顶从${upperTier.name}边缘露出（柱号 ${names}），已在柱顶标红点`,
      });
    }
    if (lowerOut.length > 0) {
      warnings.push({
        level: 'danger',
        text: `${lowerOut.length} 根柱超出${lowerTier.name}台面，柱位排布无效`,
      });
    }
    if (overhangRatio > OVERHANG_LIMIT) {
      warnings.push({
        level: 'warn',
        text: `${upperTier.name}相对${lowerTier.name}悬空约 ${overhangPct}%，超过 ${Math.round(OVERHANG_LIMIT * 100)}% 阈值${centerAdded ? '（已加中柱，建议同时减小错位量）' : '，建议添加中柱'}`,
      });
    }
    if (contact.ok && contact.area < Math.max(4, upperArea * 0.08)) {
      warnings.push({ level: 'danger', text: '两层接触面积过小，实体接触面不足以稳定承重' });
    }
    if (centerAdded && !redPillars.length && overhangRatio <= OVERHANG_LIMIT) {
      warnings.push({ level: 'info', text: '中柱已布置在接触区形心，柱位校验通过' });
    }

    const iface = {
      index: i,
      key: `${i}`,
      label: `${lowerTier.name} → ${upperTier.name}`,
      lower: {
        id: lowerTier.id, name: lowerTier.name, shape: lowerTier.shape,
        size: lowerTier.size, height: lowerTier.height, color: lowerTier.color,
        center: lowerCenter, area: round2(lowerArea),
      },
      upper: {
        id: upperTier.id, name: upperTier.name, shape: upperTier.shape,
        size: upperTier.size, height: upperTier.height, color: upperTier.color,
        offsetDist: upperTier.offsetDist, offsetAngle: wrapAngle(upperTier.offsetAngle),
        center: upperCenter, area: round2(upperArea),
      },
      interfaceY: vertical.interfaceY[i],
      contactArea: round2(contact.area),
      contactPolygon: contact.polygon,
      contactCentroid: { x: round2(contact.centroid.x), z: round2(contact.centroid.z) },
      contactBBox: contact.bbox,
      overlapRatio: round2(1 - overhangRatio),
      overhangRatio: round2(overhangRatio),
      overhangPct,
      pillarMode: mode,
      pillarCount: count,
      pillars,
      redCount: redPillars.length,
      centerAdded,
      suggestCenter,
      warnings,
    };
    interfaces.push(iface);

    for (const w of warnings) risks.push({ ...w, interface: i, interfaceLabel: iface.label });
  }

  if (ratioInfo.level !== 'ok') {
    risks.push({
      level: ratioInfo.level === 'danger' ? 'danger' : 'warn',
      text: `${ratioInfo.label}：总高/底层直径 = ${ratio.toFixed(2)}。${ratioInfo.hint}`,
      interface: -1,
    });
  }
  if (overhangMax > OVERHANG_LIMIT && ratioInfo.level === 'ok') {
    risks.push({
      level: 'warn',
      text: `错位悬空最大 ${Math.round(overhangMax * 100)}%，运输与堆叠时需额外固定，建议加中柱并控制错位量`,
      interface: -1,
    });
  }
  risks.sort((a, b) => (a.level === b.level ? 0 : a.level === 'danger' ? -1 : 1));

  return {
    computedAt: Date.now(),
    manifold: true,
    centers,
    vertical,
    ratio,
    ratioInfo,
    board,
    interfaces,
    risks,
    redTotal,
    overhangMax: round2(overhangMax),
  };
}
