// 服务端端到端冒烟脚本：覆盖筛选、超预算拦截、审批、驳回重提、版本快照、审计、令牌过期重放、越权
const BASE = 'http://localhost:4000/api';
const AUTH = 'http://localhost:4000/auth';

async function api(path, { method = 'GET', token, body, headers } = {}) {
  try {
    const res = await fetch(path.startsWith('http') ? path : BASE + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, headers: res.headers, data };
  } catch (err) {
    return { status: 0, headers: new Headers(), data: { __error: String(err), stack: err.stack } };
  }
}

const assert = (cond, msg) => {
  if (!cond) { console.error('❌ ASSERT FAIL:', msg); process.exitCode = 1; }
  else console.log('✅', msg);
};

const buyerLogin = await api(`${AUTH}/login`, { method: 'POST', body: { username: 'buyer', password: '123456' } });
const bossLogin = await api(`${AUTH}/login`, { method: 'POST', body: { username: 'boss', password: '123456' } });
const BT = buyerLogin.data.accessToken, BRT = buyerLogin.data.refreshToken;
const ST = bossLogin.data.accessToken;
assert(!!BT && !!ST, '双角色登录成功，返回 access/refresh 令牌');
if (!BT || !ST) { console.error('login detail:', JSON.stringify(buyerLogin), JSON.stringify(bossLogin)); process.exit(1); }

const filtered = await api('/aids?subjectId=4&gradeId=8&classSizeId=2', { token: BT });
assert(filtered.data.total === 1 && filtered.data.items[0].name === '光学实验盒', '按学科/年级/班额筛选教具命中 1 条');
assert(filtered.headers.get('x-cache-version') === '1', '基础数据响应带缓存版本号 X-Cache-Version');

const order1 = await api('/orders/1', { token: ST });
const overItem = order1.data.items.find(i => i.overBudget);
assert(!!overItem, `订单1存在超预算8%以上的项（${overItem ? overItem.aid_name + ' +' + overItem.budgetRatio + '%' : '无'}）`);

const blocked = await api('/orders/1/approve', { method: 'POST', token: ST, body: { explanations: {} } });
assert(blocked.status === 422 && blocked.data.code === 'OVER_BUDGET_REASON_REQUIRED'
  && blocked.data.itemIds.includes(overItem.id), '无说明审批被 422 拦截并返回缺失项 itemIds');

const approved = await api('/orders/1/approve', {
  method: 'POST', token: ST,
  body: { explanations: { [overItem.id]: '含安全防护结构，取交期最短供应商，超支部分在项目预算内' } },
});
assert(approved.status === 200 && approved.data.status === 'approved', '补齐说明后审批通过');

// 已批版本不可被采购员编辑
const editLocked = await api(`/orders/1/items/${order1.data.items[0].id}`, {
  method: 'PUT', token: BT, body: { quantity: 9 },
});
assert(editLocked.status === 409, '已批准单据的工作副本编辑被 409 拒绝（版本冻结）');

// 驳回单：改供应商（换最低价）+ 压数量，再提交新版本
const order2before = await api('/orders/2', { token: BT });
const item0 = order2before.data.items[0];
const cheapest = item0.quotes[0];
const edited = await api(`/orders/2/items/${item0.id}`, {
  method: 'PUT', token: BT,
  body: { supplierId: cheapest.supplier_id, quantity: 6, note: '按主管意见重新比价并压缩数量' },
});
assert(edited.status === 200 && edited.data.items[0].supplier_id === cheapest.supplier_id, '驳回单工作副本可改供应商/数量/说明');

const diff = await api('/orders/2/diff', { token: BT });
const d0 = diff.data.diffs.find(d => d.itemId === item0.id);
assert(diff.data.baseVersion === 1 && d0 && d0.fields.some(f => f.field === 'unitPrice')
  && d0.fields.some(f => f.field === 'quantity'), '提交前 diff 显示相对 V1 的字段级变化（单价/数量）');

const resubmitted = await api('/orders/2/submit', { method: 'POST', token: BT, body: {} });
assert(resubmitted.data.status === 'pending' && resubmitted.data.currentVersion === 2, '重新提交生成 V2，状态回到待审批');

const versions = await api('/orders/2/versions', { token: BT });
const v1 = versions.data.items.find(v => v.version === 1);
const v2 = versions.data.items.find(v => v.version === 2);
assert(v1.status === 'rejected' && v2.status === 'pending' && v2.base_version === 1,
  'V1 驳回快照保留不被覆盖，V2 以 V1 为 base');

const v1snap = await api('/orders/2/versions/1', { token: BT });
assert(v1snap.data.snapshot.items[0].quantity === 10, 'V1 快照内仍冻结着旧数量(10)，修改没有覆盖已审版本');

const audit = await api('/orders/2/audit', { token: BT });
const actors = audit.data.items.map(a => `${a.actor_name}·${a.step}·${a.action}`);
assert(actors.some(a => a.includes('主管审批·reject')) && actors.some(a => a.includes('采购员·submit')),
  '审计流可看到谁在哪一步做了什么（驳回/提交）');

// 主管审批 V2 通过
const approve2 = await api('/orders/2/approve', { method: 'POST', token: ST, body: { explanations: {} } });
assert(approve2.status === 200 && approve2.data.status === 'approved', 'V2 无超预算项，主管审批通过');

// 令牌强制过期 → 401 → refresh → 重放成功
await api('/demo/expire-token', { method: 'POST', token: BT });
const expired = await api('/stats/overview', { token: BT });
assert(expired.status === 401 && expired.data.code === 'TOKEN_EXPIRED', '强制过期后业务请求返回 401 TOKEN_EXPIRED');
const refreshed = await api(`${AUTH}/refresh`, { method: 'POST', body: { refreshToken: BRT } });
assert(refreshed.status === 200 && !!refreshed.data.accessToken, 'refresh 成功轮换出新令牌');
const replay = await api('/stats/overview', { token: refreshed.data.accessToken });
assert(replay.status === 200 && replay.data.orderCount === 2, '新令牌重放统计请求成功');
const replayOld = await api('/stats/overview', { token: BT });
assert(replayOld.status === 401, '旧 access token 在刷新/退出后持续失效');
const oldRefresh = await api(`${AUTH}/refresh`, { method: 'POST', body: { refreshToken: BRT } });
assert(oldRefresh.status === 401, '旧 refresh token 已旋转失效（防止重放）');

// 延迟参数可调
const cfg = await api('/demo/config', { method: 'PUT', token: refreshed.data.accessToken,
  body: { latencyMs: { list: 1000 }, accessTokenTtlSec: 15 } });
assert(cfg.data.accessTokenTtlSec === 15 && cfg.data.latencyMs.list === 1000, '演示延迟/令牌有效期参数可运行时调整');

// 角色越权（主管不能创建单据）
const forbid = await api('/orders', { method: 'POST', token: ST,
  body: { title: 'x', subjectId: 1, gradeId: 1, classSizeId: 1, items: [{ aidId: 1, quoteId: 1, quantity: 1 }] } });
assert(forbid.status === 403, '主管角色创建单据被 403 拒绝（角色越权）');

// 基础数据维护推进缓存版本
const beforeEpoch = (await api('/meta', { token: ST })).headers.get('x-cache-version');
const aid = (await api('/aids?subjectId=1', { token: ST })).data.items[0];
await api(`/aids/${aid.id}`, { method: 'PUT', token: ST, body: { budgetPrice: aid.budget_price + 10 } });
const afterEpoch = (await api('/meta', { token: ST })).headers.get('x-cache-version');
assert(Number(afterEpoch) === Number(beforeEpoch) + 1, '基础数据维护后 X-Cache-Version 递增，前端缓存应失效');

console.log(process.exitCode ? '\n有断言失败 ❌' : '\n全部断言通过 🎉');
