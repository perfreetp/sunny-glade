import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { GroupSchema } from '../models/schema.model';
import { FormStateService } from '../core/form-state.service';
import { FieldComponent } from './field.component';

/** 可折叠分组面板 */
@Component({
  selector: 'app-group',
  imports: [FieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="group" [class.collapsed]="isCollapsed()" [attr.data-group-id]="group().id">
      <button type="button" class="group-header" (click)="state.toggleGroup(group().id)">
        <span class="group-arrow">{{ isCollapsed() ? '▸' : '▾' }}</span>
        <span class="group-title">{{ group().title }}</span>
        <span class="group-meta">{{ visibleCount() }} 项</span>
        @if (groupErrors()) {
          <span class="group-badge">{{ groupErrors() }}</span>
        }
      </button>
      @if (!isCollapsed()) {
        <div class="group-body">
          @for (f of group().fields; track f.id) {
            <app-field [field]="f" />
          }
        </div>
      }
    </section>
  `,
})
export class GroupComponent {
  readonly group = input.required<GroupSchema>();

  readonly isCollapsed = computed(() => this.state.collapsed()[this.group().id] ?? false);
  readonly visibleCount = computed(() => {
    const vis = this.state.visibility();
    return this.group().fields.filter(f => vis[f.id] !== false).length;
  });
  readonly groupErrors = computed(() => {
    const errs = this.state.errors();
    return this.group().fields.reduce((n, f) => n + (errs[f.id]?.length ?? 0), 0);
  });

  constructor(protected state: FormStateService) {}
}
