# 教具选型比价系统（教学/培训采购演示）

面向中小学与培训机构教具采购的选型比价与审批系统。覆盖**采购员选型比价 → 提交 → 主管审批/驳回 → 驳回后改版重提**的完整流程，
并内置一组可观测的前端请求治理能力（令牌刷新 FIFO 排队重放、提交单飞、基础数据缓存失效、跨页签即时登出），
全部行为通过模拟服务的**延迟/令牌参数**驱动演示。

## 技术栈

| 层 | 技术 |
|---|---|
| 前端 | React 18 + TypeScript + Vite + Zustand 4 + React Router 6 |
| 请求层 | 手写 fetch 封装（FIFO 刷新队列 / 单飞去重 / epoch 缓存），类型由 OpenAPI 契约生成 |
| 后端 | Node.js + Express，零原生依赖 |
| 数据库 | Node 26 内置 `node:sqlite`（DatabaseSync），文件落在 `server/data/app.db` |
| 契约 | `shared/openapi.yaml` → `openapi-typescript` 生成 `web/src/api/schema.d.ts` |
| 测试 | 后端 22 项端到端断言（`scripts/smoke.mjs`）+ 前端 5 个请求层集成测试（Vitest + jsdom） |

## 快速开始

```bash
npm install                 # 安装两个 workspace 的依赖
npm run dev                 # 同时启动 API(4000) 与前端(5173)，Vite 已配 /api、/auth 代理
# 或分开启动：npm run dev:server  /  npm run dev:web
```

- 前端：http://localhost:5173
- 接口：http://localhost:4000 （健康检查 `/health`）
- 演示账号：
  - 采购员 `buyer / 123456`
  - 主管　 `boss / 123456`

其他命令：

```bash
npm run gen:types           # 由 OpenAPI 契约重新生成前端类型
npm run build               # 前端生产构建
node scripts/smoke.mjs      # 后端端到端断言（需先启动服务）
npm test -w web             # 前端请求层集成测试（需先启动服务）
node scripts/reset-db.mjs   # 清空演示库，下次启动自动重新播种
```

## 业务流程与数据模型

```
采购员(buyer)                                         主管(approver)
选型筛选(学科/年级/班额/关键字)
  → 勾选教具、对比三家供应商报价(单价/供货周期/质保)
  → 生成比价单(draft)
  → 提交 ──────────────── 冻结不可变版本快照 Vn(pending) ─→ 逐条核对价差理由
       ↑                                                        │
       │                                              超预算8%+ 未填说明 → 422 阻止通过
       │                                                        ├─ 通过 → Vn(approved) 冻结
       └──── 原单工作副本修改 ── 重新提交 Vn+1(pending) ←───────└─ 驳回(必填原因) → Vn(rejected) 保留
```

关键设计：**工作副本与版本快照分离**。

- `order_items` 是采购员可编辑的工作副本，仅 `draft/rejected` 状态可改（其他状态服务端 409）。
- 每次提交向 `order_versions` 写入一条**不可变 JSON 快照**（`base_version` 指向上一版），审批/驳回只改快照状态，不改内容。
  因此驳回后在原单上的修改永远不会覆盖主管已审的 V1；可在详情页打开任意历史版本核对冻结数据。
- `audits` 记录谁、在哪一步、对哪个字段做了什么（旧值→新值），详情页以时间线展示；
  提交前还可查看工作副本相对上一版本的字段级 diff（`GET /api/orders/:id/diff`）。
- 超预算判定：`unit_price > budget_price × 1.08`。审批接口对缺失说明的超预算项返回
  `422 OVER_BUDGET_REASON_REQUIRED` 并带回 `itemIds`，前端逐条强制填写。

## 前端请求治理（本系统的演示重点）

所有逻辑集中在 `web/src/api/http.ts`，并在「请求监控」页以带全局序号 `seq` 的日志实时可见。

### 1. 登录态过期：并发请求排队 → 单次刷新 → 按原顺序重放

- 每个业务请求分配递增 `seq`。请求收到 `401 TOKEN_EXPIRED` 时不立即重试，而是登记到 FIFO 等待表。
- 并发的多个 401 只触发**一次** `/auth/refresh`（刷新单飞，refresh token 一次性旋转）。
- 刷新成功后按 `seq` 从小到大逐个放行，每个请求用新令牌重放，顺序与发起顺序严格一致。
- 刷新失败（refresh token 也失效）→ 统一抛 `AUTH_REQUIRED`、清登录态、回登录页，不会挂死。
- 演示：「演示控制台 → 令令牌过期并并发 3 个请求」，然后看「请求监控」中
  统计/基础数据/列表三条 `排队等刷新 → 重放` 记录的顺序。

### 2. 重复点击提交只发一次

写请求（提交/审批/驳回/维护）按 `方法+URL+请求体` 做单飞去重：进行中的相同调用复用同一个 Promise，
第二次点击只产生一条 `单飞拦截` 日志，不产生网络请求；上一个请求 settle 后再点击会正常发新请求。

### 3. 基础数据缓存与维护后失效

- `GET /api/meta`、`/api/aids`、`/api/aids/:id` 启用本地缓存，重复访问直接命中不发请求。
- 服务端维护数据后推进 `master_epoch`，并在**响应发送时**把最新版本号写入 `X-Cache-Version`
  （注意不能用前置中间件静态写头，否则同请求内推进的版本号反映不到本次响应）。
- 客户端发现响应版本号高于本地版本即清空全部缓存；写响应立即清，GET 响应兜底处理多页签场景。

### 4. 同账号两个页签，一边退出另一边立刻回登录页

- `BroadcastChannel('tap-auth-channel')` 实时广播 login/logout/refresh 事件；
  同时监听 `storage` 事件做兜底。任一页签退出，另一页签的 authStore 立即清空，路由守卫跳回登录页。
- 服务端退出时按用户写入强制过期时刻，该用户已签发的 access token 下次请求即 401（按用户隔离，不影响其他账号）。

### 5. 模拟延迟参数

`server/src/config.js` 的 `DEMO_CONFIG` 可通过 `PUT /api/demo/config` 运行时调整：
分类延迟（auth/list/detail/stats/submit/refresh）、随机抖动、access token 有效期（可调到 10 秒观察自然过期）。

## 目录结构

```
shared/openapi.yaml          接口契约（前端类型之源）
server/
  src/config.js              延迟/令牌/超预算比例等演示参数
  src/db.js                  SQLite 建表 + 种子数据（16 教具 × 3 供应商报价、2 张示例单据）
  src/auth.js                HMAC 不透明令牌、刷新旋转、按用户强制过期
  src/routes.js              全部业务路由、版本快照、审计、diff、缓存版本号
  src/index.js               Express 入口与延迟中间件
web/src/
  api/schema.d.ts            由契约生成（勿手改）
  api/http.ts                请求层：seq 门控、刷新单飞、FIFO 重放、提交去重、epoch 缓存
  api/session.ts             会话持久化 + BroadcastChannel/storage 跨页签
  api/endpoints.ts           按契约收敛的类型化接口
  store/                     Zustand：authStore / catalogStore / orderStore / requestLogStore
  pages/                     选型、购物车、单据、审批、统计、维护、请求监控、演示控制台
scripts/smoke.mjs            后端 22 项端到端断言
web/test/http.test.ts        前端请求层 5 个集成测试
```

## 已验证的行为清单

后端 `scripts/smoke.mjs`：双角色登录、三维筛选、超预算 422 拦截、补说明后通过、已批版本 409 冻结、
驳回改单、字段级 diff、V2 基于 V1 且 V1 快照不变、审计流、强制过期 401→刷新→重放、旧令牌/旧 refresh 失效、
延迟参数可调、角色越权 403、维护后缓存版本号递增。

前端 `web/test`：刷新只发一次且三请求按 seq 顺序重放、写请求单飞、缓存命中与维护后失效、
无 refresh token 时强制登出、BroadcastChannel/storage 双通道跨页签登出。
