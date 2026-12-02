/**
 * 安全的表达式求值器(不用 eval),供跨字段校验使用。
 * 语法: && || ! == != >= <= > < + - * / % 括号 数字 字符串 true/false
 * 标识符: 字段 id 把点号换成下划线(如 q1_cover -> q1.cover)
 * 内置函数: isEmpty(x)
 */

type Token =
  | { kind: 'num'; value: number }
  | { kind: 'str'; value: string }
  | { kind: 'ident'; value: string }
  | { kind: 'op'; value: string };

const OPS = ['&&', '||', '==', '!=', '>=', '<=', '>', '<', '+', '-', '*', '/', '%', '!', '(', ')', ','];

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === "'" || ch === '"') {
      const end = src.indexOf(ch, i + 1);
      if (end < 0) throw new Error('未闭合的字符串字面量');
      tokens.push({ kind: 'str', value: src.slice(i + 1, end) });
      i = end + 1;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      tokens.push({ kind: 'num', value: parseFloat(src.slice(i, j)) });
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++;
      tokens.push({ kind: 'ident', value: src.slice(i, j) });
      i = j;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (OPS.includes(two)) { tokens.push({ kind: 'op', value: two }); i += 2; continue; }
    if (OPS.includes(ch)) { tokens.push({ kind: 'op', value: ch }); i++; continue; }
    throw new Error(`无法识别的字符: ${ch}`);
  }
  return tokens;
}

export function isEmptyValue(v: unknown): boolean {
  return v === undefined || v === null || v === '';
}

function compare(op: string, a: unknown, b: unknown): boolean {
  // 两边都能解析为数字则按数字比,否则按字符串比(ISO 日期字符串可直接比较)
  const na = typeof a === 'number' ? a : (typeof a === 'string' && a.trim() !== '' && !isNaN(Number(a)) ? Number(a) : NaN);
  const nb = typeof b === 'number' ? b : (typeof b === 'string' && b.trim() !== '' && !isNaN(Number(b)) ? Number(b) : NaN);
  const [x, y] = !isNaN(na) && !isNaN(nb) ? [na, nb] : [String(a ?? ''), String(b ?? '')];
  switch (op) {
    case '>': return x > y;
    case '<': return x < y;
    case '>=': return x >= y;
    case '<=': return x <= y;
    case '==': return x === y;
    case '!=': return x !== y;
    default: throw new Error(`未知比较符 ${op}`);
  }
}

class Parser {
  private pos = 0;
  constructor(private tokens: Token[], private resolve: (ident: string) => unknown) {}

  parse(): unknown {
    const v = this.parseOr();
    if (this.pos < this.tokens.length) throw new Error('表达式末尾有多余内容');
    return v;
  }

  private peek(): Token | undefined { return this.tokens[this.pos]; }
  private takeOp(...ops: string[]): string | null {
    const t = this.peek();
    if (t && t.kind === 'op' && ops.includes(t.value)) { this.pos++; return t.value; }
    return null;
  }

  private parseOr(): unknown {
    let l = this.parseAnd();
    while (this.takeOp('||')) { const r = this.parseAnd(); l = Boolean(l) || Boolean(r); }
    return l;
  }
  private parseAnd(): unknown {
    let l = this.parseNot();
    while (this.takeOp('&&')) { const r = this.parseNot(); l = Boolean(l) && Boolean(r); }
    return l;
  }
  private parseNot(): unknown {
    if (this.takeOp('!')) return !this.parseNot();
    return this.parseComparison();
  }
  private parseComparison(): unknown {
    const l = this.parseAdditive();
    const t = this.peek();
    if (t && t.kind === 'op' && ['==', '!=', '>=', '<=', '>', '<'].includes(t.value)) {
      this.pos++;
      return compare(t.value, l, this.parseAdditive());
    }
    return l;
  }
  private parseAdditive(): unknown {
    let l = this.parseMultiplicative() as number;
    let op: string | null;
    while ((op = this.takeOp('+', '-'))) {
      const r = this.parseMultiplicative() as number;
      l = op === '+' ? num(l) + num(r) : num(l) - num(r);
    }
    return l;
  }
  private parseMultiplicative(): unknown {
    let l = this.parseUnary() as number;
    let op: string | null;
    while ((op = this.takeOp('*', '/', '%'))) {
      const r = this.parseUnary() as number;
      l = op === '*' ? num(l) * num(r) : op === '/' ? num(l) / num(r) : num(l) % num(r);
    }
    return l;
  }
  private parseUnary(): unknown {
    if (this.takeOp('-')) return -num(this.parseUnary());
    return this.parsePrimary();
  }
  private parsePrimary(): unknown {
    const t = this.peek();
    if (!t) throw new Error('表达式意外结束');
    if (t.kind === 'num' || t.kind === 'str') { this.pos++; return t.value; }
    if (t.kind === 'ident') {
      this.pos++;
      if (t.value === 'true') return true;
      if (t.value === 'false') return false;
      if (t.value === 'isEmpty') {
        if (!this.takeOp('(')) throw new Error('isEmpty 后缺少括号');
        const arg = this.parseOr();
        if (!this.takeOp(')')) throw new Error('isEmpty 缺少右括号');
        return isEmptyValue(arg);
      }
      // 标识符 -> 字段 id: 下划线换回点号
      return this.resolve(t.value.replace(/_/g, '.'));
    }
    if (t.kind === 'op' && t.value === '(') {
      this.pos++;
      const v = this.parseOr();
      if (!this.takeOp(')')) throw new Error('缺少右括号');
      return v;
    }
    throw new Error(`意外的记号: ${JSON.stringify(t)}`);
  }
}

function num(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  return isNaN(n) ? 0 : n;
}

/** 求值表达式;resolve 负责把字段 id 映射为当前值。表达式非法时抛错。 */
export function evaluateExpr(expr: string, resolve: (fieldId: string) => unknown): unknown {
  return new Parser(tokenize(expr), resolve).parse();
}
