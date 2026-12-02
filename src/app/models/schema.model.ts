/** 模板与草稿的数据模型。字段 id 是模板升级时做值映射的稳定标识。 */

export type FieldType =
  | 'text' | 'number' | 'select' | 'date' | 'boolean' | 'textarea' | 'species-list';

export interface FieldOption {
  value: string;
  label: string;
}

export interface FieldSchema {
  id: string;
  type: FieldType;
  label: string;
  unit?: string;
  required?: boolean;
  options?: FieldOption[];
  min?: number;
  max?: number;
  placeholder?: string;
  help?: string;
}

export interface GroupSchema {
  id: string;
  title: string;
  collapsed?: boolean;
  fields: FieldSchema[];
}

export type RuleOp = 'eq' | 'neq' | 'in' | 'gt' | 'lt' | 'gte' | 'lte' | 'truthy' | 'falsy';

export interface RuleCondition {
  field: string;
  op: RuleOp;
  value?: unknown;
}

/** 显隐规则: 条件全部满足(combinator=all)或任一满足(any)时 target 字段显示,否则隐藏 */
export interface VisibilityRule {
  target: string;
  when: RuleCondition[];
  combinator?: 'all' | 'any';
}

/** 跨字段校验: expr 为表达式(标识符用下划线代替点号,如 q1_cover),结果为 false 时报 message */
export interface CrossValidation {
  id: string;
  fields: string[];
  message: string;
  expr: string;
}

export interface FormTemplate {
  id: string;
  version: number;
  title: string;
  groups: GroupSchema[];
  rules?: VisibilityRule[];
  validations?: CrossValidation[];
}

export interface SpeciesRecord {
  name: string;
  cover?: number;
  abundance?: string;
  height?: number;
}

export interface DraftFocus {
  fieldId: string;
  selectionStart?: number;
  selectionEnd?: number;
}

export interface DraftData {
  templateId: string;
  templateVersion: number;
  savedAt: string;
  activeGroup?: string;
  collapsedGroups?: string[];
  focus?: DraftFocus;
  scrollY?: number;
  values: Record<string, unknown>;
}

/** 模板升级后,旧草稿里已删除字段的值保留为历史值 */
export interface HistoricalEntry {
  fieldId: string;
  label: string;
  value: unknown;
}

export interface MigrationResult {
  values: Record<string, unknown>;
  historical: HistoricalEntry[];
  /** 新版模板中新增且无值的必填字段 */
  newRequired: FieldSchema[];
}
