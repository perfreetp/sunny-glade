import { Injectable, WritableSignal, computed, signal } from '@angular/core';
import {
  DraftData, DraftFocus, FieldSchema, FormTemplate, HistoricalEntry,
} from '../models/schema.model';
import { CompiledRules, compileRules, evaluateAll, reevaluateFrom } from './rule-engine';
import { evaluateExpr, isEmptyValue } from './expr';
import { DraftService } from './draft.service';
import { migrateDraft } from './migration';

export interface FieldError {
  fieldId: string;
  label: string;
  message: string;
}

export type SaveStatus = 'idle' | 'pending' | 'saved';

const AUTOSAVE_DELAY = 1500; // 输入停顿 1.5 秒自动存草稿

/**
 * 表单状态中枢。
 * 性能设计: 每个字段一个独立 signal,输入只触发该字段与受影响规则的更新,
 * 不做全表单脏检查;可见性/校验按依赖增量重算。
 */
@Injectable({ providedIn: 'root' })
export class FormStateService {
  readonly template = signal<FormTemplate | null>(null);
  readonly visibility = signal<Record<string, boolean>>({});
  readonly collapsed = signal<Record<string, boolean>>({});
  readonly errors = signal<Record<string, string[]>>({});
  readonly historical = signal<HistoricalEntry[]>([]);
  readonly newRequired = signal<FieldSchema[]>([]);
  readonly saveStatus = signal<SaveStatus>('idle');
  readonly lastSavedAt = signal<Date | null>(null);
  /** 恢复草稿后需要复位的焦点/滚动,由视图层消费 */
  readonly pendingRestore = signal<{ focus?: DraftFocus; scrollY?: number } | null>(null);

  readonly errorList = computed<FieldError[]>(() => {
    const t = this.template();
    const errs = this.errors();
    if (!t) return [];
    const labels = new Map(t.groups.flatMap(g => g.fields.map(f => [f.id, f.label] as const)));
    return Object.entries(errs).flatMap(([fieldId, messages]) =>
      messages.map(message => ({ fieldId, label: labels.get(fieldId) ?? fieldId, message })));
  });

  private valueSignals = new Map<string, WritableSignal<unknown>>();
  private compiled: CompiledRules = { rules: [], order: [], byCondition: new Map() };
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  /** 焦点与滚动位置(非响应式,随下次草稿一起落盘) */
  focusInfo: DraftFocus | null = null;
  scrollY = 0;
  activeGroup: string | null = null;

  constructor(private drafts: DraftService) {
    addEventListener('beforeunload', () => this.flushSave());
  }

  /* ---------- 值访问 ---------- */

  valueSignal(id: string): WritableSignal<unknown> {
    let s = this.valueSignals.get(id);
    if (!s) {
      s = signal<unknown>(undefined);
      this.valueSignals.set(id, s);
    }
    return s;
  }

  getValue(id: string): unknown {
    return this.valueSignal(id)();
  }

  private allValues(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [id, s] of this.valueSignals) out[id] = s();
    return out;
  }

  setValue(id: string, value: unknown): void {
    this.valueSignal(id).set(value);
    // 增量重算可见性,有变化才触发信号更新
    const vis = { ...this.visibility() };
    if (reevaluateFrom(this.compiled, this.allValues(), vis, id)) {
      this.visibility.set(vis);
    }
    this.validateAffected(id);
    this.scheduleSave();
  }

  /* ---------- 模板加载与草稿恢复 ---------- */

  async loadTemplate(url: string): Promise<void> {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`模板加载失败: ${url}`);
    const template = (await res.json()) as FormTemplate;
    this.flushSave();
    this.template.set(template);
    this.compiled = compileRules(template.rules ?? []);
    this.resetValues();
    this.historical.set([]);
    this.newRequired.set([]);
    this.errors.set({});
    const collapsed: Record<string, boolean> = {};
    template.groups.forEach(g => (collapsed[g.id] = g.collapsed ?? false));
    this.collapsed.set(collapsed);
    this.visibility.set(evaluateAll(this.compiled, {}));

    // 有本地草稿则原样恢复(版本不一致走迁移)
    const draft = this.drafts.load(template.id);
    if (draft) await this.applyDraft(draft);
    else this.validateAll();
  }

  /** 应用一份草稿(本地自动恢复的或手工载入的历史草稿) */
  async applyDraft(draft: DraftData): Promise<void> {
    const template = this.template();
    if (!template || draft.templateId !== template.id) return;

    let values = draft.values;
    if (draft.templateVersion !== template.version) {
      // 模板已升级: 拉取旧版模板取被删字段的标签,然后按字段 id 迁移
      const oldTemplate = await this.fetchTemplateVersion(draft.templateVersion);
      const result = migrateDraft(draft, oldTemplate, template);
      values = result.values;
      this.historical.set(result.historical);
      this.newRequired.set(result.newRequired);
    }

    for (const [id, v] of Object.entries(values)) this.valueSignal(id).set(v);
    const collapsed: Record<string, boolean> = {};
    template.groups.forEach(g => (collapsed[g.id] = g.collapsed ?? false));
    draft.collapsedGroups?.forEach(id => (collapsed[id] = true));
    // 恢复时展开"活动分组",让用户回到离开时的位置
    if (draft.activeGroup) collapsed[draft.activeGroup] = false;
    this.collapsed.set(collapsed);
    this.activeGroup = draft.activeGroup ?? null;
    this.visibility.set(evaluateAll(this.compiled, this.allValues()));
    this.validateAll();
    this.pendingRestore.set({ focus: draft.focus, scrollY: draft.scrollY });
    this.saveStatus.set('saved');
    this.lastSavedAt.set(new Date(draft.savedAt));
  }

  private async fetchTemplateVersion(version: number): Promise<FormTemplate | null> {
    try {
      const res = await fetch(`assets/template-v${version}.json`);
      return res.ok ? ((await res.json()) as FormTemplate) : null;
    } catch {
      return null;
    }
  }

  clearDraftAndReset(): void {
    const t = this.template();
    if (!t) return;
    this.drafts.clear(t.id);
    this.resetValues();
    this.historical.set([]);
    this.newRequired.set([]);
    this.errors.set({});
    this.visibility.set(evaluateAll(this.compiled, {}));
    this.saveStatus.set('idle');
    this.lastSavedAt.set(null);
    const collapsed: Record<string, boolean> = {};
    t.groups.forEach(g => (collapsed[g.id] = g.collapsed ?? false));
    this.collapsed.set(collapsed);
  }

  /**
   * 清空所有字段值但不销毁 signal 实例:
   * 组件的 computed 已订阅了这些 signal,销毁实例会导致存活组件订阅失效。
   */
  private resetValues(): void {
    for (const s of this.valueSignals.values()) s.set(undefined);
  }

  /* ---------- 分组折叠 ---------- */

  toggleGroup(groupId: string): void {
    const next = !this.collapsed()[groupId];
    this.collapsed.update(c => ({ ...c, [groupId]: next }));
    if (!next) this.activeGroup = groupId;
    this.scheduleSave();
  }

  /* ---------- 校验 ---------- */

  /** 全量校验(恢复草稿、点"校验"按钮时) */
  validateAll(): void {
    const t = this.template();
    if (!t) return;
    const errors: Record<string, string[]> = {};
    const values = this.allValues();
    const vis = this.visibility();

    for (const g of t.groups) {
      for (const f of g.fields) {
        if (vis[f.id] === false) continue; // 隐藏字段不校验
        this.checkFieldConstraints(f, values[f.id], errors);
      }
    }
    this.runCrossValidations(t, values, vis, errors);
    this.errors.set(errors);
  }

  /** 增量校验: 只重算与变化字段相关的部分,其余保留 */
  private validateAffected(changedField: string): void {
    const t = this.template();
    if (!t) return;
    const errors = { ...this.errors() };
    const values = this.allValues();
    const vis = this.visibility();

    // 重算变化字段自身的约束
    delete errors[changedField];
    const field = t.groups.flatMap(g => g.fields).find(f => f.id === changedField);
    if (field && vis[changedField] !== false) {
      this.checkFieldConstraints(field, values[changedField], errors);
    }
    // 涉及该字段的跨字段校验全部重算(其结果可能挂在别的字段上);
    // 被牵连字段的自身约束也一并重算,避免误删
    const related = (t.validations ?? []).filter(v => v.fields.includes(changedField));
    if (related.length) {
      const allFields = t.groups.flatMap(g => g.fields);
      const involved = new Set(related.flatMap(cv => cv.fields));
      for (const fid of involved) {
        delete errors[fid];
        const f = allFields.find(x => x.id === fid);
        if (f && vis[fid] !== false) this.checkFieldConstraints(f, values[fid], errors);
      }
      this.runCrossValidations(t, values, vis, errors, cv => related.includes(cv));
    }
    this.errors.set(errors);
  }

  private checkFieldConstraints(f: FieldSchema, v: unknown, errors: Record<string, string[]>): void {
    if (f.required && isEmptyValue(v)) this.pushError(errors, f.id, `${f.label} 为必填项`);
    if (typeof v === 'number') {
      if (f.min !== undefined && v < f.min) this.pushError(errors, f.id, `${f.label} 不能小于 ${f.min}`);
      if (f.max !== undefined && v > f.max) this.pushError(errors, f.id, `${f.label} 不能大于 ${f.max}`);
    }
  }

  private runCrossValidations(
    t: FormTemplate,
    values: Record<string, unknown>,
    vis: Record<string, boolean>,
    errors: Record<string, string[]>,
    filter?: (cv: NonNullable<FormTemplate['validations']>[number]) => boolean,
  ): void {
    for (const cv of t.validations ?? []) {
      if (filter && !filter(cv)) continue;
      // 涉及字段任一被隐藏则跳过(隐藏即不适用)
      if (cv.fields.some(fid => vis[fid] === false)) continue;
      let ok = true;
      try {
        ok = Boolean(evaluateExpr(cv.expr, id => values[id]));
      } catch (e) {
        console.warn(`校验表达式 ${cv.id} 求值失败`, e);
      }
      if (!ok) for (const fid of cv.fields) this.pushError(errors, fid, cv.message);
    }
  }

  private pushError(errors: Record<string, string[]>, fieldId: string, message: string): void {
    (errors[fieldId] ??= []).push(message);
  }

  /* ---------- 草稿自动保存(停顿 1.5s 落盘) ---------- */

  scheduleSave(): void {
    this.saveStatus.set('pending');
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushSave(), AUTOSAVE_DELAY);
  }

  flushSave(): void {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    const t = this.template();
    if (!t || this.saveStatus() !== 'pending') return;
    const draft: DraftData = {
      templateId: t.id,
      templateVersion: t.version,
      savedAt: new Date().toISOString(),
      activeGroup: this.activeGroup ?? undefined,
      collapsedGroups: Object.entries(this.collapsed()).filter(([, c]) => c).map(([id]) => id),
      focus: this.focusInfo ?? undefined,
      scrollY: this.scrollY,
      values: this.allValues(),
    };
    this.drafts.save(draft);
    this.saveStatus.set('saved');
    this.lastSavedAt.set(new Date());
  }

  /** 视图层上报焦点位置(字段 id + 光标选区) */
  reportFocus(focus: DraftFocus | null): void {
    this.focusInfo = focus;
  }

  reportScroll(y: number): void {
    this.scrollY = y;
  }

  consumePendingRestore(): { focus?: DraftFocus; scrollY?: number } | null {
    const r = this.pendingRestore();
    if (r) this.pendingRestore.set(null);
    return r;
  }
}
