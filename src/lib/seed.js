/**
 * 首次启动的演示种子数据（全部写入 IndexedDB，离线即可用）。
 * 覆盖：2 个调查项目、4 个样方、完整待传记录、含校验错误的草稿、
 * 双人冲突演练专用样方/记录与两张不同的地表照片。
 */

import { TEMPLATE_V1, SAMPLERS } from './domain.js';
import * as db from './db.js';
import { makeDemoPhotoBlob } from './demo-photo.js';

export const SEED_FLAG = 'seeded-v1';

const PROJECTS = [
  {
    id: 'proj-001',
    code: 'EC-2026-QL-03',
    name: '澜沧江源区高寒草地生态调查',
    region: '青海省玉树州杂多县',
    leader: '李梅',
    startDate: '2026-06-15',
    endDate: '2026-09-20',
    description: '沿扎青、昂赛、苏鲁三条样线开展高寒草甸与河谷灌丛样方调查，记录植被盖度、土壤剖面与地表影像。',
    templateId: 'veg-survey',
    createdAt: '2026-06-10T08:00:00.000Z',
    updatedAt: '2026-06-10T08:00:00.000Z',
    syncState: 'pending',
    serverVersion: 0,
    syncError: null,
  },
  {
    id: 'proj-002',
    code: 'EC-2026-RG-11',
    name: '若尔盖高原湿地植被监测',
    region: '四川省阿坝州若尔盖县',
    leader: '王强',
    startDate: '2026-07-01',
    endDate: '2026-10-15',
    description: '花湖、辖曼一带湖滨沼泽与泥炭湿地样方，重点记录积水状况与土壤颜色分层。',
    templateId: 'veg-survey',
    createdAt: '2026-06-28T08:00:00.000Z',
    updatedAt: '2026-06-28T08:00:00.000Z',
    syncState: 'pending',
    serverVersion: 0,
    syncError: null,
  },
];

const QUADRATS = [
  {
    id: 'quad-001', projectId: 'proj-001', code: 'Q-01', name: '扎青乡河谷灌丛样方',
    location: { lat: 32.876543, lng: 95.312345, accuracy: 8 },
    note: '河谷阶地，灌丛以金露梅为主。',
    createdAt: '2026-08-12T01:40:00.000Z', updatedAt: '2026-08-12T01:40:00.000Z',
    syncState: 'pending', serverVersion: 0, syncError: null,
  },
  {
    id: 'quad-002', projectId: 'proj-001', code: 'Q-02', name: '昂赛乡高山草甸样方',
    location: { lat: 32.951200, lng: 95.523400, accuracy: 12 },
    note: '海拔约 4600m，嵩草草甸。',
    createdAt: '2026-08-13T02:10:00.000Z', updatedAt: '2026-08-13T02:10:00.000Z',
    syncState: 'pending', serverVersion: 0, syncError: null,
  },
  {
    id: 'quad-003', projectId: 'proj-001', code: 'Q-03', name: '苏鲁乡滩地草甸样方（冲突演练）',
    location: { lat: 32.701234, lng: 95.123456, accuracy: 10 },
    note: '双人复核样方：李梅与王强先后调查同一 CD 样方。',
    createdAt: '2026-08-14T01:20:00.000Z', updatedAt: '2026-08-14T01:20:00.000Z',
    syncState: 'pending', serverVersion: 0, syncError: null,
  },
  {
    id: 'quad-004', projectId: 'proj-002', code: 'Q-04', name: '花湖湖滨沼泽样方',
    location: { lat: 33.945600, lng: 102.812300, accuracy: 6 },
    note: '湖滨积水 5–15cm，泥炭层厚。',
    createdAt: '2026-08-20T03:00:00.000Z', updatedAt: '2026-08-20T03:00:00.000Z',
    syncState: 'pending', serverVersion: 0, syncError: null,
  },
];

const RECORDS = [
  {
    id: 'rec-seed-q1',
    projectId: 'proj-001', quadratId: 'quad-001',
    templateId: TEMPLATE_V1.id, templateVersionNumber: 1, templateVersion: TEMPLATE_V1.version,
    samplerId: 'u-li-mei', samplerName: '李梅',
    status: 'pending', serverVersion: 0, syncError: null, syncAttempts: 0,
    createdAt: '2026-08-12T02:30:00.000Z', updatedAt: '2026-08-12T03:05:00.000Z', lastSyncedAt: null,
    conflict: null,
    values: {
      recordDate: '2026-08-12',
      weather: '多云',
      gps: { lat: 32.876543, lng: 95.312345, accuracy: 8, source: 'device' },
      altitude: 4280,
      slope: 12,
      vegetationCover: 62,
      dominantSpecies: '金露梅、高寒嵩草',
      soilLayers: [
        { thickness: 12, color: '暗棕' },
        { thickness: 26, color: '棕色' },
        { thickness: 45, color: '黄棕' },
      ],
      surfacePhoto: 'photo-seed-q1',
      notes: '灌丛盖度约三成，样方西北角有鼠丘，未见明显放牧践踏。',
    },
  },
  {
    // 故意带缺项 + 超范围的草稿：打开即应看到字段标黄、不能提交
    id: 'rec-seed-q2-draft',
    projectId: 'proj-001', quadratId: 'quad-002',
    templateId: TEMPLATE_V1.id, templateVersionNumber: 1, templateVersion: TEMPLATE_V1.version,
    samplerId: 'u-li-mei', samplerName: '李梅',
    status: 'draft', serverVersion: 0, syncError: null, syncAttempts: 0,
    createdAt: '2026-08-13T02:40:00.000Z', updatedAt: '2026-08-13T02:40:00.000Z', lastSyncedAt: null,
    conflict: null,
    values: {
      recordDate: '2026-08-13',
      weather: '晴',
      gps: { lat: '', lng: '', accuracy: '', source: '' },
      altitude: 4610,
      slope: 120, // 超范围（>90）
      vegetationCover: 135, // 超范围（>100）
      dominantSpecies: '',
      soilLayers: [
        { thickness: 8, color: '暗棕' },
        { thickness: '', color: '' }, // 缺厚度、缺颜色
      ],
      surfacePhoto: null, // 缺照片
      notes: '',
    },
  },
  {
    // 冲突演练主角：李梅的本机版本（演练中还会再被本机改一次）
    id: 'rec-drill-conflict',
    projectId: 'proj-001', quadratId: 'quad-003',
    templateId: TEMPLATE_V1.id, templateVersionNumber: 1, templateVersion: TEMPLATE_V1.version,
    samplerId: 'u-li-mei', samplerName: '李梅',
    status: 'pending', serverVersion: 0, syncError: null, syncAttempts: 0,
    createdAt: '2026-08-14T01:50:00.000Z', updatedAt: '2026-08-14T02:05:00.000Z', lastSyncedAt: null,
    conflict: null,
    values: {
      recordDate: '2026-08-14',
      weather: '多云',
      gps: { lat: 32.701234, lng: 95.123456, accuracy: 10, source: 'device' },
      altitude: 4350,
      slope: 5,
      vegetationCover: 62,
      dominantSpecies: '高寒嵩草',
      soilLayers: [
        { thickness: 10, color: '暗棕' },
        { thickness: 22, color: '棕色' },
        { thickness: 38, color: '黄棕' },
      ],
      surfacePhoto: 'photo-drill-a',
      notes: '表层根系密集，未见放牧践踏。',
    },
  },
  {
    id: 'rec-seed-q4',
    projectId: 'proj-002', quadratId: 'quad-004',
    templateId: TEMPLATE_V1.id, templateVersionNumber: 1, templateVersion: TEMPLATE_V1.version,
    samplerId: 'u-wang-qiang', samplerName: '王强',
    status: 'pending', serverVersion: 0, syncError: null, syncAttempts: 0,
    createdAt: '2026-08-20T03:20:00.000Z', updatedAt: '2026-08-20T03:50:00.000Z', lastSyncedAt: null,
    conflict: null,
    values: {
      recordDate: '2026-08-20',
      weather: '小雨',
      gps: { lat: 33.945600, lng: 102.812300, accuracy: 6, source: 'device' },
      altitude: 3430,
      slope: 2,
      vegetationCover: 88,
      dominantSpecies: '木里苔草、眼子菜',
      soilLayers: [
        { thickness: 15, color: '黑色' },
        { thickness: 30, color: '灰' },
        { thickness: 55, color: '灰白' },
      ],
      surfacePhoto: 'photo-seed-q4',
      notes: '地表积水约 10cm，泥炭层松软，取样需防滑。',
    },
  },
];

const DEMO_PHOTOS = [
  { id: 'photo-seed-q1', label: 'Q-01 河谷灌丛地表 · 李梅', variant: 'A' },
  { id: 'photo-seed-q4', label: 'Q-04 湖滨沼泽地表 · 王强', variant: 'C' },
  { id: 'photo-drill-a', label: 'Q-03 李梅本机拍摄', variant: 'A' },
  { id: 'photo-drill-b', label: 'Q-03 王强另一设备拍摄', variant: 'B' },
];

export async function seedAll() {
  await db.idbPut(db.STORES.templates, { key: `${TEMPLATE_V1.id}@${TEMPLATE_V1.versionNumber}`, ...TEMPLATE_V1 });

  for (const p of DEMO_PHOTOS) {
    const blob = await makeDemoPhotoBlob(p.label, p.variant);
    await db.savePhotoBlob({ id: p.id, blob, name: `${p.id}.jpg`, type: 'image/jpeg' });
  }

  await db.idbPutMany(db.STORES.projects, PROJECTS);
  await db.idbPutMany(db.STORES.quadrats, QUADRATS);
  await db.idbPutMany(db.STORES.records, RECORDS);

  await db.kvSet('currentSamplerId', SAMPLERS[0].id);
  await db.kvSet('clientId', `client-${Math.random().toString(36).slice(2, 10)}`);
  await db.kvSet('syncLogs', []);
  await db.kvSet(SEED_FLAG, { at: new Date().toISOString(), version: 1 });
}

export async function seedIfNeeded() {
  const flag = await db.kvGet(SEED_FLAG);
  if (flag) return false;
  await seedAll();
  return true;
}
