import { describe, expect, it } from 'vitest';
import { migrateDraft } from './migration';
import { DraftData, FormTemplate } from '../models/schema.model';

const oldTemplate: FormTemplate = {
  id: 't', version: 1, title: '旧版',
  groups: [
    { id: 'g1', title: 'g1', fields: [
      { id: 'a', type: 'text', label: '字段A' },
      { id: 'b', type: 'text', label: '字段B(将被删)' },
    ] },
  ],
};

const newTemplate: FormTemplate = {
  id: 't', version: 2, title: '新版',
  groups: [
    { id: 'g1', title: 'g1', fields: [
      { id: 'a', type: 'text', label: '字段A' },
      { id: 'c', type: 'text', label: '新增必填C', required: true },
    ] },
  ],
};

const draft: DraftData = {
  templateId: 't', templateVersion: 1, savedAt: '2026-11-01T00:00:00Z',
  values: { a: '保留我', b: '我是历史值' },
};

describe('migrateDraft 模板升级迁移', () => {
  const result = migrateDraft(draft, oldTemplate, newTemplate);

  it('按字段 id 映射保留值', () => {
    expect(result.values['a']).toBe('保留我');
    expect(result.values['b']).toBeUndefined();
  });

  it('删除的字段变成历史值并带旧标签', () => {
    expect(result.historical).toHaveLength(1);
    expect(result.historical[0]).toEqual({ fieldId: 'b', label: '字段B(将被删)', value: '我是历史值' });
  });

  it('新增必填字段进入顶部提醒', () => {
    expect(result.newRequired.map(f => f.id)).toEqual(['c']);
  });

  it('旧模板缺失时用字段 id 兜底标签', () => {
    const r = migrateDraft(draft, null, newTemplate);
    expect(r.historical[0].label).toBe('b');
  });

  it('空值不进历史值', () => {
    const d = { ...draft, values: { b: '' } };
    expect(migrateDraft(d, oldTemplate, newTemplate).historical).toHaveLength(0);
  });
});
