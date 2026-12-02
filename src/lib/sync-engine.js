/**
 * 同步引擎：
 *  - 回营地联网后自动批量补传项目/样方/记录
 *  - 先传照片分块（断点续传），再批量提交实体
 *  - 服务端版本号比对：陈旧 baseVersion 被拒并返回服务端最新记录 → 生成字段级冲突
 *  - 冲突裁决按字段选择合并后提交
 *  - 失败记录留在待处理区，写明原因，可重试
 *  - 模板新版本从服务端拉取入库（旧样方继续锁定旧版本校验）
 *  - 提供“双人冲突演练”一键脚本
 */

import * as db from './db.js';
import { api } from './api.js';
import { bus, EVT, toast } from './bus.js';
import { SYNC_BATCH_SIZE } from './domain.js';
import { uploadPhotoWithResume, uploadPhotoIdToServer } from './photo-sync.js';
import { seedAll } from './seed.js';

let syncing = false;
let lastSyncResult = null;

export function isSyncing() {
  return syncing;
}
export function getLastSyncResult() {
  return lastSyncResult;
}

/* ---------------- 日志 ---------------- */

export async function addLog(level, message) {
  const logs = (await db.kvGet('syncLogs', [])) || [];
  logs.unshift({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString(), level, message });
  const trimmed = logs.slice(0, 120);
  await db.kvSet('syncLogs', trimmed);
  bus.emit(EVT.LOG, trimmed[0]);
  return trimmed;
}

export async function getLogs() {
  return (await db.kvGet('syncLogs', [])) || [];
}

async function getClientId() {
  let id = await db.kvGet('clientId');
  if (!id) {
    id = `client-${Math.random().toString(36).slice(2, 10)}`;
    await db.kvSet('clientId', id);
  }
  return id;
}

/* ---------------- 模板下发拉取 ---------------- */

async function pullTemplates() {
  const res = await api.listTemplates();
  const list = res.templates || [];
  let added = 0;
  for (const t of list) {
    const key = `${t.id}@${t.versionNumber}`;
    const existing = await db.idbGet(db.STORES.templates, key);
    if (!existing) added++;
    await db.idbPut(db.STORES.templates, { key, ...t });
  }
  return list.length ? `已同步方法模板版本 ${list.length} 个（新增 ${added}）` : null;
}

/* ---------------- 照片上传（记录级） ---------------- */

async function ensureRecordPhotos(record, progressMap) {
  const photoId = record.values?.surfacePhoto;
  if (!photoId) return;
  const row = await db.getPhotoBlob(photoId);
  if (!row) {
    throw new Error(`地表照片 ${photoId} 的本地数据缺失`);
  }
  await uploadPhotoWithResume(row, (p) => {
    progressMap[record.id] = { photoId, ...p };
    bus.emit(EVT.SYNC_STATE, { photoProgress: { ...progressMap } });
  });
}

/* ---------------- 批量推送 ---------------- */

function buildItem(kind, entity) {
  if (kind === 'record') {
    return {
      kind,
      id: entity.id,
      baseVersion: entity.serverVersion || 0,
      payload: {
        id: entity.id,
        projectId: entity.projectId,
        quadratId: entity.quadratId,
        templateId: entity.templateId,
        templateVersionNumber: entity.templateVersionNumber,
        templateVersion: entity.templateVersion,
        samplerId: entity.samplerId,
        samplerName: entity.samplerName,
        values: entity.values,
        createdAt: entity.createdAt,
        updatedAt: entity.updatedAt,
      },
    };
  }
  if (kind === 'quadrat') {
    return {
      kind,
      id: entity.id,
      baseVersion: entity.serverVersion || 0,
      payload: {
        id: entity.id,
        projectId: entity.projectId,
        code: entity.code,
        name: entity.name,
        location: entity.location || null,
        note: entity.note || '',
        createdAt: entity.createdAt,
        updatedAt: entity.updatedAt,
      },
    };
  }
  return {
    kind,
    id: entity.id,
    baseVersion: entity.serverVersion || 0,
    payload: {
      id: entity.id,
      code: entity.code,
      name: entity.name,
      region: entity.region,
      leader: entity.leader,
      startDate: entity.startDate,
      endDate: entity.endDate,
      description: entity.description || '',
      templateId: entity.templateId,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
    },
  };
}

async function markEntity(store, id, patch) {
  const row = await db.idbGet(store, id);
  if (!row) return;
  await db.idbPut(store, { ...row, ...patch });
}

async function pushBatch(items, clientId, summary) {
  let res;
  try {
    res = await api.syncBatch(clientId, items);
  } catch (e) {
    // 整批网络/故障失败：批次内实体全部留待处理区并写明原因
    for (const item of items) {
      if (item.kind === 'record') {
        await markEntity(db.STORES.records, item.id, {
          status: 'failed',
          syncError: `批量补传失败：${e.message}`,
          syncAttempts: 1,
        });
        summary.failed++;
      } else if (item.kind === 'quadrat') {
        await markEntity(db.STORES.quadrats, item.id, {
          syncState: 'failed', syncError: `同步失败：${e.message}`,
        });
        summary.failed++;
      } else {
        await markEntity(db.STORES.projects, item.id, {
          syncState: 'failed', syncError: `同步失败：${e.message}`,
        });
        summary.failed++;
      }
    }
    await addLog('error', `批量 ${items.length} 项推送失败：${e.message}`);
    return;
  }

  for (const result of res.results || []) {
    const { id, kind, status } = result;
    if (kind === 'record') {
      const rec = await db.idbGet(db.STORES.records, id);
      if (!rec) continue;
      if (status === 'accepted') {
        await db.idbPut(db.STORES.records, {
          ...rec,
          status: 'synced',
          serverVersion: result.serverVersion || (rec.serverVersion || 1),
          syncError: null,
          syncAttempts: 0,
          lastSyncedAt: new Date().toISOString(),
          conflict: null,
        });
        summary.accepted++;
      } else if (status === 'conflict') {
        await db.idbPut(db.STORES.records, {
          ...rec,
          status: 'conflict',
          syncError: null,
          conflict: {
            serverRecord: result.serverRecord,
            detectedAt: new Date().toISOString(),
            clientId,
          },
        });
        summary.conflicts++;
        await addLog('warn', `记录 ${rec.samplerName} 的样方记录 ${rec.id} 与另一采样员的修改冲突，需逐字段裁决`);
        bus.emit(EVT.CONFLICT, { recordId: id });
        toast(`样方记录出现双人修改冲突：${rec.quadratId}`, 'warn');
      } else {
        await db.idbPut(db.STORES.records, {
          ...rec,
          status: 'failed',
          syncError: result.error || '服务端处理失败',
          syncAttempts: (rec.syncAttempts || 0) + 1,
        });
        summary.failed++;
        await addLog('error', `记录 ${id} 被服务端拒绝：${result.error || '未知原因'}`);
      }
    } else if (kind === 'quadrat') {
      const q = await db.idbGet(db.STORES.quadrats, id);
      if (!q) continue;
      if (status === 'accepted') {
        await db.idbPut(db.STORES.quadrats, { ...q, syncState: 'synced', serverVersion: result.serverVersion || 1, syncError: null });
        summary.accepted++;
      } else {
        await db.idbPut(db.STORES.quadrats, { ...q, syncState: 'failed', syncError: result.error || '服务端处理失败' });
        summary.failed++;
      }
    } else {
      const p = await db.idbGet(db.STORES.projects, id);
      if (!p) continue;
      if (status === 'accepted') {
        await db.idbPut(db.STORES.projects, { ...p, syncState: 'synced', serverVersion: result.serverVersion || 1, syncError: null });
        summary.accepted++;
      } else {
        await db.idbPut(db.STORES.projects, { ...p, syncState: 'failed', syncError: result.error || '服务端处理失败' });
        summary.failed++;
      }
    }
  }
}

/** 全量同步入口（自动/手动/重试共用） */
export async function syncAll(options = {}) {
  if (syncing) {
    return { skipped: true, reason: 'already-running' };
  }
  syncing = true;
  bus.emit(EVT.SYNC_STATE, { running: true });
  const summary = { accepted: 0, conflicts: 0, failed: 0, photos: 0, photoChunks: 0 };
  const photoProgress = {};
  try {
    await addLog('info', options.reason ? `开始同步（${options.reason}）` : '开始同步');

    // 1) 探活 + 模板下发拉取
    const health = await api.health();
    await addLog('info', `已连接模拟接口服务（${health.service || 'mock'} v${health.serverVersion || '?'}）`);
    try {
      const tplMsg = await pullTemplates();
      if (tplMsg) await addLog('info', tplMsg);
    } catch (e) {
      await addLog('warn', `模板拉取跳过：${e.message}`);
    }

    // 2) 收集待同步实体
    const projects = (await db.getAllProjects()).filter((p) => p.syncState !== 'synced' || p.syncError);
    const quadrats = (await db.getAllQuadrats()).filter((q) => q.syncState !== 'synced' || q.syncError);
    const records = (await db.getAllRecords()).filter((r) => r.status === 'pending' || r.status === 'failed');

    // 3) 先传照片（分块续传）；照片失败的记录本轮不推送，留待处理区
    const readyRecords = [];
    for (const rec of records) {
      if (rec.values?.surfacePhoto) {
        try {
          const row = await db.getPhotoBlob(rec.values.surfacePhoto);
          if (!row) throw new Error('照片 Blob 不在本地库');
          const before = (await db.idbGet(db.STORES.photoJobs, rec.values.surfacePhoto))?.doneChunks?.length || 0;
          await ensureRecordPhotos(rec, photoProgress);
          const job = await db.idbGet(db.STORES.photoJobs, rec.values.surfacePhoto);
          summary.photos++;
          summary.photoChunks += job?.totalChunks || 0;
          if (before > 0) await addLog('info', `照片 ${rec.values.surfacePhoto} 从第 ${before + 1} 块断点续传完成`);
        } catch (e) {
          await db.idbPut(db.STORES.records, {
            ...rec,
            status: 'failed',
            syncError: `照片分块上传中断：${e.message}（可重试，已传分块保留）`,
            syncAttempts: (rec.syncAttempts || 0) + 1,
          });
          summary.failed++;
          await addLog('error', `记录 ${rec.id} 照片上传失败：${e.message}`);
          continue;
        }
      }
      readyRecords.push(rec);
    }

    // 4) 组装批量项并分批提交
    const items = [
      ...projects.map((p) => buildItem('project', p)),
      ...quadrats.map((q) => buildItem('quadrat', q)),
      ...readyRecords.map((r) => buildItem('record', r)),
    ];
    const clientId = await getClientId();
    for (let i = 0; i < items.length; i += SYNC_BATCH_SIZE) {
      const batch = items.slice(i, i + SYNC_BATCH_SIZE);
      await pushBatch(batch, clientId, summary);
    }

    lastSyncResult = { at: new Date().toISOString(), ...summary };
    await db.kvSet('lastSyncAt', lastSyncResult.at);
    await addLog(
      summary.failed ? 'warn' : 'info',
      `同步完成：接受 ${summary.accepted} 项，冲突 ${summary.conflicts} 项，失败 ${summary.failed} 项，照片 ${summary.photos} 张`,
    );
    bus.emit(EVT.DATA_CHANGED, { reason: 'sync' });
    return summary;
  } catch (e) {
    await addLog('error', `同步中止：${e.message}`);
    toast(`同步失败：${e.message}`, 'error');
    lastSyncResult = { at: new Date().toISOString(), ...summary, aborted: e.message };
    bus.emit(EVT.DATA_CHANGED, { reason: 'sync-error' });
    return { ...summary, aborted: e.message };
  } finally {
    syncing = false;
    bus.emit(EVT.SYNC_STATE, { running: false, photoProgress });
  }
}

/** 重试单条失败记录 */
export async function retryRecord(recordId) {
  const rec = await db.idbGet(db.STORES.records, recordId);
  if (!rec) return;
  await db.idbPut(db.STORES.records, { ...rec, status: 'pending', syncError: null });
  await addLog('info', `手动重试记录 ${recordId}`);
  return syncAll({ reason: '手动重试' });
}

/* ---------------- 冲突裁决 ---------------- */

/**
 * @param {string} recordId
 * @param {Record<string,'local'|'server'>} choices 每个差异字段的取舍
 */
export async function resolveConflict(recordId, choices) {
  const rec = await db.idbGet(db.STORES.records, recordId);
  if (!rec || !rec.conflict) throw new Error('冲突记录不存在');
  const serverRecord = rec.conflict.serverRecord;

  // 以本机值为底，逐字段按选择覆盖
  const mergedValues = { ...rec.values };
  for (const [key, side] of Object.entries(choices)) {
    if (side === 'server') mergedValues[key] = serverRecord.values?.[key];
  }

  const clientId = await getClientId();
  const res = await api.resolveConflict({
    recordId,
    clientId,
    samplerId: rec.samplerId,
    samplerName: rec.samplerName,
    choices,
    mergedValues,
    baseVersion: serverRecord.version || 1,
  });
  const merged = res.record || { ...rec, values: mergedValues, version: (serverRecord.version || 1) + 1 };

  await db.idbPut(db.STORES.records, {
    ...rec,
    values: merged.values || mergedValues,
    status: 'synced',
    serverVersion: merged.version || res.serverVersion || (serverRecord.version + 1),
    conflict: null,
    syncError: null,
    syncAttempts: 0,
    lastSyncedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  await addLog('info', `记录 ${recordId} 冲突已由 ${rec.samplerName} 逐字段裁决并合并上传（服务端版本 ${merged.version}）`);
  toast('冲突裁决已提交，记录已同步', 'success');
  bus.emit(EVT.DATA_CHANGED, { reason: 'resolve' });
  return res;
}

/* ---------------- 模板新版本发布 ---------------- */

export async function publishTemplateVersion(templateDoc) {
  const res = await api.publishTemplate(templateDoc);
  const t = res.template || templateDoc;
  await db.idbPut(db.STORES.templates, { key: `${t.id}@${t.versionNumber}`, ...t });
  await addLog('info', `方法模板《${t.name}》新版本 v${t.version}（#${t.versionNumber}）已发布到模拟服务并下发`);
  bus.emit(EVT.DATA_CHANGED, { reason: 'template' });
  return t;
}

/* ---------------- 双人冲突演练（一键脚本） ---------------- */

const DRILL_RECORD_ID = 'rec-drill-conflict';
const WANG = { id: 'u-wang-qiang', name: '王强', clientId: 'client-wang-demo' };

/**
 * 编排完整冲突场景：
 * 1) 先把种子数据批量补传（李梅的 R3 记录 + 照片 A）→ 服务端 v1
 * 2) 模拟王强在另一台设备上传照片 B 并推送同一记录的修改 → 服务端 v2
 * 3) 李梅在本机又改了同一记录（基于 v1）→ 批量推送被版本比对拦下 → conflict
 * 返回 recordId 供 UI 跳转裁决页。
 */
export async function runConflictDrill() {
  await addLog('info', '▶ 开始双人冲突演练：先同步李梅的基线记录…');
  const first = await syncAll({ reason: '冲突演练-基线同步' });
  if (first.aborted) throw new Error(`基线同步失败，无法演练：${first.aborted}`);

  const rec = await db.idbGet(db.STORES.records, DRILL_RECORD_ID);
  if (!rec) throw new Error('演练种子记录不存在（可先重置演示数据）');

  // 若该记录已是冲突态，直接返回
  if (rec.status === 'conflict' && rec.conflict) {
    await addLog('warn', '演练记录已处于冲突态，直接进入裁决');
    return DRILL_RECORD_ID;
  }

  // 1) 确保李梅基线在服务端（若上一步已接受则 serverVersion=1）
  const baseVersion = rec.serverVersion || 1;

  // 2) 王强侧：上传另一张地表照片 B
  await addLog('info', '▶ 模拟采样员王强在另一台设备上传照片（分块）…');
  await uploadPhotoIdToServer('photo-drill-b');

  // 3) 王强修改同一 CD 样方记录并推送
  const wangValues = JSON.parse(JSON.stringify(rec.values));
  wangValues.weather = '阴';
  wangValues.gps = { lat: 32.702050, lng: 95.124100, accuracy: 7, source: 'device' };
  wangValues.vegetationCover = 74;
  wangValues.dominantSpecies = '高寒嵩草、珠芽蓼';
  wangValues.soilLayers = [
    { thickness: 15, color: '暗棕' },
    { thickness: 28, color: '黄棕' },
    { thickness: 42, color: '红棕' },
  ];
  wangValues.surfacePhoto = 'photo-drill-b';
  wangValues.notes = '王强复核：盖度偏高，第二层颜色偏黄棕，照了新地表照片。';
  const wangPayload = {
    ...rec,
    values: wangValues,
    samplerId: WANG.id,
    samplerName: WANG.name,
    updatedAt: new Date(Date.now() - 60000).toISOString(),
  };
  const wangRes = await api.syncBatch(WANG.clientId, [
    buildItem('record', { ...wangPayload, serverVersion: baseVersion }),
  ]);
  const wangResult = wangRes.results?.[0];
  if (!wangResult || wangResult.status !== 'accepted') {
    throw new Error(`模拟王强同步失败：${wangResult?.error || '未知'}`);
  }
  await addLog('info', `王强的修改已同步到服务端（记录版本 v${wangResult.serverVersion}）`);

  // 4) 李梅本机基于旧版本再改
  const liValues = JSON.parse(JSON.stringify(rec.values));
  liValues.vegetationCover = 68;
  liValues.soilLayers = liValues.soilLayers.map((l, i) =>
    i === 1 ? { ...l, thickness: 28, color: '黄棕' } : l,
  );
  liValues.notes = '李梅复测：总盖度调整为 68%，第二层厚度修正为 28cm。';
  const liEdited = {
    ...rec,
    values: liValues,
    status: 'pending',
    serverVersion: baseVersion, // 仍基于 v1
    syncError: null,
    updatedAt: new Date().toISOString(),
  };
  await db.idbPut(db.STORES.records, liEdited);
  await addLog('info', '李梅在本机完成修改并发起补传（基于旧版本 v' + baseVersion + '）…');

  // 5) 同步 → 服务端版本比对发现 v2 > base v1 → 返回冲突
  await syncAll({ reason: '冲突演练-李梅补传' });

  const after = await db.idbGet(db.STORES.records, DRILL_RECORD_ID);
  if (after.status !== 'conflict') {
    throw new Error('演练未产生冲突，请检查模拟服务日志');
  }
  await addLog('warn', '⚠ 已产生字段级冲突：请在冲突裁决页逐字段选择保留李梅或王强的取值');
  bus.emit(EVT.CONFLICT, { recordId: DRILL_RECORD_ID });
  return DRILL_RECORD_ID;
}

/** 重置本地演示数据（并通知模拟服务清空业务数据与照片） */
export async function resetDemoData() {
  try {
    await api.adminReset();
  } catch {
    // 服务不在线也允许清本地
  }
  await db.clearAllBusinessData();
  await seedAll();
  await db.kvSet('syncLogs', []);
  await addLog('info', '演示数据已重置（本地库与模拟服务）');
  bus.emit(EVT.DATA_CHANGED, { reason: 'reset' });
}
