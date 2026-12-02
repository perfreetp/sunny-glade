import express from 'express';
import { db, buildSnapshot } from './db.js';
import {
  issueTokens, rotateRefreshToken, revokeSession,
  authRequired, roleRequired,
} from './auth.js';
import { DEMO_CONFIG, ORDER_STATUS, ROLES } from './config.js';

export const authRouter = express.Router();
export const apiRouter = express.Router();

const now = () => Date.now();
const nowSec = () => Math.floor(Date.now() / 1000);

function badRequest(res, message) {
  return res.status(400).json({ code: 'BAD_REQUEST', message });
}
function notFound(res, message = '资源不存在') {
  return res.status(404).json({ code: 'NOT_FOUND', message });
}

function bumpMasterEpoch() {
  db.prepare("INSERT INTO kv(key,value) VALUES('master_epoch','2') ON CONFLICT(key) DO UPDATE SET value=value+1").run();
}
function masterEpoch() {
  return Number(db.prepare("SELECT value FROM kv WHERE key='master_epoch'").get()?.value || 1);
}

// ================= 认证 =================
authRouter.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE username=?').get(username || '');
  if (!user || user.password !== password) {
    return res.status(401).json({ code: 'LOGIN_FAILED', message: '账号或密码错误' });
  }
  res.json(issueTokens(user));
});

authRouter.post('/refresh', (req, res) => {
  const refreshToken = (req.body && req.body.refreshToken) || req.headers['x-refresh-token'];
  const tokens = rotateRefreshToken(refreshToken);
  if (!tokens) {
    return res.status(401).json({ code: 'REFRESH_INVALID', message: '刷新令牌失效，请重新登录' });
  }
  res.json(tokens);
});

authRouter.post('/logout', (req, res) => {
  const refreshToken = (req.body && req.body.refreshToken) || req.headers['x-refresh-token'];
  if (refreshToken) revokeSession(refreshToken);
  res.json({ ok: true });
});

// ================= 演示控制 =================
apiRouter.get('/demo/config', authRequired, (req, res) => {
  res.json({ ...DEMO_CONFIG, masterEpoch: masterEpoch() });
});

apiRouter.put('/demo/config', authRequired, (req, res) => {
  const { latencyMs, accessTokenTtlSec, jitterMs } = req.body || {};
  if (latencyMs) Object.assign(DEMO_CONFIG.latencyMs, latencyMs);
  if (Number.isFinite(accessTokenTtlSec)) DEMO_CONFIG.accessTokenTtlSec = Number(accessTokenTtlSec);
  if (Number.isFinite(jitterMs)) DEMO_CONFIG.jitterMs = Number(jitterMs);
  res.json({ ...DEMO_CONFIG, masterEpoch: masterEpoch() });
});

// 让当前用户已签发的 access token 立即失效（演示 401 → 排队刷新 → 顺序重放）
apiRouter.post('/demo/expire-token', authRequired, (req, res) => {
  db.prepare("INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
    .run(`force_expire:${req.user.id}`, String(nowSec()));
  res.json({ ok: true, message: '当前登录态已被置为过期，下一次业务请求将触发刷新流程' });
});

// ================= 基础数据（带缓存版本号） =================
// 所有响应都带缓存版本号。必须在 res 实际发送时动态读取（不能用前置中间件静态 setHeader），
// 否则同一次请求内部 bumpMasterEpoch() 推进的新版本号无法反映到本次响应头
apiRouter.use((req, res, next) => {
  const originalSend = res.send.bind(res);
  res.send = (body) => {
    res.setHeader('X-Cache-Version', String(masterEpoch()));
    return originalSend(body);
  };
  next();
});

apiRouter.get('/meta', authRequired, (req, res) => {
  res.json({
    overBudgetRatio: DEMO_CONFIG.overBudgetRatio,
    subjects: db.prepare('SELECT id,name,sort FROM subjects ORDER BY sort').all(),
    grades: db.prepare('SELECT id,name,stage,sort FROM grades ORDER BY sort').all(),
    classSizes: db.prepare('SELECT id,code,name,min,max,sort FROM class_sizes ORDER BY sort').all(),
    suppliers: db.prepare('SELECT id,name,contact,phone FROM suppliers ORDER BY id').all(),
  });
});

apiRouter.get('/aids', authRequired, (req, res) => {
  const { subjectId, gradeId, classSizeId, q } = req.query;
  const where = ['a.active=1'];
  const params = [];
  if (subjectId) { where.push('a.subject_id=?'); params.push(Number(subjectId)); }
  if (gradeId) { where.push('a.grade_id=?'); params.push(Number(gradeId)); }
  if (classSizeId) { where.push('a.class_size_id=?'); params.push(Number(classSizeId)); }
  if (q) { where.push('a.name LIKE ?'); params.push(`%${q}%`); }
  const rows = db.prepare(`
    SELECT a.*, s.name subject_name, g.name grade_name, c.name class_size_name
    FROM aids a
    JOIN subjects s ON s.id=a.subject_id
    JOIN grades g ON g.id=a.grade_id
    JOIN class_sizes c ON c.id=a.class_size_id
    WHERE ${where.join(' AND ')}
    ORDER BY a.id`).all(...params);
  res.json({ items: rows, total: rows.length });
});

function loadAidDetail(aidId) {
  const aid = db.prepare(`
    SELECT a.*, s.name subject_name, g.name grade_name, c.name class_size_name
    FROM aids a
    JOIN subjects s ON s.id=a.subject_id
    JOIN grades g ON g.id=a.grade_id
    JOIN class_sizes c ON c.id=a.class_size_id
    WHERE a.id=? AND a.active=1`).get(aidId);
  if (!aid) return null;
  const quotes = db.prepare(`
    SELECT q.*, sp.name supplier_name, sp.contact supplier_contact, sp.phone supplier_phone
    FROM quotes q JOIN suppliers sp ON sp.id=q.supplier_id
    WHERE q.aid_id=? ORDER BY q.unit_price`).all(aidId);
  return { ...aid, quotes };
}

apiRouter.get('/aids/:id', authRequired, (req, res) => {
  const detail = loadAidDetail(Number(req.params.id));
  if (!detail) return notFound(res);
  res.json(detail);
});

// 基础数据维护：修改后推进缓存版本号，客户端缓存整体失效
apiRouter.put('/aids/:id', authRequired, roleRequired(ROLES.APPROVER), (req, res) => {
  const aidId = Number(req.params.id);
  const aid = db.prepare('SELECT * FROM aids WHERE id=?').get(aidId);
  if (!aid) return notFound(res);
  const { name, spec, budgetPrice } = req.body || {};
  db.prepare('UPDATE aids SET name=?, spec=?, budget_price=?, updated_at=? WHERE id=?')
    .run(name ?? aid.name, spec ?? aid.spec, Number(budgetPrice ?? aid.budget_price), now(), aidId);
  bumpMasterEpoch();
  res.json(loadAidDetail(aidId));
});

apiRouter.put('/quotes/:id', authRequired, roleRequired(ROLES.APPROVER), (req, res) => {
  const quoteId = Number(req.params.id);
  const quote = db.prepare('SELECT * FROM quotes WHERE id=?').get(quoteId);
  if (!quote) return notFound(res);
  const { unitPrice, leadDays, warrantyYears } = req.body || {};
  db.prepare('UPDATE quotes SET unit_price=?, lead_days=?, warranty_years=? WHERE id=?')
    .run(
      Number(unitPrice ?? quote.unit_price),
      Number(leadDays ?? quote.lead_days),
      Number(warrantyYears ?? quote.warranty_years),
      quoteId
    );
  bumpMasterEpoch();
  res.json(db.prepare('SELECT * FROM quotes WHERE id=?').get(quoteId));
});

// ================= 订单工作流 =================
function loadOrderRow(id) {
  return db.prepare('SELECT * FROM orders WHERE id=?').get(Number(id));
}

function loadOrderItems(orderId) {
  return db.prepare(`
    SELECT oi.*, a.name aid_name, a.spec aid_spec, a.unit, a.subject_id, a.grade_id, a.class_size_id,
           s.name supplier_name, s.contact supplier_contact, s.phone supplier_phone
    FROM order_items oi
    JOIN aids a ON a.id=oi.aid_id
    JOIN suppliers s ON s.id=oi.supplier_id
    WHERE oi.order_id=? ORDER BY oi.id`).all(orderId);
}

function decorateItem(item) {
  const overBudget = item.unit_price > item.budget_price * (1 + DEMO_CONFIG.overBudgetRatio);
  return {
    ...item,
    overBudget,
    budgetRatio: Math.round((item.unit_price / item.budget_price - 1) * 10000) / 100, // 百分比，保留两位
    quotes: db.prepare(`
      SELECT q.*, sp.name supplier_name, sp.contact supplier_contact, sp.phone supplier_phone
      FROM quotes q JOIN suppliers sp ON sp.id=q.supplier_id
      WHERE q.aid_id=? ORDER BY q.unit_price`).all(item.aid_id),
  };
}

function orderDetail(order) {
  const subject = db.prepare('SELECT name FROM subjects WHERE id=?').get(order.subject_id);
  const grade = db.prepare('SELECT name FROM grades WHERE id=?').get(order.grade_id);
  const classSize = db.prepare('SELECT name FROM class_sizes WHERE id=?').get(order.class_size_id);
  const creator = db.prepare('SELECT display_name FROM users WHERE id=?').get(order.created_by);
  const items = loadOrderItems(order.id).map(decorateItem);
  return {
    id: order.id,
    code: order.code,
    title: order.title,
    status: order.status,
    currentVersion: order.current_version,
    rejectReason: order.reject_reason || '',
    subjectId: order.subject_id, subject: subject.name,
    gradeId: order.grade_id, grade: grade.name,
    classSizeId: order.class_size_id, classSize: classSize.name,
    createdBy: creator.display_name,
    createdAt: order.created_at,
    updatedAt: order.updated_at,
    items,
    totalAmount: items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0),
    budgetAmount: items.reduce((sum, i) => sum + i.budget_price * i.quantity, 0),
    overBudgetCount: items.filter(i => i.overBudget).length,
  };
}

apiRouter.get('/orders', authRequired, (req, res) => {
  const { status, mine } = req.query;
  const where = [];
  const params = [];
  if (status) { where.push('status=?'); params.push(status); }
  if (mine === '1') { where.push('created_by=?'); params.push(req.user.id); }
  const sql = `SELECT * FROM orders ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY updated_at DESC`;
  const rows = db.prepare(sql).all(...params);
  res.json({
    items: rows.map(o => ({
      id: o.id, code: o.code, title: o.title, status: o.status,
      currentVersion: o.current_version, rejectReason: o.reject_reason || '',
      createdAt: o.created_at, updatedAt: o.updated_at,
    })),
    total: rows.length,
  });
});

apiRouter.get('/stats/overview', authRequired, (req, res) => {
  const orders = db.prepare('SELECT status, COUNT(*) c FROM orders GROUP BY status').all();
  const byStatus = { draft: 0, pending: 0, approved: 0, rejected: 0 };
  let totalAmount = 0;
  orders.forEach(r => { byStatus[r.status] = r.c; });
  db.prepare('SELECT id FROM orders').all().forEach(r => {
    totalAmount += loadOrderItems(r.id).reduce((s, i) => s + i.unit_price * i.quantity, 0);
  });
  const overBudgetItems = db.prepare(`
    SELECT COUNT(*) c FROM order_items
    WHERE unit_price > budget_price * ?`).get(1 + DEMO_CONFIG.overBudgetRatio).c;
  res.json({
    orderCount: Object.values(byStatus).reduce((a, b) => a + b, 0),
    byStatus,
    totalAmount: Math.round(totalAmount * 100) / 100,
    overBudgetItems,
    supplierCount: db.prepare('SELECT COUNT(*) c FROM suppliers').get().c,
    aidCount: db.prepare('SELECT COUNT(*) c FROM aids WHERE active=1').get().c,
  });
});

apiRouter.get('/orders/:id', authRequired, (req, res) => {
  const order = loadOrderRow(req.params.id);
  if (!order) return notFound(res);
  res.json(orderDetail(order));
});

// 创建比价单（从教具库勾选后生成）
apiRouter.post('/orders', authRequired, roleRequired(ROLES.BUYER), (req, res) => {
  const { title, subjectId, gradeId, classSizeId, items } = req.body || {};
  if (!title || !subjectId || !gradeId || !classSizeId || !Array.isArray(items) || !items.length) {
    return badRequest(res, '标题、学科、年级、班额与明细均为必填');
  }
  const ts = now();
  const seq = String(db.prepare('SELECT COUNT(*) c FROM orders').get().c + 1).padStart(3, '0');
  const code = `PO-${new Date(ts).toISOString().slice(0, 10).replace(/-/g, '')}-${seq}`;
  const info = db.prepare(`INSERT INTO orders
    (code,title,subject_id,grade_id,class_size_id,status,current_version,created_by,created_at,updated_at)
    VALUES (?,?,?,?,?,?,0,?,?,?)`)
    .run(title, Number(subjectId), Number(gradeId), Number(classSizeId),
      ORDER_STATUS.DRAFT, req.user.id, ts, ts);
  const orderId = Number(info.lastInsertRowid);
  const insItem = db.prepare(`INSERT INTO order_items
    (order_id,aid_id,supplier_id,unit_price,budget_price,quantity,note,price_diff_reason)
    VALUES (?,?,?,?,?,?,?,?)`);
  for (const it of items) {
    const aid = db.prepare('SELECT * FROM aids WHERE id=?').get(Number(it.aidId));
    const quote = db.prepare('SELECT * FROM quotes WHERE id=? AND aid_id=?')
      .get(Number(it.quoteId), Number(it.aidId));
    if (!aid || !quote) return badRequest(res, '教具或报价不存在');
    insItem.run(orderId, aid.id, quote.supplier_id, quote.unit_price, aid.budget_price,
      Math.max(1, Number(it.quantity) || 1), it.note || '', it.priceDiffReason || '');
  }
  db.prepare('INSERT INTO audits (order_id,version,step,action,field,old_value,new_value,actor_id,actor_name,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(orderId, 0, '采购员', 'create', '', '', '创建比价单（草稿）', req.user.id, req.user.displayName, ts);
  res.status(201).json(orderDetail(loadOrderRow(orderId)));
});

// 修改工作副本明细（改供应商/数量/理由/说明）。仅草稿或驳回状态可改，已提交/已批版本快照不受影响
apiRouter.put('/orders/:id/items/:itemId', authRequired, roleRequired(ROLES.BUYER), (req, res) => {
  const order = loadOrderRow(req.params.id);
  if (!order) return notFound(res);
  if (![ORDER_STATUS.DRAFT, ORDER_STATUS.REJECTED].includes(order.status)) {
    return res.status(409).json({ code: 'STATE_CONFLICT', message: '当前状态不可编辑，待审批/已批准版本已冻结' });
  }
  const item = db.prepare('SELECT * FROM order_items WHERE id=? AND order_id=?')
    .get(Number(req.params.itemId), order.id);
  if (!item) return notFound(res, '明细不存在');
  const { supplierId, quantity, note, priceDiffReason } = req.body || {};
  let supplierIdFinal = item.supplier_id;
  let unitPriceFinal = item.unit_price;
  if (supplierId) {
    const quote = db.prepare('SELECT * FROM quotes WHERE aid_id=? AND supplier_id=?')
      .get(item.aid_id, Number(supplierId));
    if (!quote) return badRequest(res, '该供应商未对此教具报价');
    supplierIdFinal = quote.supplier_id;
    unitPriceFinal = quote.unit_price;
  }
  db.prepare('UPDATE order_items SET supplier_id=?, unit_price=?, quantity=?, note=?, price_diff_reason=? WHERE id=?')
    .run(supplierIdFinal, unitPriceFinal,
      Math.max(1, Number(quantity ?? item.quantity)),
      note ?? item.note, priceDiffReason ?? item.price_diff_reason, item.id);
  db.prepare('UPDATE orders SET updated_at=? WHERE id=?').run(now(), order.id);
  res.json(orderDetail(loadOrderRow(order.id)));
});

// 追加明细
apiRouter.post('/orders/:id/items', authRequired, roleRequired(ROLES.BUYER), (req, res) => {
  const order = loadOrderRow(req.params.id);
  if (!order) return notFound(res);
  if (![ORDER_STATUS.DRAFT, ORDER_STATUS.REJECTED].includes(order.status)) {
    return res.status(409).json({ code: 'STATE_CONFLICT', message: '当前状态不可编辑' });
  }
  const { aidId, quoteId, quantity } = req.body || {};
  const aid = db.prepare('SELECT * FROM aids WHERE id=?').get(Number(aidId));
  const quote = db.prepare('SELECT * FROM quotes WHERE id=? AND aid_id=?').get(Number(quoteId), Number(aidId));
  if (!aid || !quote) return badRequest(res, '教具或报价不存在');
  db.prepare(`INSERT INTO order_items (order_id,aid_id,supplier_id,unit_price,budget_price,quantity,note,price_diff_reason)
    VALUES (?,?,?,?,?,?,?,?)`)
    .run(order.id, aid.id, quote.supplier_id, quote.unit_price, aid.budget_price,
      Math.max(1, Number(quantity) || 1), '', '');
  db.prepare('UPDATE orders SET updated_at=? WHERE id=?').run(now(), order.id);
  res.status(201).json(orderDetail(loadOrderRow(order.id)));
});

// 删除明细
apiRouter.delete('/orders/:id/items/:itemId', authRequired, roleRequired(ROLES.BUYER), (req, res) => {
  const order = loadOrderRow(req.params.id);
  if (!order) return notFound(res);
  if (![ORDER_STATUS.DRAFT, ORDER_STATUS.REJECTED].includes(order.status)) {
    return res.status(409).json({ code: 'STATE_CONFLICT', message: '当前状态不可编辑' });
  }
  db.prepare('DELETE FROM order_items WHERE id=? AND order_id=?')
    .run(Number(req.params.itemId), order.id);
  db.prepare('UPDATE orders SET updated_at=? WHERE id=?').run(now(), order.id);
  res.json(orderDetail(loadOrderRow(order.id)));
});

function insertAudit(orderId, version, step, action, field, oldV, newV, user, ts) {
  db.prepare(`INSERT INTO audits (order_id,version,step,action,field,old_value,new_value,actor_id,actor_name,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(orderId, version, step, action, field, String(oldV ?? ''), String(newV ?? ''), user.id, user.displayName, ts);
}

// 提交：冻结新的不可变版本快照；驳回后的修改以 base_version 指向上一版本，绝不覆盖主管已批/已审的历史版本
apiRouter.post('/orders/:id/submit', authRequired, roleRequired(ROLES.BUYER), (req, res) => {
  const order = loadOrderRow(req.params.id);
  if (!order) return notFound(res);
  if (![ORDER_STATUS.DRAFT, ORDER_STATUS.REJECTED].includes(order.status)) {
    return res.status(409).json({ code: 'STATE_CONFLICT', message: '仅草稿/驳回状态可以提交' });
  }
  const items = loadOrderItems(order.id);
  if (!items.length) return badRequest(res, '比价单没有明细，无法提交');
  const ts = now();
  const nextVersion = order.current_version + 1;
  const snapshot = JSON.stringify(buildSnapshot(order.id, nextVersion, ORDER_STATUS.PENDING));
  db.prepare(`INSERT INTO order_versions (order_id,version,status,snapshot,base_version,note,created_by,created_at)
    VALUES (?,?,?,?,?,?,?,?)`)
    .run(order.id, nextVersion, ORDER_STATUS.PENDING, snapshot, order.current_version,
      req.body?.note || (nextVersion === 1 ? '首次提交' : `第 ${nextVersion} 次提交（驳回后修改）`),
      req.user.id, ts);
  db.prepare('UPDATE orders SET status=?, current_version=?, reject_reason=NULL, updated_at=? WHERE id=?')
    .run(ORDER_STATUS.PENDING, nextVersion, ts, order.id);
  insertAudit(order.id, nextVersion, '采购员', 'submit', '', order.status, ORDER_STATUS.PENDING,
    req.user, ts);
  res.json(orderDetail(loadOrderRow(order.id)));
});

// 审批通过：超预算 8% 的项必须逐条填写说明
apiRouter.post('/orders/:id/approve', authRequired, roleRequired(ROLES.APPROVER), (req, res) => {
  const order = loadOrderRow(req.params.id);
  if (!order) return notFound(res);
  if (order.status !== ORDER_STATUS.PENDING) {
    return res.status(409).json({ code: 'STATE_CONFLICT', message: '仅待审批单据可以审批' });
  }
  const explanations = req.body?.explanations || {}; // { [itemId]: string }
  const items = loadOrderItems(order.id);
  const missing = items
    .filter(i => i.unit_price > i.budget_price * (1 + DEMO_CONFIG.overBudgetRatio))
    .filter(i => !String(explanations[i.id] ?? '').trim());
  if (missing.length) {
    return res.status(422).json({
      code: 'OVER_BUDGET_REASON_REQUIRED',
      message: `有 ${missing.length} 项超预算 ${DEMO_CONFIG.overBudgetRatio * 100}%，必须填写说明后才能通过`,
      itemIds: missing.map(i => i.id),
    });
  }
  const ts = now();
  db.prepare('UPDATE orders SET status=?, approver_id=?, updated_at=? WHERE id=?')
    .run(ORDER_STATUS.APPROVED, req.user.id, ts, order.id);
  db.prepare('UPDATE order_versions SET status=? WHERE order_id=? AND version=?')
    .run(ORDER_STATUS.APPROVED, order.id, order.current_version);
  for (const i of items) {
    const text = String(explanations[i.id] ?? '').trim();
    db.prepare(`INSERT INTO order_approvals (order_id,version,approver_id,item_id,explanation,created_at)
      VALUES (?,?,?,?,?,?)`)
      .run(order.id, order.current_version, req.user.id, i.id, text, ts);
    if (i.overBudget || text) {
      insertAudit(order.id, order.current_version, '主管审批', 'over-budget-note',
        `明细#${i.id}`, i.note || '', text || '未超预算，无需说明', req.user, ts);
    }
  }
  insertAudit(order.id, order.current_version, '主管审批', 'approve', '',
    ORDER_STATUS.PENDING, ORDER_STATUS.APPROVED, req.user, ts);
  res.json(orderDetail(loadOrderRow(order.id)));
});

// 驳回：冻结版本保留，采购员在工作副本上改完再提交新版本
apiRouter.post('/orders/:id/reject', authRequired, roleRequired(ROLES.APPROVER), (req, res) => {
  const order = loadOrderRow(req.params.id);
  if (!order) return notFound(res);
  if (order.status !== ORDER_STATUS.PENDING) {
    return res.status(409).json({ code: 'STATE_CONFLICT', message: '仅待审批单据可以驳回' });
  }
  const reason = String(req.body?.reason || '').trim();
  if (!reason) return badRequest(res, '驳回必须填写原因');
  const ts = now();
  db.prepare('UPDATE orders SET status=?, reject_reason=?, approver_id=?, updated_at=? WHERE id=?')
    .run(ORDER_STATUS.REJECTED, reason, req.user.id, ts, order.id);
  db.prepare('UPDATE order_versions SET status=? WHERE order_id=? AND version=?')
    .run(ORDER_STATUS.REJECTED, order.id, order.current_version);
  insertAudit(order.id, order.current_version, '主管审批', 'reject', '', '', reason, req.user, ts);
  res.json(orderDetail(loadOrderRow(order.id)));
});

// 版本列表
apiRouter.get('/orders/:id/versions', authRequired, (req, res) => {
  const order = loadOrderRow(req.params.id);
  if (!order) return notFound(res);
  const rows = db.prepare(`
    SELECT v.id, v.version, v.status, v.base_version, v.note, v.created_at,
           u.display_name creator_name
    FROM order_versions v JOIN users u ON u.id=v.created_by
    WHERE v.order_id=? ORDER BY v.version`).all(order.id);
  res.json({ items: rows });
});

// 指定版本快照（已批版本永不被后续修改覆盖）
apiRouter.get('/orders/:id/versions/:version', authRequired, (req, res) => {
  const row = db.prepare('SELECT * FROM order_versions WHERE order_id=? AND version=?')
    .get(Number(req.params.id), Number(req.params.version));
  if (!row) return notFound(res, '版本不存在');
  res.json({ ...row, snapshot: JSON.parse(row.snapshot) });
});

// 审计流：谁在哪一步改了什么
apiRouter.get('/orders/:id/audit', authRequired, (req, res) => {
  const order = loadOrderRow(req.params.id);
  if (!order) return notFound(res);
  const rows = db.prepare(`
    SELECT id, version, step, action, field, old_value, new_value,
           actor_name, actor_id, created_at
    FROM audits WHERE order_id=? ORDER BY id`).all(order.id);
  res.json({ items: rows });
});

// 工作副本相对上一版本的字段级 diff（提交前确认“改了什么”）
apiRouter.get('/orders/:id/diff', authRequired, (req, res) => {
  const order = loadOrderRow(req.params.id);
  if (!order) return notFound(res);
  const prev = db.prepare('SELECT snapshot FROM order_versions WHERE order_id=? ORDER BY version DESC LIMIT 1')
    .get(order.id);
  const currentItems = loadOrderItems(order.id);
  const prevItems = prev ? JSON.parse(prev.snapshot).items : [];
  const diffs = [];
  const byAid = new Map(prevItems.map(i => [i.aid_id, i]));
  for (const cur of currentItems) {
    const old = byAid.get(cur.aid_id);
    if (!old) {
      diffs.push({ itemId: cur.id, aidName: cur.aid_name, kind: 'added', fields: [] });
      continue;
    }
    const fields = [];
    if (old.supplier_id !== cur.supplier_id) {
      fields.push({ field: 'supplier', old: old.supplier_name, next: cur.supplier_name });
    }
    if (old.unit_price !== cur.unit_price) {
      fields.push({ field: 'unitPrice', old: old.unit_price, next: cur.unit_price });
    }
    if (old.quantity !== cur.quantity) {
      fields.push({ field: 'quantity', old: old.quantity, next: cur.quantity });
    }
    if ((old.note || '') !== (cur.note || '')) {
      fields.push({ field: 'note', old: old.note || '', next: cur.note || '' });
    }
    if ((old.price_diff_reason || '') !== (cur.price_diff_reason || '')) {
      fields.push({ field: 'priceDiffReason', old: old.price_diff_reason || '', next: cur.price_diff_reason || '' });
    }
    if (fields.length) diffs.push({ itemId: cur.id, aidName: cur.aid_name, kind: 'modified', fields });
  }
  const curAids = new Set(currentItems.map(i => i.aid_id));
  prevItems.filter(i => !curAids.has(i.aid_id)).forEach(i => {
    diffs.push({ itemId: i.id, aidName: i.aid_name, kind: 'removed', fields: [] });
  });
  res.json({ baseVersion: prev ? JSON.parse(prev.snapshot).version : 0, diffs });
});
