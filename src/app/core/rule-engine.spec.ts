import { describe, expect, it } from 'vitest';
import { compileRules, evaluateAll, reevaluateFrom } from './rule-engine';
import { VisibilityRule } from '../models/schema.model';

/** 三层串联链: type -> hasTree -> dbh -> sublayerDetail */
const chainRules: VisibilityRule[] = [
  { target: 'hasTree', when: [{ field: 'type', op: 'eq', value: '森林' }] },
  { target: 'dbh', when: [{ field: 'hasTree', op: 'eq', value: true }] },
  { target: 'sublayers', when: [{ field: 'hasTree', op: 'eq', value: true }] },
  { target: 'sublayerDetail', when: [{ field: 'sublayers', op: 'gt', value: 1 }] },
];

describe('rule-engine 三层串联', () => {
  const compiled = compileRules(chainRules);

  it('拓扑排序: 上层规则排在前', () => {
    const orderTargets = compiled.order.map(i => compiled.rules[i].target);
    expect(orderTargets.indexOf('hasTree')).toBeLessThan(orderTargets.indexOf('dbh'));
    expect(orderTargets.indexOf('sublayers')).toBeLessThan(orderTargets.indexOf('sublayerDetail'));
  });

  it('选森林 -> 乔木层亮出; 亚层数>1 -> 明细亮出', () => {
    const vis = evaluateAll(compiled, { type: '森林', hasTree: true, sublayers: 2 });
    expect(vis['hasTree']).toBe(true);
    expect(vis['dbh']).toBe(true);
    expect(vis['sublayerDetail']).toBe(true);
  });

  it('上层改无植被 -> 三层全部连带隐藏', () => {
    const vis = evaluateAll(compiled, { type: '无植被', hasTree: true, sublayers: 2 });
    expect(vis['hasTree']).toBe(false);
    expect(vis['dbh']).toBe(false);
    expect(vis['sublayers']).toBe(false);
    expect(vis['sublayerDetail']).toBe(false);
  });

  it('增量求值: 改上层沿链传播', () => {
    const values: Record<string, unknown> = { type: '森林', hasTree: true, sublayers: 2 };
    const vis = evaluateAll(compiled, values);
    expect(vis['sublayerDetail']).toBe(true);

    values['type'] = '草原';
    const changed = reevaluateFrom(compiled, values, vis, 'type');
    expect(changed).toBe(true);
    expect(vis['hasTree']).toBe(false);
    expect(vis['dbh']).toBe(false);
    expect(vis['sublayerDetail']).toBe(false);
  });

  it('增量求值: 改无关字段不触发可见性变化', () => {
    const values: Record<string, unknown> = { type: '森林', hasTree: true, sublayers: 2 };
    const vis = evaluateAll(compiled, values);
    expect(reevaluateFrom(compiled, values, vis, 'unrelated')).toBe(false);
  });

  it('亚层数从 2 改 1 -> 只隐藏明细,胸径保持显示', () => {
    const values: Record<string, unknown> = { type: '森林', hasTree: true, sublayers: 2 };
    const vis = evaluateAll(compiled, values);
    values['sublayers'] = 1;
    reevaluateFrom(compiled, values, vis, 'sublayers');
    expect(vis['dbh']).toBe(true);
    expect(vis['sublayerDetail']).toBe(false);
  });
});

describe('rule-engine 组合条件', () => {
  it('neq: 无植被时隐藏物种清单', () => {
    const rules: VisibilityRule[] = [
      { target: 'speciesList', when: [{ field: 'type', op: 'neq', value: '无植被' }] },
    ];
    const c = compileRules(rules);
    expect(evaluateAll(c, { type: '草原' })['speciesList']).toBe(true);
    expect(evaluateAll(c, { type: '无植被' })['speciesList']).toBe(false);
  });

  it('in 与 any 组合', () => {
    const rules: VisibilityRule[] = [
      { target: 'x', when: [{ field: 'a', op: 'in', value: ['森林', '灌丛'] }] },
      { target: 'y', combinator: 'any', when: [{ field: 'a', op: 'eq', value: '森林' }, { field: 'b', op: 'truthy' }] },
    ];
    const c = compileRules(rules);
    const vis = evaluateAll(c, { a: '灌丛', b: false });
    expect(vis['x']).toBe(true);
    expect(vis['y']).toBe(false);
  });
});
