import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { DEMO_USERS, ORDER_STATUS } from './config.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.DB_PATH || join(__dirname, '..', 'data', 'app.db');

mkdirSync(dirname(DB_PATH), { recursive: true });
export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY,
  refresh_token TEXT UNIQUE NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS subjects (
  id INTEGER PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS grades (
  id INTEGER PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  stage TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS class_sizes (
  id INTEGER PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  min INTEGER NOT NULL,
  max INTEGER NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS aids (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  subject_id INTEGER NOT NULL REFERENCES subjects(id),
  grade_id INTEGER NOT NULL REFERENCES grades(id),
  class_size_id INTEGER NOT NULL REFERENCES class_sizes(id),
  spec TEXT NOT NULL,
  unit TEXT NOT NULL,
  budget_price REAL NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  phone TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quotes (
  id INTEGER PRIMARY KEY,
  aid_id INTEGER NOT NULL REFERENCES aids(id),
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  unit_price REAL NOT NULL,
  lead_days INTEGER NOT NULL,
  warranty_years INTEGER NOT NULL,
  UNIQUE(aid_id, supplier_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  subject_id INTEGER NOT NULL,
  grade_id INTEGER NOT NULL,
  class_size_id INTEGER NOT NULL,
  status TEXT NOT NULL,
  current_version INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER NOT NULL REFERENCES users(id),
  approver_id INTEGER,
  reject_reason TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- 工作副本：采购员当前正在编辑的内容（驳回后在此修改，不动已批版本快照）
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  aid_id INTEGER NOT NULL REFERENCES aids(id),
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  unit_price REAL NOT NULL,
  budget_price REAL NOT NULL,
  quantity INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  price_diff_reason TEXT NOT NULL DEFAULT ''
);

-- 不可变版本快照：每次提交生成一条，审批/驳回只挂状态，不改快照
CREATE TABLE IF NOT EXISTS order_versions (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  version INTEGER NOT NULL,
  status TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  base_version INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_by INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(order_id, version)
);

CREATE TABLE IF NOT EXISTS order_approvals (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  version INTEGER NOT NULL,
  approver_id INTEGER NOT NULL REFERENCES users(id),
  item_id INTEGER,
  explanation TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS audits (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  version INTEGER NOT NULL,
  step TEXT NOT NULL,
  action TEXT NOT NULL,
  field TEXT NOT NULL DEFAULT '',
  old_value TEXT NOT NULL DEFAULT '',
  new_value TEXT NOT NULL DEFAULT '',
  actor_id INTEGER NOT NULL,
  actor_name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`;

db.exec(SCHEMA);

// ---------- 工具 ----------
const now = () => Date.now();
const count = (t) => db.prepare(`SELECT COUNT(*) c FROM ${t}`).get().c;

function seed() {
  if (count('users') > 0) return;
  // 整个播种过程放在一个事务里：任何一步失败都整体回滚，避免 --watch 重启等场景留下半截数据
  db.exec('BEGIN');
  try {
    seedData();
    db.exec('COMMIT');
    console.log('[db] seed completed');
  } catch (err) {
    db.exec('ROLLBACK');
    console.error('[db] seed failed and rolled back:', err);
    throw err;
  }
}

function seedData() {
  const t0 = now();

  for (const u of DEMO_USERS) {
    db.prepare('INSERT INTO users (username,password,display_name,role) VALUES (?,?,?,?)')
      .run(u.username, u.password, u.displayName, u.role);
  }

  const subjects = ['语文', '数学', '英语', '物理', '化学', '生物', '美术'];
  const insSubject = db.prepare('INSERT INTO subjects (name,sort) VALUES (?,?)');
  subjects.forEach((name, i) => insSubject.run(name, i));

  const gradeDefs = [
    ['一年级', '小学'], ['二年级', '小学'], ['三年级', '小学'], ['四年级', '小学'],
    ['五年级', '小学'], ['六年级', '小学'], ['七年级', '初中'], ['八年级', '初中'],
    ['九年级', '初中'], ['高一', '高中'], ['高二', '高中'], ['高三', '高中'],
  ];
  const insGrade = db.prepare('INSERT INTO grades (name,stage,sort) VALUES (?,?,?)');
  gradeDefs.forEach(([name, stage], i) => insGrade.run(name, stage, i));

  const sizeDefs = [
    ['S', '小班（≤25人）', 1, 25], ['M', '中班（26-40人）', 26, 40], ['L', '大班（41-50人）', 41, 50],
  ];
  const insSize = db.prepare('INSERT INTO class_sizes (code,name,min,max,sort) VALUES (?,?,?,?,?)');
  sizeDefs.forEach(([code, name, min, max], i) => insSize.run(code, name, min, max, i));

  // 教具基础数据：学科/年级/班额覆盖，预算单价为后续比价与超预算判定基准
  const aidDefs = [
    ['磁吸式几何模型套装', '数学', '七年级', 'M', '12件套含展开图', '套', 260],
    ['分数演示盘', '数学', '三年级', 'S', '磁性圆形分数片', '盒', 48],
    ['竖式计数器', '数学', '二年级', 'L', '五档彩色算珠', '个', 36],
    ['经典名著阅读书系', '语文', '五年级', 'M', '全10册注音版', '箱', 320],
    ['生字笔顺动画卡', '语文', '一年级', 'S', '300张覆膜卡片', '盒', 58],
    ['硬笔书法练习套装', '语文', '四年级', 'L', '字帖+钢笔+米字格本', '套', 45],
    ['自然拼读磁性教具', '英语', '三年级', 'M', '26字母+字母组合', '套', 88],
    ['情景对话手偶套装', '英语', '一年级', 'S', '6个人物手偶', '套', 120],
    ['光学实验盒', '物理', '八年级', 'M', '凸透镜/平面镜/光具座', '盒', 185],
    ['电学串并联实验板', '物理', '九年级', 'L', '含电表/灯泡/开关', '套', 240],
    ['微型化学实验箱', '化学', '九年级', 'M', '玻璃仪器+安全试剂', '箱', 360],
    ['分子结构模型', '化学', '八年级', 'S', '球棍模型132件', '套', 150],
    ['显微镜（学生款）', '生物', '七年级', 'M', '640倍LED光源', '台', 420],
    ['动植物标本套装', '生物', '六年级', 'L', '48种覆膜标本', '盒', 210],
    ['水粉画工具套装', '美术', '二年级', 'S', '颜料/画笔/调色盘', '套', 76],
    ['素描写生石膏像', '美术', '八年级', 'L', '6件基础几何体', '套', 135],
  ];
  const subjId = Object.fromEntries(db.prepare('SELECT id,name FROM subjects').all().map(r => [r.name, r.id]));
  const gradeId = Object.fromEntries(db.prepare('SELECT id,name FROM grades').all().map(r => [r.name, r.id]));
  const sizeId = Object.fromEntries(db.prepare('SELECT id,code FROM class_sizes').all().map(r => [r.code, r.id]));

  const insAid = db.prepare(`INSERT INTO aids
    (name,subject_id,grade_id,class_size_id,spec,unit,budget_price,active,updated_at)
    VALUES (?,?,?,?,?,?,?,1,?)`);
  const aidIds = [];
  aidDefs.forEach(([name, s, g, cs, spec, unit, price]) => {
    const info = insAid.run(name, subjId[s], gradeId[g], sizeId[cs], spec, unit, price, t0);
    aidIds.push({ id: Number(info.lastInsertRowid), budget: price });
  });

  const supplierDefs = [
    ['华星科教器材', '张经理', '138-0000-1001'],
    ['启明教育装备', '陈经理', '139-0000-2002'],
    ['育才仪器仪表', '刘经理', '137-0000-3003'],
  ];
  const insSup = db.prepare('INSERT INTO suppliers (name,contact,phone) VALUES (?,?,?)');
  const supIds = supplierDefs.map(([name, contact, phone]) => Number(insSup.run(name, contact, phone).lastInsertRowid));

  // 三家供应商报价：确定性公式生成，保证同教具价差与供货周期/质保差异
  // 华星整体接近预算、交期短；启明略贵但质保长；育才价格波动大、交期长
  const baseMult = [0.97, 1.05, 1.02];
  const leadBase = [7, 12, 20];
  const warrantyBase = [2, 3, 1];
  const insQuote = db.prepare(`INSERT INTO quotes (aid_id,supplier_id,unit_price,lead_days,warranty_years)
    VALUES (?,?,?,?,?)`);
  aidIds.forEach((a, i) => {
    supIds.forEach((sid, j) => {
      const adj = ((i * 13 + j * 7) % 5 - 2) * 0.012; // -2.4% ~ +2.4%
      let mult = baseMult[j] + adj;
      // 让部分教具出现明显超预算报价（育才对后几样加价）
      if (j === 2 && i % 4 === 3) mult += 0.14;
      // 光学实验盒（种子订单1引用）：育才报价明确超预算 8% 以上，用于演示审批拦截
      if (i === 8 && j === 2) mult += 0.12;
      const price = Math.round(a.budget * mult * 100) / 100;
      const lead = leadBase[j] + (i % 3) * 2;
      const warranty = warrantyBase[j] + (i % 2);
      insQuote.run(a.id, sid, price, lead, warranty);
    });
  });

  // ---- 单据 1：待审批（含一个未填说明的超预算项，用于演示审批拦截）----
  const buyer = db.prepare("SELECT id,display_name FROM users WHERE username='buyer'").get();
  const orderTs = t0 - 1000 * 60 * 60 * 26;
  const o1 = db.prepare(`INSERT INTO orders
    (code,title,subject_id,grade_id,class_size_id,status,current_version,created_by,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run('PO-20261201-001', '七年级数学实验教具采购', subjId['数学'], gradeId['七年级'], sizeId['M'],
      ORDER_STATUS.PENDING, 1, buyer.id, orderTs, orderTs);
  const order1Id = Number(o1.lastInsertRowid);

  const pick = (aidId) => db.prepare('SELECT * FROM quotes WHERE aid_id=? ORDER BY unit_price').all(aidId);
  const insItem = db.prepare(`INSERT INTO order_items
    (order_id,aid_id,supplier_id,unit_price,budget_price,quantity,note,price_diff_reason)
    VALUES (?,?,?,?,?,?,?,?)`);
  // 教具1（磁吸几何模型 预算260）：选最便宜报价；教具9（光学实验盒 预算185）：选最贵且超预算8%+，故意不填说明
  const aid1Quotes = pick(aidIds[0].id);
  const aid9Quotes = pick(aidIds[8].id);
  insItem.run(order1Id, aidIds[0].id, aid1Quotes[0].supplier_id, aid1Quotes[0].unit_price, 260, 2,
    '', '同规格三家比价取最低价，质保满足两年要求');
  const expensive9 = aid9Quotes[2];
  insItem.run(order1Id, aidIds[8].id, expensive9.supplier_id, expensive9.unit_price, 185, 4,
    '', ''); // note 留空 → 审批时必须补说明

  const snapshot1 = JSON.stringify(buildSnapshot(order1Id, 1, ORDER_STATUS.PENDING));
  db.prepare(`INSERT INTO order_versions (order_id,version,status,snapshot,base_version,note,created_by,created_at)
    VALUES (?,?,?,?,?,?,?,?)`)
    .run(order1Id, 1, ORDER_STATUS.PENDING, snapshot1, 0, '首次提交', buyer.id, orderTs);
  const audit = db.prepare(`INSERT INTO audits
    (order_id,version,step,action,field,old_value,new_value,actor_id,actor_name,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`);
  audit.run(order1Id, 1, '采购员', 'create', '', '', '创建比价单', buyer.id, buyer.display_name, orderTs);
  audit.run(order1Id, 1, '采购员', 'submit', '', '', '提交 V1 等待主管审批', buyer.id, buyer.display_name, orderTs + 60000);

  // ---- 单据 2：已驳回（采购员可在工作副本上修改后重新提交）----
  const o2 = db.prepare(`INSERT INTO orders
    (code,title,subject_id,grade_id,class_size_id,status,current_version,created_by,reject_reason,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run('PO-20261128-002', '小学低年级语文教具补采', subjId['语文'], gradeId['一年级'], sizeId['S'],
      ORDER_STATUS.REJECTED, 1, buyer.id, '第2项报价偏高，请重新比价并压缩数量', orderTs - 86400000, orderTs - 3600000);
  const order2Id = Number(o2.lastInsertRowid);
  const aid5Quotes = pick(aidIds[4].id); // 生字笔顺动画卡
  const aid7Quotes = pick(aidIds[6].id); // 自然拼读（英语，仅演示混采）
  insItem.run(order2Id, aidIds[4].id, aid5Quotes[2].supplier_id, aid5Quotes[2].unit_price, 58, 10,
    '', '按班级标配数量采购');
  insItem.run(order2Id, aidIds[6].id, aid7Quotes[1].supplier_id, aid7Quotes[1].unit_price, 88, 6,
    '', '校本英语拓展课使用');
  const snapshot2 = JSON.stringify(buildSnapshot(order2Id, 1, ORDER_STATUS.REJECTED));
  db.prepare(`INSERT INTO order_versions (order_id,version,status,snapshot,base_version,note,created_by,created_at)
    VALUES (?,?,?,?,?,?,?,?)`)
    .run(order2Id, 1, ORDER_STATUS.REJECTED, snapshot2, 0, '首次提交', buyer.id, orderTs - 86400000);
  const boss = db.prepare("SELECT id,display_name FROM users WHERE username='boss'").get();
  audit.run(order2Id, 1, '采购员', 'create', '', '', '创建比价单', buyer.id, buyer.display_name, orderTs - 86400000);
  audit.run(order2Id, 1, '采购员', 'submit', '', '', '提交 V1', buyer.id, buyer.display_name, orderTs - 86300000);
  audit.run(order2Id, 1, '主管审批', 'reject', '', '', '第2项报价偏高，请重新比价并压缩数量',
    boss.id, boss.display_name, orderTs - 3600000);

  db.prepare("INSERT INTO kv (key,value) VALUES ('master_epoch','1')").run();
}

// 组装版本快照（含表头与全部明细，冻结当时的报价/理由/说明）
export function buildSnapshot(orderId, version, status) {
  const order = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
  const subject = db.prepare('SELECT name FROM subjects WHERE id=?').get(order.subject_id);
  const grade = db.prepare('SELECT name FROM grades WHERE id=?').get(order.grade_id);
  const classSize = db.prepare('SELECT name FROM class_sizes WHERE id=?').get(order.class_size_id);
  const items = db.prepare(`
    SELECT oi.*, a.name aid_name, a.spec aid_spec, a.unit, s.name supplier_name,
           s.contact supplier_contact, s.phone supplier_phone
    FROM order_items oi
    JOIN aids a ON a.id = oi.aid_id
    JOIN suppliers s ON s.id = oi.supplier_id
    WHERE oi.order_id = ? ORDER BY oi.id`).all(orderId);
  return {
    orderId: order.id, code: order.code, title: order.title,
    subject: subject.name, grade: grade.name, classSize: classSize.name,
    status, version,
    items: items.map(i => ({ ...i })),
    totalAmount: items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0),
    budgetAmount: items.reduce((sum, i) => sum + i.budget_price * i.quantity, 0),
    frozenAt: now(),
  };
}

seed();
