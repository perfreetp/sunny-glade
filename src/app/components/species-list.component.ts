import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CdkFixedSizeVirtualScroll, CdkVirtualForOf, CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { SpeciesRecord } from '../models/schema.model';
import { FormStateService } from '../core/form-state.service';

/**
 * 物种清单: 行数可能上千,用 CDK 虚拟滚动只渲染可视行。
 * 整份清单作为字段值存在 values[fieldId] 里,随草稿一起保存。
 */
@Component({
  selector: 'app-species-list',
  imports: [CdkVirtualScrollViewport, CdkFixedSizeVirtualScroll, CdkVirtualForOf],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="species-toolbar">
      <span class="species-count">共 {{ rows().length }} 条</span>
      <button type="button" class="btn small" (click)="addRow()">+ 添加物种</button>
      @if (rows().length) {
        <button type="button" class="btn small" (click)="addRows(50)">+ 批量 50 条</button>
      }
    </div>
    @if (rows().length) {
      <div class="species-head species-row">
        <span>物种名</span><span>盖度 %</span><span>多度</span><span>高度 cm</span><span></span>
      </div>
      <cdk-virtual-scroll-viewport itemSize="40" class="species-viewport">
        <div *cdkVirtualFor="let row of rows(); let i = index; trackBy: trackRow" class="species-row">
          <input type="text" [value]="row.name" placeholder="物种名"
            (input)="updateRow(i, 'name', $any($event.target).value)" />
          <input type="number" min="0" max="100" [value]="row.cover ?? ''"
            (input)="updateRow(i, 'cover', num($event))" />
          <select (change)="updateRow(i, 'abundance', $any($event.target).value)">
            @for (a of abundances; track a) {
              <option [value]="a" [selected]="row.abundance === a">{{ a }}</option>
            }
          </select>
          <input type="number" min="0" [value]="row.height ?? ''"
            (input)="updateRow(i, 'height', num($event))" />
          <button type="button" class="row-del" title="删除该行" (click)="removeRow(i)">×</button>
        </div>
      </cdk-virtual-scroll-viewport>
    } @else {
      <div class="species-empty">暂无物种记录,点击"添加物种"开始录入</div>
    }
  `,
})
export class SpeciesListComponent {
  readonly fieldId = input.required<string>();
  readonly abundances = ['多', '中', '少', '偶见'];

  readonly rows = computed<SpeciesRecord[]>(
    () => (this.state.valueSignal(this.fieldId())() as SpeciesRecord[] | undefined) ?? [],
  );

  constructor(private state: FormStateService) {}

  trackRow(index: number): number {
    return index;
  }

  num(e: Event): number | undefined {
    const raw = (e.target as HTMLInputElement).value;
    return raw === '' ? undefined : Number(raw);
  }

  updateRow(index: number, key: keyof SpeciesRecord, value: unknown): void {
    const next = this.rows().map((r, i) => (i === index ? { ...r, [key]: value } : r));
    this.commit(next);
  }

  addRow(): void {
    this.commit([...this.rows(), { name: '', abundance: '中' }]);
  }

  addRows(n: number): void {
    const extra: SpeciesRecord[] = Array.from({ length: n }, (_, i) => ({
      name: `物种 ${this.rows().length + i + 1}`,
      abundance: '中',
    }));
    this.commit([...this.rows(), ...extra]);
  }

  removeRow(index: number): void {
    this.commit(this.rows().filter((_, i) => i !== index));
  }

  private commit(rows: SpeciesRecord[]): void {
    this.state.setValue(this.fieldId(), rows);
  }
}
