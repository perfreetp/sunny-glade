// 端到端验证分析核心（不经过浏览器/Vite 的 ?url 加载器）。
import ModuleFactory from 'manifold-3d';
import { createDesign } from '../src/lib/model.js';
import { computeAnalysis } from '../src/lib/analysis-core.js';

const mod = await ModuleFactory();
mod.setup();
const Manifold = mod.Manifold;

function show(title, design) {
  const a = computeAnalysis(design, Manifold);
  console.log('\n=== ' + title + ' ===');
  console.log('H=', a.vertical.stackHeight, 'D0=', design.tiers[0].size, 'ratio=', a.ratio, a.ratioInfo.level);
  console.log('board=', JSON.stringify(a.board));
  for (const it of a.interfaces) {
    console.log(`接口${it.index} ${it.label}: contactArea=${it.contactArea} upperArea=${it.upper.area} overhang=${it.overhangPct}% polyPts=${it.contactPolygon.length} centroid=(${it.contactCentroid.x},${it.contactCentroid.z})`);
    console.log(`  pillars n=${it.pillarCount} mode=${it.pillarMode} red=${it.redCount} suggestCenter=${it.suggestCenter} centerAdded=${it.centerAdded}`);
    for (const p of it.pillars) {
      console.log(`   ${p.label} ${p.role} at (${p.x},${p.z}) r=${p.r} edgeU=${p.edgeUpper} edgeL=${p.edgeLower} expU=${p.exposedUpper} expL=${p.exposedLower}`);
    }
    for (const w of it.warnings) console.log(`  [${w.level}] ${w.text}`);
  }
  console.log('risks:', a.risks.map((r) => `[${r.level}]${r.text.slice(0, 40)}`).join(' | '));
  return a;
}

// 1) 默认新建（24人 -> 底层24，三层居中）
const d1 = createDesign({ guests: 24 });
show('默认 24 人三层居中', d1);

// 2) 把中层直径拖到 21 -> 接口①柱数 2->3；中层加大后接口②节圆变化
const d2 = createDesign({ guests: 24 });
d2.tiers[1].size = 21;
show('中层直径 17.3 -> 21（柱应 2->3）', d2);

// 3) 中层错位 7cm 朝 +X，且中层 21 -> 应有红点/悬空预警
const d3 = createDesign({ guests: 24 });
d3.tiers[1].size = 21;
d3.tiers[1].offsetDist = 7;
d3.tiers[1].offsetAngle = 0;
const a3 = show('中层错位 7cm @0°', d3);

// 4) 同样错位但角度 90°（朝 +Z）
const d4 = createDesign({ guests: 24 });
d4.tiers[1].size = 21;
d4.tiers[1].offsetDist = 7;
d4.tiers[1].offsetAngle = 90;
show('中层错位 7cm @90°', d4);

// 5) 方体层 + 添加中柱
const d5 = createDesign({ guests: 40, shape: 'box' });
d5.tiers[1].offsetDist = 8;
d5.tiers[1].offsetAngle = 45;
d5.centerPillars[0] = true;
show('全方体 + 大错位 + 中柱', d5);

// 6) 极端高瘦
const d6 = createDesign({ guests: 10 });
d6.tiers[0].size = 16;
d6.tiers.forEach((t) => (t.height = 18));
show('三层各高18 / 底径16（运输风险）', d6);

console.log('\nANALYSIS TEST DONE');
process.exit(0);
