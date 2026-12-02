import { RuleCondition, VisibilityRule } from '../models/schema.model';

/**
 * 显隐规则引擎。
 * - 编译期: 建依赖图(规则 A 的 target 是规则 B 的条件字段 => A 在 B 前求值),拓扑排序,
 *   支持任意层数的规则串联(改上层连带算出下层)。
 * - 运行期: 按变化字段做工作列表式增量求值,只重算受影响的子图,字段过百也不卡。
 * - 隐藏字段在下游条件里的有效值视为 undefined(隐藏即"不适用")。
 */

export interface CompiledRules {
  rules: VisibilityRule[];
  /** 拓扑序(下标序列) */
  order: number[];
  /** 条件字段 -> 依赖它的规则下标 */
  byCondition: Map<string, number[]>;
}

export function compileRules(rules: VisibilityRule[]): CompiledRules {
  const byTarget = new Map<string, number[]>();
  rules.forEach((r, i) => {
    const list = byTarget.get(r.target) ?? [];
    list.push(i);
    byTarget.set(r.target, list);
  });

  // 拓扑排序(Kahn): 边 i -> j 表示规则 i 的 target 是规则 j 的条件
  const indeg = new Array(rules.length).fill(0);
  const adj: number[][] = rules.map(() => []);
  rules.forEach((r, j) => {
    for (const c of r.when) {
      for (const i of byTarget.get(c.field) ?? []) {
        if (i !== j) { adj[i].push(j); indeg[j]++; }
      }
    }
  });
  const queue: number[] = [];
  indeg.forEach((d, i) => { if (d === 0) queue.push(i); });
  const order: number[] = [];
  while (queue.length) {
    const i = queue.shift()!;
    order.push(i);
    for (const j of adj[i]) { if (--indeg[j] === 0) queue.push(j); }
  }
  // 有环(模板写错)时把剩余规则按声明顺序追加,保证每条规则至少求值一次
  rules.forEach((_, i) => { if (!order.includes(i)) order.push(i); });

  const byCondition = new Map<string, number[]>();
  rules.forEach((r, i) => {
    for (const c of r.when) {
      const list = byCondition.get(c.field) ?? [];
      if (!list.includes(i)) list.push(i);
      byCondition.set(c.field, list);
    }
  });

  return { rules, order, byCondition };
}

function testCondition(c: RuleCondition, effective: (fieldId: string) => unknown): boolean {
  const v = effective(c.field);
  switch (c.op) {
    case 'eq': return v === c.value;
    case 'neq': return v !== c.value;
    case 'in': return Array.isArray(c.value) && c.value.includes(v);
    case 'gt': return typeof v === 'number' && v > (c.value as number);
    case 'lt': return typeof v === 'number' && v < (c.value as number);
    case 'gte': return typeof v === 'number' && v >= (c.value as number);
    case 'lte': return typeof v === 'number' && v <= (c.value as number);
    case 'truthy': return Boolean(v);
    case 'falsy': return !v;
    default: return false;
  }
}

function evalRule(rule: VisibilityRule, effective: (fieldId: string) => unknown): boolean {
  const results = rule.when.map(c => testCondition(c, effective));
  return (rule.combinator ?? 'all') === 'all' ? results.every(Boolean) : results.some(Boolean);
}

/** 全量求值(模板加载/草稿恢复时),返回 字段id -> 是否可见 */
export function evaluateAll(
  compiled: CompiledRules,
  values: Record<string, unknown>,
): Record<string, boolean> {
  const visibility: Record<string, boolean> = {};
  const effective = (id: string) => (visibility[id] === false ? undefined : values[id]);
  for (const i of compiled.order) {
    const rule = compiled.rules[i];
    visibility[rule.target] = evalRule(rule, effective);
  }
  return visibility;
}

/**
 * 增量求值: 从 changedField 出发,只重算依赖它的规则;
 * 某规则结果变化时,把其 target 作为新的变化源继续传播(处理多级串联)。
 * 直接修改传入的 visibility,返回是否有可见性变化。
 */
export function reevaluateFrom(
  compiled: CompiledRules,
  values: Record<string, unknown>,
  visibility: Record<string, boolean>,
  changedField: string,
): boolean {
  const effective = (id: string) => (visibility[id] === false ? undefined : values[id]);
  let anyChanged = false;
  const queue = [changedField];
  const seen = new Set<number>();
  while (queue.length) {
    const field = queue.shift()!;
    for (const i of compiled.byCondition.get(field) ?? []) {
      if (seen.has(i)) continue;
      seen.add(i);
      const rule = compiled.rules[i];
      const next = evalRule(rule, effective);
      if (visibility[rule.target] !== next) {
        visibility[rule.target] = next;
        anyChanged = true;
        queue.push(rule.target);
      }
    }
  }
  return anyChanged;
}
