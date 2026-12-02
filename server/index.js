import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db from './db.js';
import { seedIfEmpty, snapshot } from './seed.js';
import { cascade, findConflicts, findNextFreeSlot, diffSnapshots } from '../shared/schedule.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 8090;
const DIST = path.join(__dirname, '..', 'web', 'dist');

seedIfEmpty();

/* ---------- 工具 ---------- */
const stepOut = (r) => ({
  id: r.id, planId: r.plan_id, name: r.name, type: r.type,
  start: r.start_min, duration: r.duration_min, resourceId: r.resource_id,
  locked: !!r.locked, actualStart: r.actual_start_min, actualDuration: r.actual_duration_min,
});

function getPlanData(planId) {
  const plan = db.prepare('SELECT * FROM plans WHERE id=?').get(planId);
  if (!plan) return null;
  const resources = db.prepare('SELECT * FROM resources WHERE plan_id=? ORDER BY kind, id').all(planId);
  const steps = db.prepare('SELECT * FROM steps WHERE plan_id=? ORDER BY start_min').all(planId).map(stepOut);
  const deps = db.prepare('SELECT d.step_id AS stepId, d.depends_on AS dependsOn FROM deps d JOIN steps s ON s.id=d.step_id WHERE s.plan_id=?').all(planId);
  return { plan, resources, steps, deps };
}

function send(res, code, data) {
  const body = JSON.stringify(data);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let buf = '';
    req.on('data', (c) => { buf += c; if (buf.length > 5e6) req.destroy(); });
    req.on('end', () => { try { resolve(buf ? JSON.parse(buf) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };

/* ---------- 路由 ---------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    // 计划列表
    if (p === '/api/plans' && req.method === 'GET') {
      return send(res, 200, db.prepare('SELECT * FROM plans ORDER BY id').all());
    }

    let m;
    // 计划全量数据
    if ((m = p.match(/^\/api\/plans\/(\d+)$/)) && req.method === 'GET') {
      const data = getPlanData(+m[1]);
      return data ? send(res, 200, data) : send(res, 404, { error: 'plan not found' });
    }

    // 批量更新（拖拽落库）：body { changes: [{id, start, duration, resourceId}] }
    if ((m = p.match(/^\/api\/plans\/(\d+)\/batch-update$/)) && req.method === 'POST') {
      const planId = +m[1];
      const plan = db.prepare('SELECT * FROM plans WHERE id=?').get(planId);
      if (!plan) return send(res, 404, { error: 'plan not found' });
      if (plan.status === 'frozen') return send(res, 409, { error: '计划已冻结，不可修改' });
      const body = await readBody(req);
      const up = db.prepare('UPDATE steps SET start_min=?, duration_min=?, resource_id=? WHERE id=? AND plan_id=?');
      db.exec('BEGIN');
      try {
        for (const c of body.changes || []) {
          up.run(Math.round(c.start), Math.round(c.duration), Math.round(c.resourceId), c.id, planId);
        }
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      const data = getPlanData(planId);
      return send(res, 200, { ok: true, conflicts: findConflicts(data.steps).length, steps: data.steps });
    }

    // 服务端重算（换仪器/换时段）：body { changes:[...] } -> 返回级联后的全部变更（不落库）
    if ((m = p.match(/^\/api\/plans\/(\d+)\/recalc$/)) && req.method === 'POST') {
      const data = getPlanData(+m[1]);
      if (!data) return send(res, 404, { error: 'plan not found' });
      const body = await readBody(req);
      const direct = new Map((body.changes || []).map((c) => [c.id, c]));
      const result = cascade(data.steps, data.deps, direct);
      const changes = [...result.changes.entries()].map(([id, v]) => ({ id, ...v }));
      return send(res, 200, {
        changes,
        clamped: result.clamped,
        blockedBy: result.blockedBy ? { id: result.blockedBy.id, name: result.blockedBy.name } : null,
      });
    }

    // 自动找空闲时段：body { stepId, fromStart, resourceId? }
    if ((m = p.match(/^\/api\/plans\/(\d+)\/find-slot$/)) && req.method === 'POST') {
      const data = getPlanData(+m[1]);
      const body = await readBody(req);
      const step = data.steps.find((s) => s.id === body.stepId);
      if (!step) return send(res, 404, { error: 'step not found' });
      const probe = { ...step, resourceId: body.resourceId ?? step.resourceId };
      const start = findNextFreeSlot(probe, data.steps, body.fromStart ?? step.start);
      return send(res, 200, { start });
    }

    // 提交审核：快照当前排程为待审版本
    if ((m = p.match(/^\/api\/plans\/(\d+)\/submit$/)) && req.method === 'POST') {
      const planId = +m[1];
      const plan = db.prepare('SELECT * FROM plans WHERE id=?').get(planId);
      if (!plan) return send(res, 404, { error: 'plan not found' });
      if (plan.status === 'frozen') return send(res, 409, { error: '计划已冻结' });
      const data = getPlanData(planId);
      const conflictCount = findConflicts(data.steps).length;
      const vid = snapshot(planId, 'pending');
      db.prepare('UPDATE versions SET conflict_count=? WHERE id=?').run(conflictCount, vid);
      db.prepare("UPDATE plans SET status='reviewing' WHERE id=?").run(planId);
      return send(res, 200, { ok: true, versionId: vid, conflictCount });
    }

    // 版本列表
    if ((m = p.match(/^\/api\/plans\/(\d+)\/versions$/)) && req.method === 'GET') {
      const rows = db.prepare('SELECT * FROM versions WHERE plan_id=? ORDER BY idx DESC').all(+m[1]);
      return send(res, 200, rows);
    }

    // 版本对比（与上一版本 diff + 冲突对比）
    if ((m = p.match(/^\/api\/versions\/(\d+)\/diff$/)) && req.method === 'GET') {
      const ver = db.prepare('SELECT * FROM versions WHERE id=?').get(+m[1]);
      if (!ver) return send(res, 404, { error: 'version not found' });
      const prev = db.prepare('SELECT * FROM versions WHERE plan_id=? AND idx<? ORDER BY idx DESC LIMIT 1').get(ver.plan_id, ver.idx);
      const cur = db.prepare('SELECT * FROM version_steps WHERE version_id=?').all(ver.id);
      const before = prev ? db.prepare('SELECT * FROM version_steps WHERE version_id=?').all(prev.id) : [];
      const diffs = diffSnapshots(before, cur);
      const resRows = db.prepare('SELECT id, name FROM resources WHERE plan_id=?').all(ver.plan_id);
      const resName = Object.fromEntries(resRows.map((r) => [r.id, r.name]));
      for (const d of diffs) {
        if (d.field === '资源') { d.before = resName[d.before] || d.before; d.after = resName[d.after] || d.after; }
      }
      // 冲突数对比
      const toSteps = (rows) => rows.map((r) => ({ id: r.step_id, start: r.start_min, duration: r.duration_min, resourceId: r.resource_id }));
      const beforeConflicts = prev ? findConflicts(toSteps(before)).length : 0;
      return send(res, 200, {
        version: ver, prevVersion: prev || null, diffs,
        conflictsBefore: beforeConflicts, conflictsAfter: ver.conflict_count,
      });
    }

    // 审核通过：冻结计划 + 生成执行清单
    if ((m = p.match(/^\/api\/versions\/(\d+)\/approve$/)) && req.method === 'POST') {
      const ver = db.prepare('SELECT * FROM versions WHERE id=?').get(+m[1]);
      if (!ver) return send(res, 404, { error: 'version not found' });
      db.exec('BEGIN');
      try {
        db.prepare("UPDATE versions SET status='approved' WHERE id=?").run(ver.id);
        db.prepare("UPDATE plans SET status='frozen', review_comment=NULL WHERE id=?").run(ver.plan_id);
        db.prepare('DELETE FROM checklist WHERE plan_id=?').run(ver.plan_id);
        const rows = db.prepare(
          'SELECT s.*, r.name AS rname FROM steps s JOIN resources r ON r.id=s.resource_id WHERE s.plan_id=? ORDER BY s.start_min'
        ).all(ver.plan_id);
        const ins = db.prepare(
          'INSERT INTO checklist (plan_id, seq, day, step_id, step_name, type, resource_name, start_min, duration_min) VALUES (?,?,?,?,?,?,?,?,?)'
        );
        rows.forEach((r, i) => {
          ins.run(ver.plan_id, i + 1, Math.floor(r.start_min / 1440), r.id, r.name, r.type, r.rname, r.start_min, r.duration_min);
        });
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      return send(res, 200, { ok: true });
    }

    // 审核退回
    if ((m = p.match(/^\/api\/versions\/(\d+)\/reject$/)) && req.method === 'POST') {
      const ver = db.prepare('SELECT * FROM versions WHERE id=?').get(+m[1]);
      if (!ver) return send(res, 404, { error: 'version not found' });
      const body = await readBody(req);
      db.exec('BEGIN');
      try {
        db.prepare("UPDATE versions SET status='rejected', comment=? WHERE id=?").run(body.comment || '', ver.id);
        db.prepare("UPDATE plans SET status='editing', review_comment=? WHERE id=?").run(body.comment || '', ver.plan_id);
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      return send(res, 200, { ok: true });
    }

    // 执行清单
    if ((m = p.match(/^\/api\/plans\/(\d+)\/checklist$/)) && req.method === 'GET') {
      const rows = db.prepare('SELECT * FROM checklist WHERE plan_id=? ORDER BY seq').all(+m[1]);
      return send(res, 200, rows);
    }

    // 勾选清单项
    if ((m = p.match(/^\/api\/checklist\/(\d+)$/)) && req.method === 'PATCH') {
      const body = await readBody(req);
      db.prepare('UPDATE checklist SET done=? WHERE id=?').run(body.done ? 1 : 0, +m[1]);
      return send(res, 200, { ok: true });
    }

    // 录入实际执行时间（偏差）
    if ((m = p.match(/^\/api\/steps\/(\d+)\/actual$/)) && req.method === 'PATCH') {
      const body = await readBody(req);
      db.prepare('UPDATE steps SET actual_start_min=?, actual_duration_min=? WHERE id=?')
        .run(body.actualStart ?? null, body.actualDuration ?? null, +m[1]);
      return send(res, 200, { ok: true });
    }

    // API 404
    if (p.startsWith('/api/')) return send(res, 404, { error: 'not found' });

    // 静态文件（前端构建产物）
    let file = path.join(DIST, p === '/' ? 'index.html' : p);
    if (!file.startsWith(DIST)) { res.writeHead(403); return res.end(); }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end('frontend not built: run `npm run build` in web/'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    console.error(e);
    send(res, 500, { error: String(e.message || e) });
  }
});

server.listen(PORT, () => console.log(`[server] http://localhost:${PORT}`));
