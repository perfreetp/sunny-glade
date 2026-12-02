// 全局配置与模拟延迟参数。所有延迟均可通过 /api/demo/config 在运行时调整。
export const PORT = process.env.PORT ? Number(process.env.PORT) : 4000;

export const DEMO_CONFIG = {
  // 各类接口的模拟网络/业务延迟（毫秒）
  latencyMs: {
    default: 300,
    auth: 500,
    list: 450, // 列表
    detail: 350, // 详情
    stats: 600, // 统计
    submit: 900, // 提交/审批等写操作
    refresh: 400, // 刷新令牌
  },
  // 访问令牌有效期（秒）。默认 120 秒，演示时可调到 10 秒快速观察排队重放
  accessTokenTtlSec: 120,
  // 刷新令牌有效期（秒）
  refreshTokenTtlSec: 60 * 60 * 8,
  // 超预算判定比例：单价超过预算单价 8% 必须填写说明
  overBudgetRatio: 0.08,
  // 随机抖动（毫秒），让请求日志更像真实网络
  jitterMs: 80,
};

export const ROLES = {
  BUYER: 'buyer',
  APPROVER: 'approver',
};

export const ORDER_STATUS = {
  DRAFT: 'draft',
  PENDING: 'pending',
  APPROVED: 'approved',
  REJECTED: 'rejected',
};

export const DEMO_USERS = [
  { username: 'buyer', password: '123456', displayName: '采购员·李明', role: ROLES.BUYER },
  { username: 'boss', password: '123456', displayName: '主管·王敏', role: ROLES.APPROVER },
];
