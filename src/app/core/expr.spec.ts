import { describe, expect, it } from 'vitest';
import { evaluateExpr, isEmptyValue } from './expr';

const resolve = (values: Record<string, unknown>) => (id: string) => values[id];

describe('evaluateExpr', () => {
  it('数值比较与加法', () => {
    const r = resolve({ 'q1.cover': 75, 'q1.bareCover': 20 });
    expect(evaluateExpr('q1_cover + q1_bareCover <= 100', r)).toBe(true);
    expect(evaluateExpr('q1_cover + q1_bareCover > 100', r)).toBe(false);
  });

  it('超过 100 时判负', () => {
    const r = resolve({ 'q1.cover': 88, 'q1.bareCover': 25 });
    expect(evaluateExpr('q1_cover + q1_bareCover <= 100', r)).toBe(false);
  });

  it('ISO 日期字符串按字典序比较', () => {
    const r = resolve({ 'basic.recordDate': '2026-06-05', 'basic.establishDate': '2026-06-10' });
    expect(evaluateExpr('basic_recordDate >= basic_establishDate', r)).toBe(false);
    expect(evaluateExpr('basic_recordDate <= basic_establishDate', r)).toBe(true);
  });

  it('isEmpty 处理 undefined 与空串', () => {
    const r = resolve({ a: undefined, b: '' });
    expect(evaluateExpr('isEmpty(a)', r)).toBe(true);
    expect(evaluateExpr('isEmpty(b)', r)).toBe(true);
    expect(evaluateExpr('isEmpty(a) || isEmpty(b) || a > 1', r)).toBe(true);
  });

  it('逻辑组合与括号', () => {
    const r = resolve({ x: 5 });
    expect(evaluateExpr('x >= 0 && x <= 100', r)).toBe(true);
    expect(evaluateExpr('!(x > 3)', r)).toBe(false);
    expect(evaluateExpr('(x + 1) * 2 == 12', r)).toBe(true);
  });

  it('isEmptyValue', () => {
    expect(isEmptyValue(undefined)).toBe(true);
    expect(isEmptyValue('')).toBe(true);
    expect(isEmptyValue(0)).toBe(false);
  });
});
