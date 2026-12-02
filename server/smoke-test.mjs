/**
 * 模拟接口端到端冒烟测试：自动在 8799 端口、临时数据目录启动 mock-server，
 * 验证：健康检查 / 模板版本发布 / 批量同步版本号比对 / 双人冲突返回 /
 *       字段级裁决合并 / 照片分块上传与断点续传 / 哈希完整性 / 管理重置。
 * 运行：npm run test:api
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { TEMPLATE_V1 } from '../src/lib/domain.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER = path.join(__dirname, 'mock-server.mjs');
const PORT = '8799';
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'eco-smoke-'));

let passed = 0;
let failed = 0;
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  ✅ ${name}`); }
  else { failed++; console.error(`  ❌ ${name} ${extra}`); }
}
async function j(method, p, body, raw) {
  const res = await fetch(BASE + p, {
    method,
    headers: raw ? { 'Content-Type': 'application/octet-stream' } : { 'Content-Type': 'application/json' },
    body: raw ? body : body ? JSON.stringify(body) : undefined,
  });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data };
}

async function waitReady() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await j('GET', '/api/health');
      if (r.status === 200 && r.data.ok) return;
    } catch { /* 等待 */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('mock server 启动超时');
}

const server = spawn(process.execPath, [SERVER], {
  env: { ...process.env, PORT, HOST: '127.0.0.1', DATA_DIR },
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stdout.on('data', (d) => process.env.VERBOSE_SERVER && process.stdout.write(`[srv] ${d}`));
server.stderr.on('data', (d) => process.stderr.write(`[srv-err] ${d}`));

function killServer() {
  try { server.kill(); } catch { /* ignore */ }
}
process.on('exit', killServer);

try {
  await waitReady();
  console.log('\n[1] 健康检查与内置模板');
  let h = await j('GET', '/api/health');
  check('health ok', h.data.ok === true, JSON.stringify(h.data));
  let tpls = await j('GET', '/api/templates');
  check('内置模板 v1 已播种', tpls.data.templates.some((t) => t.id === 'veg-survey' && t.versionNumber === 1));

  console.log('\n[2] 模板新版本发布（版本号比对基础）');
  const tplV2 = {
    ...TEMPLATE_V1,
    version: '1.1.0', versionNumber: 2, status: 'published',
    releasedAt: new Date().toISOString(), changelog: '冒烟测试新增枯落物盖度',
    fields: [...TEMPLATE_V1.fields, { key: 'litterCover', label: '枯落物盖度', type: 'number', required: true, min: 0, max: 100, unit: '%' }],
  };
  let pub = await j('POST', '/api/templates', { template: tplV2 });
  check('发布 v2 返回 200', pub.status === 200 && pub.data.template.versionNumber === 2);
  tpls = await j('GET', '/api/templates');
  check('模板列表含 v1/v2', tpls.data.templates.length >= 2 && tpls.data.templates.some((t) => t.versionNumber === 2));

  console.log('\n[3] 批量同步：项目/样方/记录（采样员 A 李梅）');
  const recA0 = {
    id: 'rec-smoke-1', projectId: 'proj-smoke', quadratId: 'quad-smoke-1',
    templateId: 'veg-survey', templateVersionNumber: 1, templateVersion: '1.0.0',
    samplerId: 'u-li-mei', samplerName: '李梅',
    createdAt: '2026-12-03T01:00:00.000Z', updatedAt: '2026-12-03T01:00:00.000Z',
    values: { weather: '多云', vegetationCover: 62, soilLayers: [{ thickness: 12, color: '暗棕' }], surfacePhoto: 'photo-smoke' },
  };
  let batch = await j('POST', '/api/sync/batch', {
    clientId: 'client-A',
    items: [
      { kind: 'project', id: 'proj-smoke', baseVersion: 0, payload: { id: 'proj-smoke', name: '冒烟项目', code: 'SMOKE-1' } },
      { kind: 'quadrat', id: 'quad-smoke-1', baseVersion: 0, payload: { id: 'quad-smoke-1', projectId: 'proj-smoke', code: 'Q-1', name: '冒烟样方' } },
      { kind: 'record', id: 'rec-smoke-1', baseVersion: 0, payload: recA0 },
    ],
  });
  check('批量返回 3 项结果', batch.data.results?.length === 3);
  const recResult = batch.data.results.find((r) => r.id === 'rec-smoke-1');
  check('记录首次接受为 v1', recResult.status === 'accepted' && recResult.serverVersion === 1, JSON.stringify(recResult));

  console.log('\n[4] 采样员 B 王强基于 v1 修改同一记录并同步 → 服务端 v2');
  const recB = {
    ...recA0,
    samplerId: 'u-wang-qiang', samplerName: '王强',
    updatedAt: '2026-12-03T02:00:00.000Z',
    values: { ...recA0.values, weather: '阴', vegetationCover: 74, soilLayers: [{ thickness: 15, color: '黄棕' }] },
  };
  batch = await j('POST', '/api/sync/batch', {
    clientId: 'client-B',
    items: [{ kind: 'record', id: 'rec-smoke-1', baseVersion: 1, payload: recB }],
  });
  const bRes = batch.data.results[0];
  check('B 的修改被接受为 v2', bRes.status === 'accepted' && bRes.serverVersion === 2, JSON.stringify(bRes));

  console.log('\n[5] A 基于陈旧 v1 再推送 → 版本号比对返回 conflict 与服务端快照');
  const recA1 = {
    ...recA0,
    updatedAt: '2026-12-03T03:00:00.000Z',
    values: { ...recA0.values, vegetationCover: 68, notes: 'A 的本机修改' },
  };
  batch = await j('POST', '/api/sync/batch', {
    clientId: 'client-A',
    items: [{ kind: 'record', id: 'rec-smoke-1', baseVersion: 1, payload: recA1 }],
  });
  const cRes = batch.data.results[0];
  check('陈旧基线被拦截为 conflict', cRes.status === 'conflict', JSON.stringify(cRes));
  check('冲突携带服务端 v2 快照（B 的盖度 74）', cRes.serverRecord?.version === 2 && cRes.serverRecord.values.vegetationCover === 74);
  check('冲突快照含对方采样员', cRes.serverRecord?.samplerName === '王强');

  console.log('\n[6] 逐字段裁决：盖度保留 A(68)，天气/土壤保留 B');
  const merged = { ...recB.values, vegetationCover: 68 };
  const resolve = await j('POST', '/api/sync/resolve', {
    recordId: 'rec-smoke-1', clientId: 'client-A',
    samplerId: 'u-li-mei', samplerName: '李梅',
    choices: { vegetationCover: 'local', weather: 'server', soilLayers: 'server' },
    mergedValues: merged, baseVersion: 2,
  });
  check('裁决合并返回 v3', resolve.status === 200 && resolve.data.record.version === 3, JSON.stringify(resolve.data));
  check('合并后盖度=68（A）', resolve.data.record.values.vegetationCover === 68);
  check('合并后天气=阴（B）', resolve.data.record.values.weather === '阴');
  check('合并后土壤颜色=黄棕（B）', resolve.data.record.values.soilLayers[0].color === '黄棕');
  const got = await j('GET', '/api/sync/records/rec-smoke-1');
  check('GET 记录与裁决一致', got.data.record?.version === 3 && got.data.record.values.vegetationCover === 68);

  console.log('\n[7] 照片分块上传 + 断点续传 + 哈希校验');
  const photoBytes = crypto.randomBytes(300 * 1024 + 123);
  const photoSha = crypto.createHash('sha256').update(photoBytes).digest('hex');
  const chunkSize = 64 * 1024;
  const totalChunks = Math.ceil(photoBytes.length / chunkSize);
  const init = await j('POST', '/api/photos/init', { photoId: 'photo-smoke', size: photoBytes.length, chunkSize, totalChunks, name: 'photo-smoke.bin', type: 'application/octet-stream' });
  check('init 返回 uploadId', !!init.data.uploadId, JSON.stringify(init.data));
  const uidUp = init.data.uploadId;

  async function putChunk(i, buf) {
    const r = await fetch(`${BASE}/api/photos/uploads/${uidUp}/chunks/${i}`, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: buf });
    return r.json();
  }
  // 先传 0、1 两块后中断
  await putChunk(0, photoBytes.subarray(0, chunkSize));
  await putChunk(1, photoBytes.subarray(chunkSize, chunkSize * 2));
  const status1 = await j('GET', `/api/photos/uploads/${uidUp}/status`);
  check('中断后服务端已收块为 [0,1]', JSON.stringify(status1.data.received) === JSON.stringify([0, 1]), JSON.stringify(status1.data));
  // 续传剩余块（客户端依据 status 跳过已传）
  const received = new Set(status1.data.received);
  for (let i = 0; i < totalChunks; i++) {
    if (received.has(i)) continue;
    await putChunk(i, photoBytes.subarray(i * chunkSize, Math.min((i + 1) * chunkSize, photoBytes.length)));
  }
  const complete = await j('POST', `/api/photos/uploads/${uidUp}/complete`, { photoId: 'photo-smoke', totalChunks, size: photoBytes.length });
  check('complete 成功', complete.status === 200 && complete.data.size === photoBytes.length, JSON.stringify(complete.data));
  check('合并文件 SHA256 与原始一致（分块顺序正确）', complete.data.sha256 === photoSha, `${complete.data.sha256} vs ${photoSha}`);
  const photoGet = await fetch(`${BASE}/api/photos/photo-smoke`);
  const downloaded = Buffer.from(await photoGet.arrayBuffer());
  check('GET 照片字节完整', downloaded.equals(photoBytes));

  console.log('\n[8] 缺块 complete 应被拒绝（409）');
  const init2 = await j('POST', '/api/photos/init', { photoId: 'photo-smoke-2', size: 1000, chunkSize: 100, totalChunks: 10, type: 'image/jpeg' });
  await j('POST', `/api/photos/uploads/${init2.data.uploadId}/complete`, { photoId: 'photo-smoke-2', totalChunks: 10 });
  // 上面的 j 会拿到 409（j 不抛错）
  const miss = await j('POST', `/api/photos/uploads/${init2.data.uploadId}/complete`, { photoId: 'photo-smoke-2', totalChunks: 10 });
  check('缺块合并返回 409', miss.status === 409 && Array.isArray(miss.data.missing) && miss.data.missing.length === 10, `status=${miss.status}`);

  console.log('\n[9] 管理重置');
  const reset = await j('POST', '/api/admin/reset', {});
  check('reset ok', reset.data.ok === true);
  h = await j('GET', '/api/health');
  check('重置后记录数为 0', h.data.counts.records === 0, JSON.stringify(h.data.counts));
  tpls = await j('GET', '/api/templates');
  check('重置后内置模板仍在', tpls.data.templates.some((t) => t.id === 'veg-survey' && t.versionNumber === 1));

  console.log(`\n════════ 冒烟测试结果：${passed} 通过，${failed} 失败 ════════`);
} catch (e) {
  failed++;
  console.error('冒烟测试异常：', e);
} finally {
  killServer();
  try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch { /* ignore */ }
  setTimeout(() => process.exit(failed ? 1 : 0), 300);
}
