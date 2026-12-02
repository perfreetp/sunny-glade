// 本地模拟接口服务：登录态 / 学校 / 批次 / 预算 / 比价目录 / 批次明细 / 采购审核流 / 教室布局 / 客户端日志
// 零外部依赖，Node 原生 http。启动：node mock-server/server.mjs [--reset]
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { buildSeed } from './seed.mjs';

const PORT = Number(process.env.MOCK_PORT || 8180);
const HOST = process.env.MOCK_HOST || '127.0.0.1';

let state = buildSeed();
if (process.argv.includes('--reset')) {
  state = buildSeed();
  console.log('[mock] 已使用种子数据重置');
}

// ---------------- 工具 ----------------
const nowIso = () => new Date().toISOString();
const money = (n) => Math.round(n * 100) / 100;

function batchTotals(batch) {
  const items = state.items.filter((i) => i.batchId === batch.id);
  const used = money(items.reduce((s, i) => s + i.subtotal, 0));
  return { budgetTotal: batch.budgetTotal, used, remaining: money(batch.budgetTotal - used), itemCount: items.length };
}

function publicUser(u) {
  if (!u) return null;
  const { password, ...safe } = u;
  return safe;
}

function issueToken(user) {
  return Buffer.from(JSON.stringify({ uid: user.id, t: Date.now() })).toString('base64url');
}

function authUser(req) {
  const h = req.headers['authorization'] || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return null;
  try {
    const payload = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    return state.users.find((u) => u.id === payload.uid) || null;
  } catch {
    return null;
  }
}

function sendJson(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,PUT,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Client-Scope',
    'Cache-Control': 'no-store',
  });
  res.end(json);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 2_000_000) {
        reject(new Error('body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

function addLog(batchId, user, action, detail, extra = {}) {
  const entry = {
    id: `log-${randomUUID().slice(0, 8)}`, batchId, time: nowIso(),
    userId: user?.id || 'anonymous', userName: user?.name || '匿名', role: user?.role || 'anonymous',
    action, detail, ...extra,
  };
  state.logs.push(entry);
  return entry;
}

function findBatch(id) {
  return state.batches.find((b) => b.id === id);
}

function batchDetail(batch) {
  const items = state.items.filter((i) => i.batchId === batch.id)
    .sort((a, b) => a.addedAt.localeCompare(b.addedAt));
  return { ...batch, ...batchTotals(batch), items };
}

// 预算校验：返回 {ok} 或错误对象
function checkBudget(batch, nextUsed) {
  if (nextUsed > batch.budgetTotal + 1e-6) {
    const cur = batchTotals(batch);
    const shortfall = money(nextUsed - batch.budgetTotal);
    return {
      ok: false, status: 409, code: 'BUDGET_EXCEEDED',
      message: `加入后将超出预算 ${shortfall.toLocaleString('zh-CN')} 元`,
      shortfall, budgetTotal: batch.budgetTotal, remaining: cur.remaining, nextUsed: money(nextUsed),
    };
  }
  return { ok: true };
}

// ---------------- 路由 ----------------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method;

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,PUT,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Client-Scope',
    });
    return res.end();
  }

  try {
    // 健康检查
    if (path === '/api/health' && method === 'GET') {
      return sendJson(res, 200, { ok: true, service: 'edu-portal-mock', time: nowIso(), catalog: state.catalog.length });
    }

    // 登录
    if (path === '/api/auth/login' && method === 'POST') {
      const body = await readBody(req);
      const user = state.users.find((u) => u.username === String(body.username || '').trim());
      if (!user || user.password !== body.password) {
        return sendJson(res, 401, { code: 'LOGIN_FAILED', message: '账号或密码错误（演示账号见登录页）' });
      }
      const token = issueToken(user);
      console.log(`[auth] ${user.name}(${user.role}) 登录成功`);
      return sendJson(res, 200, { token, user: publicUser(user) });
    }

    // 统一登录态
    if (path === '/api/session' && method === 'GET') {
      const user = authUser(req);
      if (!user) return sendJson(res, 401, { code: 'UNAUTHORIZED', message: '未登录或登录态已失效' });
      return sendJson(res, 200, { user: publicUser(user) });
    }

    // 学校列表
    if (path === '/api/schools' && method === 'GET') {
      return sendJson(res, 200, state.schools);
    }

    // 供应商
    if (path === '/api/suppliers' && method === 'GET') {
      return sendJson(res, 200, state.suppliers);
    }

    // 目录 / 比价（支持学科、年级、品类、关键词筛选）
    if (path === '/api/catalog' && method === 'GET') {
      const category = url.searchParams.get('category') || '';
      const subject = url.searchParams.get('subject') || '';
      const grade = url.searchParams.get('grade') || '';
      const q = (url.searchParams.get('q') || '').trim().toLowerCase();
      let list = state.catalog.filter((p) => {
        if (category && p.category !== category) return false;
        if (subject && !p.subjects.includes(subject)) return false;
        if (grade && !p.grades.includes(grade)) return false;
        if (q) {
          const hay = `${p.name} ${p.spec} ${p.id} ${p.offers.map((o) => o.supplierName).join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      // 附带每家报价的最低价标记与比价摘要
      list = list.map((p) => {
        const prices = p.offers.map((o) => o.price);
        const min = Math.min(...prices);
        const max = Math.max(...prices);
        return { ...p, priceMin: min, priceMax: max, priceSpread: money(max - min),
          cheapestOfferId: p.offers.find((o) => o.price === min)?.id || null, offerCount: p.offers.length };
      });
      return sendJson(res, 200, { total: list.length, items: list });
    }

    const catalogMatch = path.match(/^\/api\/catalog\/([\w-]+)$/);
    if (catalogMatch && method === 'GET') {
      const p = state.catalog.find((x) => x.id === catalogMatch[1]);
      if (!p) return sendJson(res, 404, { code: 'NOT_FOUND', message: '教具不存在' });
      return sendJson(res, 200, p);
    }

    // 批次列表（可按学校）
    if (path === '/api/batches' && method === 'GET') {
      const schoolId = url.searchParams.get('schoolId') || '';
      let list = state.batches.filter((b) => !schoolId || b.schoolId === schoolId)
        .map((b) => batchDetail(b));
      // 当前批次排最前
      list.sort((a, b) => Number(b.current) - Number(a.current) || b.createdAt.localeCompare(a.createdAt));
      return sendJson(res, 200, { total: list.length, items: list });
    }

    const batchMatch = path.match(/^\/api\/batches\/([\w-]+)(\/(items|logs|submit|approve|reject|resubmit))?$/);
    if (batchMatch) {
      const batchId = batchMatch[1];
      const sub = batchMatch[3] || '';
      const batch = findBatch(batchId);
      if (!batch) return sendJson(res, 404, { code: 'NOT_FOUND', message: '采购批次不存在' });
      const user = authUser(req);

      // 批次详情（含明细 + 预算）
      if (!sub && method === 'GET') {
        return sendJson(res, 200, batchDetail(batch));
      }

      // 审计日志
      if (sub === 'logs' && method === 'GET') {
        const logs = state.logs.filter((l) => l.batchId === batchId).sort((a, b) => a.time.localeCompare(b.time));
        return sendJson(res, 200, { total: logs.length, items: logs });
      }

      // 新增明细（加入批次并占预算）——服务端二次预算拦截
      if (sub === 'items' && method === 'POST') {
        if (!user) return sendJson(res, 401, { code: 'UNAUTHORIZED', message: '请先登录' });
        const body = await readBody(req);
        const product = state.catalog.find((p) => p.id === body.productId);
        if (!product) return sendJson(res, 404, { code: 'NOT_FOUND', message: '教具规格不存在' });
        const offer = product.offers.find((o) => o.id === body.offerId);
        if (!offer) return sendJson(res, 400, { code: 'BAD_REQUEST', message: '供应商报价不存在' });
        const qty = Math.max(1, Math.floor(Number(body.qty) || 1));
        // 同一批次同规格同供应商已存在则累加数量
        const existing = state.items.find((i) => i.batchId === batchId && i.productId === product.id && i.offerId === offer.id);
        const nextQty = (existing?.qty || 0) + qty;
        const nextUsed = money(batchTotals(batch).used + (existing ? offer.price * qty : offer.price * qty));
        const budgetCheck = checkBudget(batch, nextUsed);
        if (!budgetCheck.ok) {
          addLog(batchId, user, 'budget_blocked',
            `加入 ${product.name} ×${qty}（${offer.supplierName}）被预算拦截：${budgetCheck.message}`,
            { shortfall: budgetCheck.shortfall, productId: product.id, offerId: offer.id, qty });
          return sendJson(res, budgetCheck.status, budgetCheck);
        }
        if (existing) {
          existing.qty = nextQty;
          existing.subtotal = money(existing.unitPrice * nextQty);
        } else {
          const item = {
            id: `bi-${randomUUID().slice(0, 8)}`, batchId, productId: product.id, productName: product.name,
            category: product.category, unit: product.unit, spec: product.spec, footprint: product.footprint,
            offerId: offer.id, supplierId: offer.supplierId, supplierName: offer.supplierName,
            unitPrice: offer.price, qty, subtotal: money(offer.price * qty),
            addedBy: user.name, addedById: user.id, addedAt: nowIso(),
          };
          state.items.push(item);
        }
        addLog(batchId, user, 'item_added',
          `加入批次：${product.name} ×${qty} ${product.unit}，供应商「${offer.supplierName}」，单价 ${offer.price} 元，小计 ${money(offer.price * qty).toLocaleString('zh-CN')} 元`);
        return sendJson(res, 201, batchDetail(batch));
      }

      const itemMatch = path.match(/^\/api\/batches\/([\w-]+)\/items\/([\w-]+)$/);
      if (itemMatch && (method === 'PATCH' || method === 'DELETE')) {
        const item = state.items.find((i) => i.id === itemMatch[2] && i.batchId === batchId);
        if (!item) return sendJson(res, 404, { code: 'NOT_FOUND', message: '明细不存在' });
        if (!user) return sendJson(res, 401, { code: 'UNAUTHORIZED', message: '请先登录' });
        if (method === 'DELETE') {
          state.items = state.items.filter((i) => i.id !== item.id);
          addLog(batchId, user, 'item_removed', `移出批次：${item.productName} ×${item.qty}（${item.supplierName}）`);
          return sendJson(res, 200, batchDetail(batch));
        }
        const body = await readBody(req);
        const qty = Math.max(1, Math.floor(Number(body.qty) || item.qty));
        const nextUsed = money(batchTotals(batch).used - item.subtotal + item.unitPrice * qty);
        const budgetCheck = checkBudget(batch, nextUsed);
        if (!budgetCheck.ok) {
          addLog(batchId, user, 'budget_blocked', `修改 ${item.productName} 数量为 ${qty} 被预算拦截：${budgetCheck.message}`,
            { shortfall: budgetCheck.shortfall });
          return sendJson(res, budgetCheck.status, budgetCheck);
        }
        item.qty = qty;
        item.subtotal = money(item.unitPrice * qty);
        addLog(batchId, user, 'item_updated', `调整数量：${item.productName}（${item.supplierName}）→ ${qty} ${item.unit}`);
        return sendJson(res, 200, batchDetail(batch));
      }

      // 总务提交
      if (sub === 'submit' && method === 'POST') {
        if (!user) return sendJson(res, 401, { code: 'UNAUTHORIZED', message: '请先登录' });
        if (user.role !== 'school_general') {
          return sendJson(res, 403, { code: 'FORBIDDEN_ROLE', message: '只有学校总务处可以提交采购单（教务处可选型与布局，提交请切换总务账号 z w c）' });
        }
        if (!['draft', 'rejected'].includes(batch.status)) {
          return sendJson(res, 409, { code: 'INVALID_STATUS', message: `当前批次状态为「${batch.status}」，不能提交` });
        }
        const body = await readBody(req);
        const wasRejected = batch.status === 'rejected';
        batch.status = 'submitted';
        batch.submitNote = body.note || batch.submitNote || '';
        batch.submittedAt = nowIso();
        if (wasRejected) {
          addLog(batchId, user, 'resubmitted', `总务处按退回原因修改后重新提交审核${body.note ? `；说明：${body.note}` : ''}`, { note: body.note || '' });
        } else {
          addLog(batchId, user, 'submitted', `总务处提交采购单至区教育装备中心审核${body.note ? `；备注：${body.note}` : ''}`, { note: body.note || '' });
        }
        return sendJson(res, 200, batchDetail(batch));
      }

      // 装备中心审核通过
      if (sub === 'approve' && method === 'POST') {
        if (!user) return sendJson(res, 401, { code: 'UNAUTHORIZED', message: '请先登录' });
        if (user.role !== 'center_admin') {
          return sendJson(res, 403, { code: 'FORBIDDEN_ROLE', message: '只有区教育装备中心审核员可以审核' });
        }
        if (batch.status !== 'submitted') {
          return sendJson(res, 409, { code: 'INVALID_STATUS', message: '只有「待审核」的采购单可以审核' });
        }
        const body = await readBody(req);
        batch.status = 'approved';
        batch.approveNote = body.note || '同意采购';
        batch.approvedAt = nowIso();
        addLog(batchId, user, 'approved', `装备中心审核通过${body.note ? `；意见：${body.note}` : ''}`, { note: body.note || '' });
        return sendJson(res, 200, batchDetail(batch));
      }

      // 装备中心退回（必须填原因）
      if (sub === 'reject' && method === 'POST') {
        if (!user) return sendJson(res, 401, { code: 'UNAUTHORIZED', message: '请先登录' });
        if (user.role !== 'center_admin') {
          return sendJson(res, 403, { code: 'FORBIDDEN_ROLE', message: '只有区教育装备中心审核员可以退回' });
        }
        if (batch.status !== 'submitted') {
          return sendJson(res, 409, { code: 'INVALID_STATUS', message: '只有「待审核」的采购单可以退回' });
        }
        const body = await readBody(req);
        const reason = String(body.reason || '').trim();
        if (!reason) return sendJson(res, 400, { code: 'REASON_REQUIRED', message: '退回必须填写原因' });
        batch.status = 'rejected';
        batch.rejectReason = reason;
        batch.rejectedAt = nowIso();
        addLog(batchId, user, 'rejected', `装备中心审核退回，退回原因：${reason}`, { reason });
        return sendJson(res, 200, batchDetail(batch));
      }
    }

    // 教室布局：读取
    const layoutMatch = path.match(/^\/api\/layouts\/([\w-]+)$/);
    if (layoutMatch && method === 'GET') {
      const doc = state.layouts.find((l) => l.batchId === layoutMatch[1]);
      return sendJson(res, 200, doc || { batchId: layoutMatch[1], rooms: [], updatedAt: null });
    }
    if (layoutMatch && method === 'PUT') {
      const user = authUser(req);
      if (!user) return sendJson(res, 401, { code: 'UNAUTHORIZED', message: '请先登录' });
      const body = await readBody(req);
      const rooms = Array.isArray(body.rooms) ? body.rooms : [];
      let doc = state.layouts.find((l) => l.batchId === layoutMatch[1]);
      if (!doc) {
        doc = { batchId: layoutMatch[1], rooms: [], updatedAt: null };
        state.layouts.push(doc);
      }
      doc.rooms = rooms;
      doc.updatedAt = nowIso();
      addLog(layoutMatch[1], user, 'layout_saved', `保存教室布局：${rooms.length} 间教室、${rooms.reduce((s, r) => s + (r.instances?.length || 0), 0)} 件教具摆放`);
      return sendJson(res, 200, { ok: true, updatedAt: doc.updatedAt });
    }

    // 教室平面元数据（每所学校的房间尺寸/门）
    if (path === '/api/rooms' && method === 'GET') {
      const schoolId = url.searchParams.get('schoolId') || 'sch-syxx';
      return sendJson(res, 200, state.roomsBySchool[schoolId] || []);
    }

    // 客户端日志（远程容器加载失败等）
    if (path === '/api/client-logs' && method === 'POST') {
      const body = await readBody(req);
      const entry = { id: randomUUID(), time: nowIso(), ...body };
      state.clientLogs.push(entry);
      if (state.clientLogs.length > 500) state.clientLogs.shift();
      const line = `[client-log][${body.level || 'info'}][${body.scope || 'unknown'}] ${body.message || ''}`;
      if (body.level === 'error') console.error(line, body.detail ? JSON.stringify(body.detail).slice(0, 500) : '');
      else console.log(line);
      return sendJson(res, 200, { ok: true });
    }
    if (path === '/api/client-logs' && method === 'GET') {
      return sendJson(res, 200, { total: state.clientLogs.length, items: state.clientLogs.slice(-100).reverse() });
    }

    // 重置种子
    if (path === '/api/reset' && method === 'POST') {
      state = buildSeed();
      console.log('[mock] 数据已通过 API 重置');
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { code: 'NOT_FOUND', message: `无此接口：${method} ${path}` });
  } catch (err) {
    console.error('[mock] 处理请求出错:', err);
    return sendJson(res, 500, { code: 'INTERNAL', message: err.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[mock] 教具门户模拟接口服务已启动: http://${HOST}:${PORT}`);
  console.log(`[mock] 演示账号: center/123456(装备中心)  zwc/123456(一小总务)  jwc/123456(一小教务)  zwc2/123456(二小总务)`);
});
