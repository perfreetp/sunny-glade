import { DraftData, FieldSchema, FormTemplate, HistoricalEntry, MigrationResult } from '../models/schema.model';

/**
 * 模板升级迁移: 按字段 id 把旧草稿的值映射到新版 schema。
 * - 新版中已删除的字段 -> 值保留为历史值(只读展示)
 * - 新版中新增的必填字段且草稿无值 -> 汇总到顶部提醒
 */
export function migrateDraft(
  draft: DraftData,
  oldTemplate: FormTemplate | null,
  newTemplate: FormTemplate,
): MigrationResult {
  const newFieldIds = new Set(newTemplate.groups.flatMap(g => g.fields.map(f => f.id)));
  const oldLabels = new Map<string, string>();
  oldTemplate?.groups.forEach(g => g.fields.forEach(f => oldLabels.set(f.id, f.label)));

  const values: Record<string, unknown> = {};
  const historical: HistoricalEntry[] = [];
  for (const [fieldId, value] of Object.entries(draft.values)) {
    if (newFieldIds.has(fieldId)) {
      values[fieldId] = value;
    } else if (value !== undefined && value !== null && value !== '') {
      historical.push({ fieldId, label: oldLabels.get(fieldId) ?? fieldId, value });
    }
  }

  const newRequired: FieldSchema[] = newTemplate.groups
    .flatMap(g => g.fields)
    .filter(f => f.required && !oldLabels.has(f.id) && isEmpty(values[f.id]));

  return { values, historical, newRequired };
}

function isEmpty(v: unknown): boolean {
  return v === undefined || v === null || v === '';
}
