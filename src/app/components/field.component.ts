import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FieldSchema } from '../models/schema.model';
import { FormStateService } from '../core/form-state.service';
import { SpeciesListComponent } from './species-list.component';

/** 单个字段: 按类型渲染控件,值走 FormStateService 的每字段独立 signal */
@Component({
  selector: 'app-field',
  imports: [SpeciesListComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      <div class="field" [class.has-error]="fieldErrors().length" [attr.data-field-id]="field().id">
        <label class="field-label" [attr.for]="'in-' + field().id">
          {{ field().label }}
          @if (field().required) { <span class="req">*</span> }
          @if (field().unit) { <span class="unit">({{ field().unit }})</span> }
        </label>

        @switch (field().type) {
          @case ('number') {
            <input [id]="'in-' + field().id" type="number" class="ctrl"
              [attr.min]="field().min" [attr.max]="field().max"
              [placeholder]="field().placeholder ?? ''"
              [value]="displayValue()" (input)="onNumber($event)" />
          }
          @case ('select') {
            <select [id]="'in-' + field().id" class="ctrl" (change)="onSelect($event)">
              <option value="" [selected]="isEmpty()">— 请选择 —</option>
              @for (o of field().options ?? []; track o.value) {
                <option [value]="o.value" [selected]="value() === o.value">{{ o.label }}</option>
              }
            </select>
          }
          @case ('date') {
            <input [id]="'in-' + field().id" type="date" class="ctrl"
              [value]="displayValue()" (input)="onText($event)" />
          }
          @case ('boolean') {
            <label class="bool-ctrl">
              <input [id]="'in-' + field().id" type="checkbox"
                [checked]="value() === true" (change)="onBool($event)" />
              <span>是</span>
            </label>
          }
          @case ('textarea') {
            <textarea [id]="'in-' + field().id" class="ctrl" rows="2"
              [placeholder]="field().placeholder ?? ''"
              [value]="displayValue()" (input)="onText($event)"></textarea>
          }
          @case ('species-list') {
            <app-species-list [fieldId]="field().id" />
          }
          @default {
            <input [id]="'in-' + field().id" type="text" class="ctrl"
              [placeholder]="field().placeholder ?? ''"
              [value]="displayValue()" (input)="onText($event)" />
          }
        }

        @for (msg of fieldErrors(); track msg) {
          <div class="field-error">{{ msg }}</div>
        }
      </div>
    }
  `,
})
export class FieldComponent {
  readonly field = input.required<FieldSchema>();

  readonly value = computed(() => this.state.valueSignal(this.field().id)());
  readonly visible = computed(() => this.state.visibility()[this.field().id] !== false);
  readonly fieldErrors = computed(() => this.state.errors()[this.field().id] ?? []);
  readonly displayValue = computed(() => {
    const v = this.value();
    return v === undefined || v === null ? '' : String(v);
  });
  readonly isEmpty = computed(() => this.displayValue() === '');

  constructor(protected state: FormStateService) {}

  onText(e: Event): void {
    this.state.setValue(this.field().id, (e.target as HTMLInputElement).value);
  }

  onNumber(e: Event): void {
    const raw = (e.target as HTMLInputElement).value;
    this.state.setValue(this.field().id, raw === '' ? undefined : Number(raw));
  }

  onSelect(e: Event): void {
    const v = (e.target as HTMLSelectElement).value;
    this.state.setValue(this.field().id, v === '' ? undefined : v);
  }

  onBool(e: Event): void {
    this.state.setValue(this.field().id, (e.target as HTMLInputElement).checked);
  }
}
