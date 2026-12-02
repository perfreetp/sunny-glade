/**
 * 全局应用状态：React Context + 对 IndexedDB / 同步引擎的薄封装。
 * UI 只通过这里的 action 改数据；所有写操作先落 IndexedDB，再刷新视图。
 */

import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import * as db from './lib/db.js';
import { SAMPLERS, SYNC_INTERVAL_MS } from './lib/domain.js';
import { seedIfNeeded } from './lib/seed.js';
import { validateRecord, emptyValues } from './lib/validation.js';
import { bus, EVT } from './lib/bus.js';
import { getApiBase, getApiBaseDisplay, setApiBase, pingServer, faultInjection } from './lib/api.js';
import {
  syncAll, retryRecord, resolveConflict, publishTemplateVersion,
  runConflictDrill, resetDemoData, getLogs, isSyncing,
} from './lib/sync-engine.js';

const AppContext = createContext(null);

export function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function AppProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [projects, setProjects] = useState([]);
  const [quadrats, setQuadrats] = useState([]);
  const [records, setRecords] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [logs, setLogs] = useState([]);
  const [currentSamplerId, setCurrentSamplerIdState] = useState(SAMPLERS[0].id);
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [serverOnline, setServerOnline] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [photoProgress, setPhotoProgress] = useState({});
  const [toasts, setToasts] = useState([]);
  const [apiBase, setApiBaseState] = useState(getApiBaseDisplay());
  const [faults, setFaults] = useState({ ...faultInjection });
  const syncingRef = useRef(false);

  const pushToast = useCallback((message, type = 'info') => {
    const id = uid('toast');
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4600);
  }, []);

  const dismissToast = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const reload = useCallback(async () => {
    const [ps, qs, rs, ts, ls, samplerId] = await Promise.all([
      db.getAllProjects(),
      db.getAllQuadrats(),
      db.getAllRecords(),
      db.getAllTemplates(),
      getLogs(),
      db.kvGet('currentSamplerId', SAMPLERS[0].id),
    ]);
    setProjects(ps.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
    setQuadrats(qs.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')));
    setRecords(rs.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')));
    setTemplates(ts.sort((a, b) => b.versionNumber - a.versionNumber));
    setLogs(ls);
    setCurrentSamplerIdState(samplerId);
  }, []);

  /* 初始化：建库 + 种子 + 启动后若在线则自动补传队列 */
  useEffect(() => {
    let mounted = true;
    let autoTimer = null;
    (async () => {
      await db.openDB();
      await seedIfNeeded();
      await reload();
      setReady(true);
      pingServer().then((h) => mounted && setServerOnline(h.online));
      // 回到营地打开 App：在线且队列非空时，延迟片刻自动批量补传
      autoTimer = setTimeout(async () => {
        if (!navigator.onLine || isSyncing()) return;
        const rs = await db.getAllRecords();
        const due = rs.some((r) => r.status === 'pending' || r.status === 'failed');
        if (due) syncAll({ reason: '启动自动同步' }).then(() => mounted && reload());
      }, 1600);
    })();
    return () => {
      mounted = false;
      clearTimeout(autoTimer);
    };
  }, [reload]);

  /* 总线订阅：同步状态 / 日志 / 数据变更 / Toast */
  useEffect(() => {
    const off = bus.on((event, payload) => {
      if (event === EVT.SYNC_STATE) {
        setSyncing(!!payload?.running);
        if (payload?.photoProgress) setPhotoProgress(payload.photoProgress);
      } else if (event === EVT.LOG) {
        if (payload) setLogs((l) => [payload, ...l].slice(0, 120));
      } else if (event === EVT.DATA_CHANGED) {
        reload();
      } else if (event === EVT.TOAST) {
        pushToast(payload.message, payload.type);
      } else if (event === EVT.CONFLICT) {
        reload();
      }
    });
    return off;
  }, [reload, pushToast]);

  /* 网络事件 + 自动同步 */
  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      pushToast('网络已恢复，开始自动补传', 'success');
      if (!isSyncing()) syncAll({ reason: '网络恢复' }).then(reload);
    };
    const goOffline = () => {
      setOnline(false);
      pushToast('设备已离线：数据继续写入本地库，恢复后自动同步', 'warn');
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine && !isSyncing()) {
        syncAll({ reason: '页面回到前台' }).then(reload);
      }
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    document.addEventListener('visibilitychange', onVisible);
    const timer = setInterval(() => {
      if (navigator.onLine && !isSyncing()) {
        db.getAllRecords().then((rs) => {
          const due = rs.some((r) => r.status === 'pending' || r.status === 'failed');
          if (due) syncAll({ reason: '定时自动同步' }).then(reload);
        });
      }
    }, SYNC_INTERVAL_MS);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(timer);
    };
  }, [reload, pushToast]);

  const currentSampler = useMemo(
    () => SAMPLERS.find((s) => s.id === currentSamplerId) || SAMPLERS[0],
    [currentSamplerId],
  );

  /* ---------------- Actions ---------------- */

  const setCurrentSampler = useCallback(async (id) => {
    await db.kvSet('currentSamplerId', id);
    setCurrentSamplerIdState(id);
    pushToast(`当前采样员切换为 ${SAMPLERS.find((s) => s.id === id)?.name}`, 'info');
  }, [pushToast]);

  const saveProject = useCallback(async (data) => {
    const now = new Date().toISOString();
    const project = {
      id: data.id || uid('proj'),
      syncState: 'pending', serverVersion: 0, syncError: null,
      createdAt: now, updatedAt: now,
      ...data,
    };
    await db.idbPut(db.STORES.projects, project);
    await reload();
    return project;
  }, [reload]);

  const saveQuadrat = useCallback(async (projectId, data) => {
    const now = new Date().toISOString();
    const q = {
      id: data.id || uid('quad'),
      projectId,
      syncState: 'pending', serverVersion: 0, syncError: null,
      createdAt: now, updatedAt: now,
      location: null, note: '',
      ...data,
    };
    await db.idbPut(db.STORES.quadrats, q);
    await reload();
    return q;
  }, [reload]);

  /** 新建一条采样记录（草稿壳），返回 id。新记录默认使用项目模板的最新已存版本 */
  const createRecord = useCallback(async (quadratId) => {
    const q = await db.idbGet(db.STORES.quadrats, quadratId);
    const project = q ? await db.idbGet(db.STORES.projects, q.projectId) : null;
    const templateId = project?.templateId || 'veg-survey';
    const versions = templates.filter((t) => t.id === templateId);
    const template = versions.sort((a, b) => b.versionNumber - a.versionNumber)[0] || templates[0];
    const now = new Date().toISOString();
    const record = {
      id: uid('rec'),
      projectId: q?.projectId,
      quadratId,
      templateId: template.id,
      templateVersionNumber: template.versionNumber,
      templateVersion: template.version,
      samplerId: currentSampler.id,
      samplerName: currentSampler.name,
      status: 'draft',
      serverVersion: 0,
      syncError: null,
      syncAttempts: 0,
      createdAt: now,
      updatedAt: now,
      lastSyncedAt: null,
      conflict: null,
      values: { ...emptyValues(template), recordDate: now.slice(0, 10) },
    };
    // 样方已有坐标则预填 GPS
    if (q?.location?.lat != null && record.values.gps) {
      record.values.gps = { ...q.location, source: 'quadrat' };
    }
    await db.idbPut(db.STORES.records, record);
    await reload();
    return record;
  }, [templates, currentSampler, reload]);

  const saveRecordValues = useCallback(async (recordId, values, patch = {}) => {
    const rec = await db.idbGet(db.STORES.records, recordId);
    if (!rec) return null;
    const next = { ...rec, values, ...patch, updatedAt: new Date().toISOString() };
    await db.idbPut(db.STORES.records, next);
    await reload();
    return next;
  }, [reload]);

  /** 校验并提交：通过则进入待同步队列并立即触发同步 */
  const submitRecord = useCallback(async (recordId, values) => {
    const rec = await db.idbGet(db.STORES.records, recordId);
    if (!rec) return { ok: false, errors: {} };
    const template = templates.find((t) => t.id === rec.templateId && t.versionNumber === rec.templateVersionNumber);
    if (!template) {
      pushToast('找不到该记录锁定的方法模板版本', 'error');
      return { ok: false, errors: {} };
    }
    const result = validateRecord(template, values);
    if (!result.valid) {
      await db.idbPut(db.STORES.records, { ...rec, values, updatedAt: new Date().toISOString() });
      await reload();
      pushToast(`有 ${result.errorFieldCount} 项未通过校验，已标黄，不能提交`, 'error');
      return { ok: false, errors: result.errors, summary: result };
    }
    const now = new Date().toISOString();
    const next = {
      ...rec,
      values,
      status: 'pending',
      syncError: null,
      samplerId: currentSampler.id,
      samplerName: currentSampler.name,
      updatedAt: now,
    };
    await db.idbPut(db.STORES.records, next);
    await reload();
    pushToast('校验通过，记录已写入本地待传队列', 'success');
    syncingRef.current = true;
    syncAll({ reason: '记录提交' }).then((s) => {
      syncingRef.current = false;
      reload();
      return s;
    });
    return { ok: true, errors: {} };
  }, [templates, currentSampler, reload, pushToast]);

  const syncNow = useCallback(async (reason = '手动同步') => {
    const s = await syncAll({ reason });
    await reload();
    await pingServer().then((h) => setServerOnline(h.online));
    return s;
  }, [reload]);

  const retry = useCallback(async (recordId) => {
    await retryRecord(recordId);
    await reload();
  }, [reload]);

  const resolve = useCallback(async (recordId, choices) => {
    await resolveConflict(recordId, choices);
    await reload();
  }, [reload]);

  const publishTemplate = useCallback(async (doc) => {
    const t = await publishTemplateVersion(doc);
    await reload();
    return t;
  }, [reload]);

  const runDrill = useCallback(async () => {
    try {
      const id = await runConflictDrill();
      await reload();
      return id;
    } catch (e) {
      pushToast(e.message, 'error');
      await reload();
      return null;
    }
  }, [reload, pushToast]);

  const resetDemo = useCallback(async () => {
    await resetDemoData();
    await reload();
    pushToast('演示数据已重置', 'success');
  }, [reload, pushToast]);

  const changeApiBase = useCallback(async (base) => {
    setApiBase(base || '');
    setApiBaseState(getApiBaseDisplay());
    const h = await pingServer();
    setServerOnline(h.online);
    pushToast(h.online ? '接口服务连接正常' : `无法连接：${h.error}`, h.online ? 'success' : 'error');
  }, [pushToast]);

  const toggleFault = useCallback((key) => {
    faultInjection[key] = !faultInjection[key];
    setFaults({ ...faultInjection });
  }, []);

  const refreshServerStatus = useCallback(async () => {
    const h = await pingServer();
    setServerOnline(h.online);
    return h;
  }, []);

  const counts = useMemo(() => ({
    pending: records.filter((r) => r.status === 'pending').length,
    failed: records.filter((r) => r.status === 'failed').length,
    conflict: records.filter((r) => r.status === 'conflict').length,
    draft: records.filter((r) => r.status === 'draft').length,
    synced: records.filter((r) => r.status === 'synced').length,
  }), [records]);

  const value = {
    ready, online, serverOnline, syncing, photoProgress, toasts, dismissToast,
    apiBase, faults, toggleFault,
    currentSampler, currentSamplerId: currentSampler.id, samplers: SAMPLERS,
    projects, quadrats, records, templates, logs, counts,
    reload, setCurrentSampler, saveProject, saveQuadrat, createRecord,
    saveRecordValues, submitRecord, syncNow, retry, resolve,
    publishTemplate, runDrill, resetDemo, changeApiBase, refreshServerStatus,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
