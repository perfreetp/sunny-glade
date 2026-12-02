// 常量与展示元数据（前端共享，与 mock-server/seed.mjs 的字典保持一致）
import type { BatchStatus, CategoryKey, GradeKey, SubjectKey } from './types';

export const DEFAULT_API_BASE =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_BASE) ||
  'http://127.0.0.1:8180';

export const TOKEN_STORAGE_KEY = 'edu-portal-token';
export const SCHOOL_STORAGE_KEY = 'edu-portal-school-id';

export const CATEGORY_OPTIONS: { key: CategoryKey | 'all'; label: string }[] = [
  { key: 'all', label: '全部品类' },
  { key: 'desk-chair', label: '课桌椅' },
  { key: 'lab-table', label: '实验台' },
  { key: 'podium', label: '讲台' },
  { key: 'locker', label: '储物柜' },
];

export const CATEGORY_LABEL: Record<CategoryKey, string> = {
  'desk-chair': '课桌椅',
  'lab-table': '实验台',
  podium: '讲台',
  locker: '储物柜',
};

export const SUBJECT_OPTIONS: { key: SubjectKey | ''; label: string }[] = [
  { key: '', label: '全部学科' },
  { key: 'general', label: '通用（不分学科）' },
  { key: 'chinese', label: '语文' },
  { key: 'math', label: '数学' },
  { key: 'english', label: '英语' },
  { key: 'science', label: '科学（小学）' },
  { key: 'physics', label: '物理' },
  { key: 'chemistry', label: '化学' },
  { key: 'biology', label: '生物' },
  { key: 'politics', label: '道德与法治' },
  { key: 'history', label: '历史' },
  { key: 'geography', label: '地理' },
  { key: 'tech', label: '通用技术' },
  { key: 'music', label: '音乐' },
  { key: 'art', label: '美术' },
  { key: 'pe', label: '体育' },
];

export const SUBJECT_LABEL: Record<SubjectKey, string> = {
  general: '通用', chinese: '语文', math: '数学', english: '英语', physics: '物理',
  chemistry: '化学', biology: '生物', science: '科学', politics: '道德与法治',
  history: '历史', geography: '地理', tech: '通用技术', music: '音乐', art: '美术', pe: '体育',
};

export const GRADE_GROUPS: { label: string; grades: GradeKey[] }[] = [
  { label: '小学', grades: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'] },
  { label: '初中', grades: ['g7', 'g8', 'g9'] },
  { label: '高中', grades: ['g10', 'g11', 'g12'] },
];

export const GRADE_LABEL: Record<GradeKey, string> = {
  g1: '一年级', g2: '二年级', g3: '三年级', g4: '四年级', g5: '五年级', g6: '六年级',
  g7: '七年级', g8: '八年级', g9: '九年级', g10: '高一', g11: '高二', g12: '高三',
};

export const STATUS_META: Record<BatchStatus, { label: string; cls: string; dot: string }> = {
  draft: { label: '草稿', cls: 'st-draft', dot: '#94a3b8' },
  submitted: { label: '待审核', cls: 'st-submitted', dot: '#d97706' },
  rejected: { label: '已退回', cls: 'st-rejected', dot: '#dc2626' },
  approved: { label: '已通过', cls: 'st-approved', dot: '#16a34a' },
};

export const ACTION_META: Record<string, { label: string; cls: string }> = {
  batch_created: { label: '创建批次', cls: 'act-create' },
  item_added: { label: '加入明细', cls: 'act-add' },
  item_updated: { label: '调整数量', cls: 'act-update' },
  item_removed: { label: '移出明细', cls: 'act-remove' },
  budget_blocked: { label: '预算拦截', cls: 'act-block' },
  submitted: { label: '总务提交', cls: 'act-submit' },
  resubmitted: { label: '重新提交', cls: 'act-submit' },
  approved: { label: '装备中心通过', cls: 'act-approve' },
  rejected: { label: '审核退回', cls: 'act-reject' },
  layout_saved: { label: '保存布局', cls: 'act-layout' },
};

export interface RemoteDescriptor {
  key: 'selection' | 'layout' | 'purchase';
  mfName: string;
  title: string;
  short: string;
  route: string;
  port: number;
  entry: string;
  expose: string;
  defaultAccent: string;
  description: string;
}

const env = (import.meta as any).env || {};
const remoteEntry = (port: number, varName: string) =>
  env[`VITE_REMOTE_${varName}`] || `http://127.0.0.1:${port}/remoteEntry.js`;

// 三个独立构建的 MF 远程容器（dev 模式各自独立端口）
export const REMOTE_REGISTRY: RemoteDescriptor[] = [
  {
    key: 'selection', mfName: 'selection', title: '选型比价', short: '选型',
    route: '/selection', port: 5311,
    entry: remoteEntry(5311, 'SELECTION_ENTRY'), expose: './RemoteEntry',
    defaultAccent: '#2563eb',
    description: '按学科/年级筛选课桌椅、实验台、讲台、储物柜，同规格多家供应商比价，加入批次并占用预算。',
  },
  {
    key: 'layout', mfName: 'layout', title: '教室布局', short: '布局',
    route: '/layout', port: 5312,
    entry: remoteEntry(5312, 'LAYOUT_ENTRY'), expose: './RemoteEntry',
    defaultAccent: '#0d9488',
    description: '把已选教具拖入教室平面，自动核算容纳数、前排视距与通道宽度，不合规项标红。',
  },
  {
    key: 'purchase', mfName: 'purchase', title: '采购单', short: '采购',
    route: '/purchase', port: 5313,
    entry: remoteEntry(5313, 'PURCHASE_ENTRY'), expose: './RemoteEntry',
    defaultAccent: '#4f46e5',
    description: '汇总批次明细与预算，总务处提交、装备中心审核，退回必填原因，全程留痕。',
  },
];

export function getRemote(key: string): RemoteDescriptor {
  const r = REMOTE_REGISTRY.find((x) => x.key === key);
  if (!r) throw new Error(`未知远程子系统: ${key}`);
  return r;
}
