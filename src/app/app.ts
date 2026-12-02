import {
  ChangeDetectionStrategy, Component, ElementRef, OnInit, inject, signal,
} from '@angular/core';
import { FormStateService } from './core/form-state.service';
import { GroupComponent } from './components/group.component';
import { DraftData } from './models/schema.model';

@Component({
  selector: 'app-root',
  imports: [GroupComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="toolbar">
      <h1>{{ state.template()?.title ?? '野外样带观测记录' }}</h1>
      <div class="toolbar-actions">
        <label>模板版本
          <select [value]="templateVersion()" (change)="switchTemplate($any($event.target).value)">
            <option value="1">v1</option>
            <option value="2">v2</option>
          </select>
        </label>
        <button type="button" class="btn" (click)="loadOldDraft('a')">载入历史草稿 A</button>
        <button type="button" class="btn" (click)="loadOldDraft('b')">载入历史草稿 B</button>
        <button type="button" class="btn" (click)="state.validateAll()">校验</button>
        <button type="button" class="btn warn" (click)="reset()">清空草稿</button>
        <span class="save-status" [class.pending]="state.saveStatus() === 'pending'">
          @if (state.saveStatus() === 'pending') { 保存中… }
          @else if (state.lastSavedAt()) { 已自动保存 {{ state.lastSavedAt()!.toLocaleTimeString() }} }
          @else { 尚未保存 }
        </span>
      </div>
    </header>

    @if (state.newRequired().length) {
      <div class="banner warn-banner">
        <strong>模板已升级,新增 {{ state.newRequired().length }} 个必填字段待补录:</strong>
        @for (f of state.newRequired(); track f.id) {
          <button type="button" class="link" (click)="scrollToField(f.id)">{{ f.label }}</button>
        }
      </div>
    }

    @if (state.errorList().length) {
      <div class="banner error-banner">
        <strong>发现 {{ state.errorList().length }} 处校验问题,点击定位:</strong>
        <ul>
          @for (e of state.errorList(); track e.fieldId + e.message) {
            <li>
              <button type="button" class="link" (click)="scrollToField(e.fieldId)">
                [{{ e.label }}] {{ e.message }}
              </button>
            </li>
          }
        </ul>
      </div>
    }

    <main class="form-body" (focusin)="onFocusIn($event)" (input)="onInput($event)">
      @for (g of state.template()?.groups ?? []; track g.id) {
        <app-group [group]="g" />
      }
    </main>

    @if (state.historical().length) {
      <section class="historical">
        <h2>历史值(新版模板已删除的字段,仅保留展示)</h2>
        <table>
          <thead><tr><th>字段</th><th>标识</th><th>旧值</th></tr></thead>
          <tbody>
            @for (h of state.historical(); track h.fieldId) {
              <tr>
                <td>{{ h.label }}</td>
                <td><code>{{ h.fieldId }}</code></td>
                <td>{{ formatValue(h.value) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    }
  `,
  styleUrl: './app.css',
})
export class App implements OnInit {
  protected readonly state = inject(FormStateService);
  private readonly host = inject(ElementRef<HTMLElement>);

  readonly templateVersion = signal('1');

  ngOnInit(): void {
    void this.state.loadTemplate(`assets/template-v${this.templateVersion()}.json`)
      .then(() => this.scheduleRestore());
    // 记录滚动位置,随草稿一起保存
    let ticking = false;
    addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        this.state.reportScroll(scrollY);
        ticking = false;
      });
    }, { passive: true });
  }

  async switchTemplate(version: string): Promise<void> {
    this.templateVersion.set(version);
    await this.state.loadTemplate(`assets/template-v${version}.json`);
    this.scheduleRestore();
  }

  /** 载入 assets 里的历史草稿(v1),演示模板升级后的迁移 */
  async loadOldDraft(which: 'a' | 'b'): Promise<void> {
    const res = await fetch(`assets/draft-old-${which}.json`);
    const draft = (await res.json()) as DraftData;
    // 历史草稿是 v1 的;当前若停在 v1 模板,先切到 v2 才能演示迁移
    if (this.templateVersion() !== '2') {
      this.templateVersion.set('2');
      await this.state.loadTemplate('assets/template-v2.json');
    }
    await this.state.applyDraft(draft);
    this.scheduleRestore();
  }

  /** 等分组渲染完成后恢复滚动位置与光标 */
  private scheduleRestore(): void {
    const tryRestore = () => {
      const r = this.state.consumePendingRestore();
      if (!r) { setTimeout(tryRestore, 100); return; }
      if (r.scrollY !== undefined) scrollTo({ top: r.scrollY });
      if (r.focus) this.restoreFocus(r.focus.fieldId, r.focus.selectionStart, r.focus.selectionEnd);
    };
    setTimeout(tryRestore, 100);
  }

  reset(): void {
    this.state.clearDraftAndReset();
  }

  /* ---------- 焦点与光标跟踪 ---------- */

  onFocusIn(e: FocusEvent): void {
    const el = (e.target as HTMLElement).closest('[data-field-id]');
    if (!el) return;
    const input = el.querySelector('input, textarea, select');
    const sel = input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement
      ? { selectionStart: input.selectionStart ?? 0, selectionEnd: input.selectionEnd ?? 0 }
      : {};
    this.state.reportFocus({ fieldId: el.getAttribute('data-field-id')!, ...sel });
  }

  onInput(e: Event): void {
    // 输入时更新光标位置,下次自动保存时一起落盘
    const t = e.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) {
      const el = t.closest('[data-field-id]');
      if (el) {
        this.state.reportFocus({
          fieldId: el.getAttribute('data-field-id')!,
          selectionStart: t.selectionStart ?? 0,
          selectionEnd: t.selectionEnd ?? 0,
        });
      }
    }
  }

  private restoreFocus(fieldId: string, start?: number, end?: number): void {
    const box = this.host.nativeElement.querySelector(`[data-field-id="${CSS.escape(fieldId)}"]`);
    const input = box?.querySelector('input, textarea, select');
    if (input instanceof HTMLElement) {
      input.focus();
      if ((input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)
        && start !== undefined && input.type !== 'checkbox') {
        try { input.setSelectionRange(start, end ?? start); } catch { /* 某些 input 类型不支持选区 */ }
      }
    }
  }

  scrollToField(fieldId: string): void {
    const box = this.host.nativeElement.querySelector(`[data-field-id="${CSS.escape(fieldId)}"]`);
    if (!box) {
      // 字段可能在折叠的分组里: 展开后重试
      this.expandGroupOf(fieldId);
      setTimeout(() => this.scrollToField(fieldId), 50);
      return;
    }
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    box.classList.add('flash');
    setTimeout(() => box.classList.remove('flash'), 1600);
    const input = box.querySelector('input, textarea, select');
    if (input instanceof HTMLElement) input.focus({ preventScroll: true });
  }

  private expandGroupOf(fieldId: string): void {
    const t = this.state.template();
    const g = t?.groups.find(gr => gr.fields.some(f => f.id === fieldId));
    if (g && this.state.collapsed()[g.id]) this.state.toggleGroup(g.id);
  }

  formatValue(v: unknown): string {
    if (Array.isArray(v)) return `[${v.length} 条记录]`;
    if (v !== null && typeof v === 'object') return JSON.stringify(v);
    return String(v);
  }
}
