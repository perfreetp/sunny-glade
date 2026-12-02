/**
 * IndexedDB 封装：离线优先的本地持久层。
 * 所有调查数据（项目 / 样方 / 记录 / 模板版本）与照片 Blob、
 * 分块上传断点、设置、同步日志都先落 IndexedDB，断网可完整工作。
 */

export const DB_NAME = 'eco-field-survey-db';
export const DB_VERSION = 1;

export const STORES = {
  projects: 'projects',
  quadrats: 'quadrats',
  records: 'records',
  templates: 'templates', // keyPath: key = `${templateId}@${versionNumber}`
  photos: 'photos', // keyPath: id —— 照片原始 Blob
  photoJobs: 'photoJobs', // keyPath: photoId —— 分块上传断点
  kv: 'kv', // keyPath: key —— 设置 / 日志 / 种子标记
};

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.projects)) {
        db.createObjectStore(STORES.projects, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.quadrats)) {
        const s = db.createObjectStore(STORES.quadrats, { keyPath: 'id' });
        s.createIndex('projectId', 'projectId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.records)) {
        const s = db.createObjectStore(STORES.records, { keyPath: 'id' });
        s.createIndex('quadratId', 'quadratId', { unique: false });
        s.createIndex('projectId', 'projectId', { unique: false });
        s.createIndex('status', 'status', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.templates)) {
        const s = db.createObjectStore(STORES.templates, { keyPath: 'key' });
        s.createIndex('templateId', 'id', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.photos)) {
        db.createObjectStore(STORES.photos, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.photoJobs)) {
        db.createObjectStore(STORES.photoJobs, { keyPath: 'photoId' });
      }
      if (!db.objectStoreNames.contains(STORES.kv)) {
        db.createObjectStore(STORES.kv, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function requestToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore(storeName, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let result;
    try {
      result = fn(store);
    } catch (e) {
      reject(e);
      return;
    }
    tx.oncomplete = () => resolve(result && result.__req ? result.__result : result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('transaction aborted'));
  });
}

/** 直接执行 IDB 请求并返回结果的辅助 */
function req(store, method, ...args) {
  const r = store[method](...args);
  return requestToPromise(r);
}

export async function idbGet(storeName, key) {
  const db = await openDB();
  return req(db.transaction(storeName, 'readonly').objectStore(storeName), 'get', key);
}

export async function idbGetAll(storeName) {
  const db = await openDB();
  return req(db.transaction(storeName, 'readonly').objectStore(storeName), 'getAll');
}

export async function idbPut(storeName, value) {
  const db = await openDB();
  return req(db.transaction(storeName, 'readwrite').objectStore(storeName), 'put', value);
}

export async function idbPutMany(storeName, values) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const v of values) store.put(v);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbDelete(storeName, key) {
  const db = await openDB();
  return req(db.transaction(storeName, 'readwrite').objectStore(storeName), 'delete', key);
}

export async function idbClear(storeName) {
  const db = await openDB();
  return req(db.transaction(storeName, 'readwrite').objectStore(storeName), 'clear');
}

export async function idbGetByIndex(storeName, indexName, value) {
  const db = await openDB();
  const store = db.transaction(storeName, 'readonly').objectStore(storeName);
  return req(store.index(indexName), 'getAll', value);
}

/* ---------------- KV 设置 / 日志 ---------------- */

export async function kvGet(key, fallback = null) {
  const row = await idbGet(STORES.kv, key);
  return row ? row.value : fallback;
}

export async function kvSet(key, value) {
  await idbPut(STORES.kv, { key, value });
}

/* ---------------- 业务便捷方法 ---------------- */

export async function getAllProjects() {
  return idbGetAll(STORES.projects);
}
export async function getAllQuadrats() {
  return idbGetAll(STORES.quadrats);
}
export async function getAllRecords() {
  return idbGetAll(STORES.records);
}
export async function getAllTemplates() {
  return idbGetAll(STORES.templates);
}
export async function getAllPhotoJobs() {
  return idbGetAll(STORES.photoJobs);
}

export async function getPhotoBlob(photoId) {
  const row = await idbGet(STORES.photos, photoId);
  return row || null; // { id, blob, name, type, size, createdAt }
}

export async function savePhotoBlob({ id, blob, name, type }) {
  const row = {
    id,
    blob,
    name: name || `surface-${id}.jpg`,
    type: type || blob.type || 'image/jpeg',
    size: blob.size,
    createdAt: new Date().toISOString(),
  };
  await idbPut(STORES.photos, row);
  return row;
}

/** 重置全部业务数据（演示用） */
export async function clearAllBusinessData() {
  await Promise.all([
    idbClear(STORES.projects),
    idbClear(STORES.quadrats),
    idbClear(STORES.records),
    idbClear(STORES.templates),
    idbClear(STORES.photos),
    idbClear(STORES.photoJobs),
    idbClear(STORES.kv),
  ]);
}
