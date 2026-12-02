// 扫描错位量 -> 悬空比例/红点，用于标定阈值与交互默认值
import ModuleFactory from 'manifold-3d';
import { createDesign } from '../src/lib/model.js';
import { computeAnalysis } from '../src/lib/analysis-core.js';

const mod = await ModuleFactory();
mod.setup();
const Manifold = mod.Manifold;

function sweep(label, mutate) {
  const d = createDesign({ guests: 20 }); // D0=24, mid=17.3(2柱), top=12.5
  mutate(d);
  console.log(`\n## ${label}  D0=${d.tiers[0].size} mid=${d.tiers[1].size} box=${d.tiers[0].shape}`);
  for (const dist of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    d.tiers[1].offsetDist = dist;
    d.tiers[1].offsetAngle = 0;
    const a = computeAnalysis(d, Manifold);
    const i0 = a.interfaces[0];
    console.log(
      `d=${String(dist).padStart(2)}  overhang=${String(i0.overhangPct).padStart(3)}%  contact=${String(i0.contactArea).padStart(7)}  red=${i0.redCount}  n=${i0.pillarCount}`,
    );
  }
}

sweep('默认圆柱配比 24/17.3', () => {});
sweep('中层加大到 22（接近底层）', (d) => { d.tiers[1].size = 22; });
sweep('中层方体 17.3', (d) => { d.tiers[1].shape = 'box'; });

// 环形拖动场景：初始 dist 被手势置为 2.2，连续转角度，看红点
const d = createDesign({ guests: 20 });
d.tiers[1].offsetDist = 2.2;
console.log('\n## 环拖 dist=2.2 旋转角度扫描（中层17.3, 2柱槽位 0/180）');
for (const ang of [0, 30, 60, 90, 120, 150, 180, 210, 270, 330]) {
  d.tiers[1].offsetAngle = ang;
  const a = computeAnalysis(d, Manifold);
  const i0 = a.interfaces[0];
  console.log(`ang=${String(ang).padStart(3)} red=${i0.redCount} overhang=${i0.overhangPct}%`);
}
process.exit(0);
