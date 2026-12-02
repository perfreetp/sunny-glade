/**
 * 约束引擎与合并规则的 Node 直跑测试(无框架)
 * 运行:node tests/engine.test.js
 */
import assert from 'node:assert/strict';
import { constrainTapestry, analyzeRelations, humanHitsText, rectsOverlap } from '../src/lib/geometry.js';
import { nearestLoomWidth, MAX_LOOM_WIDTH, LOOM_WIDTHS } from '../src/lib/constants.js';

let pass = 0;
const test = (name, fn) => {
  fn();
  pass++;
  console.log(`  ✓ ${name}`);
};

const wall = { w: 5.2, h: 3.0 };
const base = { x: 0.9, bottom: 1.05, w: 2.4, h: 1.5 };

console.log('— 幅宽约束 —');
test('宽度超过 3.5m 贴边停住', () => {
  const r = constrainTapestry(base, { w: 4.2 }, wall);
  assert.equal(r.values.w, MAX_LOOM_WIDTH);
  assert.ok(r.warnings.length > 0);
});
test('宽度靠近 2.8 整幅时软吸附', () => {
  const r = constrainTapestry(base, { w: 2.82 }, wall);
  assert.equal(r.values.w, 2.8);
  assert.equal(r.hints.nearestSpec, 2.8);
});
test('宽度处于空档时保留原值,只提示最近规格', () => {
  const r = constrainTapestry(base, { w: 2.55 }, wall);
  assert.equal(r.values.w, 2.55);
  assert.equal(r.hints.nearestSpec, 2.8);
});
test('拖高度边不改写宽度', () => {
  const r = constrainTapestry(base, { h: 1.8 }, wall);
  assert.equal(r.values.w, 2.4);
  assert.equal(r.values.h, 1.8);
});
test('最小尺寸 0.3m 兜底', () => {
  const r = constrainTapestry(base, { w: 0.05, h: 0.05 }, wall);
  assert.equal(r.values.w, 0.3);
  assert.equal(r.values.h, 0.3);
});

console.log('— 离地高度与留边 —');
test('悬挂高度夹住不出墙顶', () => {
  const r = constrainTapestry(base, { bottom: 2.9 }, wall);
  assert.equal(r.values.bottom, wall.h - base.h);
});
test('左右位置夹住不出墙', () => {
  const r = constrainTapestry(base, { x: 4.9 }, wall);
  assert.equal(r.values.x, +(wall.w - base.w).toFixed(3));
});
test('留边计算正确', () => {
  const r = constrainTapestry(base, { x: 1.0 }, wall);
  assert.equal(r.margins.left, 1.0);
  assert.equal(r.margins.right, +(wall.w - 1.0 - base.w).toFixed(3));
});
test('贴边提示', () => {
  const r = constrainTapestry(base, { x: 0 }, wall);
  assert.equal(r.hints.atLeft, true);
});

console.log('— 整幅规格 —');
test('nearestLoomWidth 三档判定', () => {
  assert.equal(nearestLoomWidth(2.7), 2.8);
  assert.equal(nearestLoomWidth(3.0), 3.0);
  assert.equal(nearestLoomWidth(3.4), 3.5);
  assert.deepEqual(LOOM_WIDTHS, [2.8, 3.0, 3.5]);
});

console.log('— 关系分析 —');
const tap = { x: 1.0, bottom: 1.0, w: 2.0, h: 1.2 };
test('家具与挂毯投影重叠 → behind/cross', () => {
  // 灯底 0.85、灯顶 1.30,越过挂毯底边 1.0 → cross
  const refs = [{ id: 'a', type: 'lamp', name: '床头灯', x: 1.2, bottom: 0.85, w: 0.35, h: 0.45 }];
  const out = analyzeRelations(tap, refs);
  assert.equal(out[0].overlap, true);
  assert.ok(['behind', 'cross'].includes(out[0].relation));
  assert.equal(rectsOverlap(tap, out[0].box), true);
});
test('床头灯在挂毯下方不接触 → free/below', () => {
  const refs = [{ id: 'a2', type: 'lamp', name: '床头灯', x: 1.2, bottom: 0.55, w: 0.35, h: 0.45 }];
  const out = analyzeRelations(tap, refs);
  assert.equal(out[0].overlap, false);
});
test('完全分离的家具 → free', () => {
  const refs = [{ id: 'b', type: 'cabinet', name: '边柜', x: 4.2, bottom: 0, w: 1.0, h: 0.85 }];
  const out = analyzeRelations(tap, refs);
  assert.equal(out[0].overlap, false);
});

console.log('— 人形避让文字带 —');
test('人形压入挂毯顶部文字带 → 命中', () => {
  const human = { type: 'human', x: 1.1, bottom: 1.0, w: 0.5, h: 1.75 };
  // 人形头顶 2.75,挂毯顶 2.2,顶部文字带下沿 1.92 → 相交
  assert.equal(humanHitsText(human, tap), true);
});
test('人形完全在挂毯水平范围外 → 不命中', () => {
  const human = { type: 'human', x: 3.6, bottom: 0, w: 0.5, h: 1.75 };
  assert.equal(humanHitsText(human, tap), false);
});
test('人形从下方贴近但不进色卡带(挂毯底 1.0) → 不命中', () => {
  const human = { type: 'human', x: 1.1, bottom: 0, w: 0.5, h: 0.9 };
  assert.equal(humanHitsText(human, tap), false);
});

console.log(`\n全部通过:${pass} 项`);
