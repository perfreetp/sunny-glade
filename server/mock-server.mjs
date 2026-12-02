/**
 * 生态调查离线采集系统 —— 模拟接口服务（零依赖，Node 内置模块）。
 *
 * 提供：
 *  GET  /api/health                     健康检查
 *  GET  /api/templates                  全部模板版本（服务端版本号比对/下发）
 *  POST /api/templates                  发布模板新版本
 *  POST /api/sync/batch                 三层实体批量同步（乐观版本号；陈旧记录返回 conflict）
 *  GET  /api/sync/records/:id          读取服务端记录
 *  POST /api/sync/resolve              字段级冲突裁决合并
 *  POST /api/photos/init               初始化分块上传会话（返回已收块，支持续传）
 *  GET  /api/photos/uploads/:uid/status 查询已收分块
 *  PUT  /api/photos/uploads/:uid/chunks/:i 上传单个分块
 *  POST /api/photos/uploads/:uid/complete 合并分块
 *  GET  /api/photos/:photoId           读取照片
 *  POST /api/admin/reset                清空演示业务数据
 *  其他路径：若 dist/ 存在则托管构建产物（单端口完整演示）
 *
 * 持久化：server/data/db.json + server/data/uploads + server/data/photos
 * 可用环境变量 PORT / HOST / DATA_DIR 覆盖。
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { TEMPLATE_V1 } from '../src/lib/domain.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const PHOTO_DIR = path.join(DATA_DIR, 'photos');

for (const d of [DATA_DIR, UPLOAD_DIR, PHOTO_DIR]) fs.mkdirSync(d, { recursive: true });

/* ---------------- 持久化 DB ---------------- */

function emptyDB() {
  return {
    projects: {},
    quadrats: {},
    records: {},
    templates: {}, // key `${id}@${versionNumber}` -> template doc
    seededAt: new Date().toISOString(),
  };
}

function loadDB() {
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const db = JSON.parse(raw);
    return { ...emptyDB(), ...db };
  } catch {
    return emptyDB();
  }
}

let db = loadDB();

function saveDB() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

function seedTemplateV1() {
  const key = `${TEMPLATE_V1.id}@${TEMPLATE_V1.versionNumber}`;
  if (!db.templates[key]) {
    db.templates[key] = { ...TEMPLATE_V1 };
    saveDB();
    console.log(`[mock] 已播种内置模板 ${key}`);
  }
}
seedTemplateV1();

/* ---------------- 工具 ---------------- */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
};

function sendJSON(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,X-Requested-With',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendBytes(res, status, buf, contentType, extra = {}) {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'public, max-age=300',
    ...extra,
  });
  res.end(buf);
}

function readBody(req, limitBytes = 32 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limitBytes) {
        reject(new Error('请求体超过限制'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJSON(req) {
  const buf = await readBody(req);
  if (!buf.length) return {};
  return JSON.parse(buf.toString('utf8'));
}

function publicRecord(rec) {
  // 返回给客户端的记录快照（含版本与最后修改人）
  return {
    id: rec.id,
    projectId: rec.projectId,
    quadratId: rec.quadratId,
    templateId: rec.templateId,
    templateVersionNumber: rec.templateVersionNumber,
    templateVersion: rec.templateVersion,
    samplerId: rec.samplerId,
    samplerName: rec.samplerName,
    values: rec.values,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
    version: rec.version,
  };
}

/* ---------------- 业务处理 ---------------- */

function handleBatch(items) {
  const results = [];
  for (const item of items || []) {
    const { kind, id, baseVersion = 0, payload } = item || {};
    if (!kind || !id || !payload) {
      results.push({ id, kind, status: 'error', error: '非法同步项（缺少 kind/id/payload）' });
      continue;
    }
    const table = kind === 'project' ? db.projects : kind === 'quadrat' ? db.quadrats : db.records;
    const existing = table[id];

    if (kind === 'record') {
      // 乐观版本号比对：服务端版本比客户端基线新 → 可能被另一采样员改过，返回冲突
      if (existing && Number(existing.version) > Number(baseVersion || 0)) {
        results.push({
          id, kind, status: 'conflict',
          serverVersion: existing.version,
          serverRecord: publicRecord(existing),
        });
        continue;
      }
      const version = (existing?.version || 0) + 1;
      const rec = { ...payload, id, version, serverUpdatedAt: new Date().toISOString() };
      table[id] = rec;
      results.push({ id, kind, status: 'accepted', serverVersion: version });
    } else {
      // 项目/样方结构实体：最后写入获胜，版本号照常递增
      const version = (existing?.version || 0) + 1;
      table[id] = { ...(existing || {}), ...payload, id, version, serverUpdatedAt: new Date().toISOString() };
      results.push({ id, kind, status: 'accepted', serverVersion: version });
    }
  }
  saveDB();
  return results;
}

function handleResolve(body) {
  const { recordId, mergedValues, baseVersion, samplerId, samplerName } = body || {};
  const rec = db.records[recordId];
  if (!rec) {
    const e = new Error(`记录 ${recordId} 不存在于服务端`);
    e.status = 404;
    throw e;
  }
  const version = (rec.version || 1) + 1;
  const merged = {
    ...rec,
    values: mergedValues || rec.values,
    version,
    resolvedBy: { samplerId: samplerId || null, samplerName: samplerName || null, at: new Date().toISOString() },
    updatedAt: new Date().toISOString(),
    serverUpdatedAt: new Date().toISOString(),
  };
  db.records[recordId] = merged;
  saveDB();
  return { ok: true, record: publicRecord(merged), serverVersion: version, baseVersionUsed: baseVersion || rec.version };
}

function photoPaths(photoId) {
  const metaFile = path.join(PHOTO_DIR, `${photoId}.meta.json`);
  return { metaFile };
}

function handlePhotoInit(meta) {
  const { photoId, size, chunkSize, totalChunks, name, type } = meta || {};
  if (!photoId || !totalChunks) throw Object.assign(new Error('photoId/totalChunks 必填'), { status: 400 });
  const uploadId = crypto.randomUUID ? crypto.randomUUID() : `up-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const dir = path.join(UPLOAD_DIR, uploadId);
  fs.mkdirSync(dir, { recursive: true });
  const session = {
    uploadId, photoId, size: size || 0, chunkSize: chunkSize || 0, totalChunks: Number(totalChunks),
    name: name || `${photoId}.jpg`, type: type || 'image/jpeg', createdAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(session, null, 2));
  return { uploadId, received: [] };
}

function chunkDir(uploadId) {
  // 防路径穿越
  if (!/^[A-Za-z0-9_-]+$/.test(uploadId)) throw Object.assign(new Error('非法 uploadId'), { status: 400 });
  const dir = path.join(UPLOAD_DIR, uploadId);
  if (!fs.existsSync(path.join(dir, 'meta.json'))) throw Object.assign(new Error('上传会话不存在'), { status: 404 });
  return dir;
}

function listReceivedChunks(dir, total) {
  const files = fs.readdirSync(dir).filter((f) => /^chunk-\d+\.part$/.test(f));
  const idx = files.map((f) => Number(f.match(/chunk-(\d+)\.part/)[1]));
  return idx.filter((i) => i >= 0 && i < total).sort((a, b) => a - b);
}

async function handleChunkPut(uploadId, index, req) {
  const dir = chunkDir(uploadId);
  const session = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= session.totalChunks) {
    throw Object.assign(new Error(`非法分块序号 ${index}`), { status: 400 });
  }
  const buf = await readBody(req, 8 * 1024 * 1024);
  fs.writeFileSync(path.join(dir, `chunk-${i}.part`), buf);
  return { ok: true, index: i, bytes: buf.length, received: listReceivedChunks(dir, session.totalChunks) };
}

async function handlePhotoComplete(uploadId, body) {
  const dir = chunkDir(uploadId);
  const session = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  const total = session.totalChunks;
  const received = new Set(listReceivedChunks(dir, total));
  const missing = [];
  for (let i = 0; i < total; i++) if (!received.has(i)) missing.push(i);
  if (missing.length) {
    throw Object.assign(new Error(`分块不完整，缺失：${missing.join(',')}（可断点续传）`), { status: 409, missing });
  }
  const extMap = { 'image/jpeg': '.jpg', 'image/jpg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
  const ext = extMap[session.type] || path.extname(session.name) || '.jpg';
  const finalName = `${session.photoId}${ext}`;
  const finalPath = path.join(PHOTO_DIR, finalName);
  const hash = crypto.createHash('sha256');
  await new Promise((resolve, reject) => {
    const out = fs.createWriteStream(finalPath);
    out.on('error', reject);
    out.on('finish', resolve);
    for (let i = 0; i < total; i++) {
      const part = fs.readFileSync(path.join(dir, `chunk-${i}.part`));
      hash.update(part);
      out.write(part);
    }
    out.end();
  });
  const stat = fs.statSync(finalPath);
  const meta = {
    photoId: session.photoId,
    file: finalName,
    ext,
    type: session.type,
    size: stat.size,
    sha256: hash.digest('hex'),
    completedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(PHOTO_DIR, `${session.photoId}.meta.json`), JSON.stringify(meta, null, 2));
  return { ok: true, photoId: session.photoId, url: `/api/photos/${encodeURIComponent(session.photoId)}`, size: stat.size, sha256: meta.sha256 };
}

function servePhoto(photoId, res) {
  if (!/^[A-Za-z0-9_.-]+$/.test(photoId)) return sendJSON(res, 400, { error: '非法 photoId' });
  const metaFile = path.join(PHOTO_DIR, `${photoId}.meta.json`);
  if (!fs.existsSync(metaFile)) return sendJSON(res, 404, { error: '照片不存在' });
  const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
  const file = path.join(PHOTO_DIR, meta.file);
  if (!fs.existsSync(file)) return sendJSON(res, 404, { error: '照片文件缺失' });
  const buf = fs.readFileSync(file);
  sendBytes(res, 200, buf, meta.type || MIME[meta.ext] || 'application/octet-stream', {
    'ETag': `"${meta.sha256?.slice(0, 16) || meta.size}"`,
  });
}

function handleAdminReset() {
  db = emptyDB();
  seedTemplateV1();
  saveDB();
  for (const dir of [UPLOAD_DIR, PHOTO_DIR]) {
    for (const entry of fs.readdirSync(dir)) {
      fs.rmSync(path.join(dir, entry), { recursive: true, force: true });
    }
  }
  return { ok: true, resetAt: new Date().toISOString() };
}

/* ---------------- 静态托管（dist） ---------------- */

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(DIST_DIR)) return false;
  let rel = decodeURIComponent(pathname.split('?')[0]);
  if (rel === '/') rel = '/index.html';
  const filePath = path.normalize(path.join(DIST_DIR, rel));
  if (!filePath.startsWith(DIST_DIR)) {
    sendJSON(res, 403, { error: 'forbidden' });
    return true;
  }
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath).toLowerCase();
    sendBytes(res, 200, fs.readFileSync(filePath), MIME[ext] || 'application/octet-stream', {
      'Cache-Control': ext === '.html' || ext === '.webmanifest' ? 'no-cache' : 'public, max-age=3600',
    });
    return true;
  }
  // SPA / hash 路由兜底
  const index = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(index)) {
    sendBytes(res, 200, fs.readFileSync(index), MIME['.html'], { 'Cache-Control': 'no-cache' });
    return true;
  }
  return false;
}

/* ---------------- HTTP 服务 ---------------- */

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = url.pathname;

  res.on('error', () => {});
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,X-Requested-With',
      'Access-Control-Max-Age': '86400',
    });
    return res.end();
  }

  try {
    /* ---- API 路由 ---- */
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJSON(res, 200, {
        ok: true, service: 'eco-field-mock', serverVersion: 1,
        time: new Date().toISOString(),
        counts: { projects: Object.keys(db.projects).length, quadrats: Object.keys(db.quadrats).length, records: Object.keys(db.records).length, templates: Object.keys(db.templates).length },
      });
    }

    if (pathname === '/api/templates' && req.method === 'GET') {
      const templates = Object.values(db.templates).sort((a, b) => a.versionNumber - b.versionNumber);
      return sendJSON(res, 200, { templates });
    }

    if (pathname === '/api/templates' && req.method === 'POST') {
      const body = await readJSON(req);
      const t = body.template;
      if (!t?.id || !t.versionNumber || !Array.isArray(t.fields)) {
        return sendJSON(res, 400, { error: '模板缺少 id / versionNumber / fields' });
      }
      const key = `${t.id}@${t.versionNumber}`;
      db.templates[key] = { ...t, serverReceivedAt: new Date().toISOString() };
      saveDB();
      console.log(`[mock] 发布模板 ${key}《${t.name}》字段 ${t.fields.length} 项`);
      return sendJSON(res, 200, { ok: true, template: db.templates[key] });
    }

    if (pathname === '/api/sync/batch' && req.method === 'POST') {
      const body = await readJSON(req);
      const results = handleBatch(body.items);
      console.log(`[mock] batch client=${body.clientId || '?'} items=${(body.items || []).length} -> ${results.map((r) => `${r.kind}:${r.status}`).join(', ')}`);
      return sendJSON(res, 200, { ok: true, results });
    }

    let m;
    if ((m = pathname.match(/^\/api\/sync\/records\/([^/]+)$/)) && req.method === 'GET') {
      const rec = db.records[decodeURIComponent(m[1])];
      if (!rec) return sendJSON(res, 404, { error: '记录不存在' });
      return sendJSON(res, 200, { record: publicRecord(rec) });
    }

    if (pathname === '/api/sync/resolve' && req.method === 'POST') {
      const body = await readJSON(req);
      const out = handleResolve(body);
      console.log(`[mock] resolve record=${body.recordId} by=${body.samplerName || '?'} choices=${Object.keys(body.choices || {}).length} fields -> v${out.serverVersion}`);
      return sendJSON(res, 200, out);
    }

    if (pathname === '/api/photos/init' && req.method === 'POST') {
      const body = await readJSON(req);
      return sendJSON(res, 200, handlePhotoInit(body));
    }

    if ((m = pathname.match(/^\/api\/photos\/uploads\/([^/]+)\/status$/)) && req.method === 'GET') {
      const dir = chunkDir(decodeURIComponent(m[1]));
      const session = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
      return sendJSON(res, 200, { uploadId: session.uploadId, totalChunks: session.totalChunks, received: listReceivedChunks(dir, session.totalChunks) });
    }

    if ((m = pathname.match(/^\/api\/photos\/uploads\/([^/]+)\/chunks\/(\d+)$/)) && req.method === 'PUT') {
      const out = await handleChunkPut(decodeURIComponent(m[1]), m[2], req);
      return sendJSON(res, 200, out);
    }

    if ((m = pathname.match(/^\/api\/photos\/uploads\/([^/]+)\/complete$/)) && req.method === 'POST') {
      const body = await readJSON(req);
      const out = await handlePhotoComplete(decodeURIComponent(m[1]), body);
      console.log(`[mock] 照片合并完成 ${out.photoId} ${out.size}B sha=${out.sha256.slice(0, 12)}`);
      return sendJSON(res, 200, out);
    }

    if ((m = pathname.match(/^\/api\/photos\/([^/]+)$/)) && req.method === 'GET') {
      return servePhoto(decodeURIComponent(m[1]), res);
    }

    if (pathname === '/api/admin/reset' && req.method === 'POST') {
      return sendJSON(res, 200, handleAdminReset());
    }

    if (pathname.startsWith('/api/')) {
      return sendJSON(res, 404, { error: `未知 API：${req.method} ${pathname}` });
    }

    /* ---- 静态前端 ---- */
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (serveStatic(req, res, pathname)) {
        if (req.method === 'HEAD') res.end();
        return;
      }
      return sendJSON(res, 404, { error: 'not found（且未找到 dist 构建产物；先运行 npm run build）' });
    }

    return sendJSON(res, 405, { error: 'method not allowed' });
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error('[mock] 处理错误：', e);
    return sendJSON(res, status, { error: e.message || '服务器内部错误', ...(e.missing ? { missing: e.missing } : {}) });
  } finally {
    if (!pathname.startsWith('/api/photos/uploads') || req.method !== 'PUT') {
      // 访问日志（分块 PUT 太频繁，省略）
      // console.log(`${req.method} ${pathname} ${Date.now() - started}ms`);
    }
  }
});

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`[mock] 端口 ${PORT} 已被占用。可改用其他端口：PORT=41237 npm run server`);
    console.error(`[mock] 若同时用 Vite 开发，请在同步中心把接口地址改为该端口，或设置 Vite 代理目标。`);
    process.exit(1);
  }
  throw e;
});
server.listen(PORT, HOST, () => {
  console.log('────────────────────────────────────────────────────────');
  console.log(`  生态调查 · 模拟接口服务已启动`);
  console.log(`  API:      http://${HOST}:${PORT}/api/health`);
  console.log(`  数据目录: ${DATA_DIR}`);
  if (fs.existsSync(DIST_DIR)) {
    console.log(`  前端产物: http://${HOST}:${PORT}/  （已检测到 dist，单端口完整演示）`);
  } else {
    console.log(`  前端产物: 未发现 dist/（开发请另跑 npm run dev；或先 npm run build）`);
  }
  console.log('────────────────────────────────────────────────────────');
});

function shutdown() {
  console.log('\n[mock] 正在关闭…');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
