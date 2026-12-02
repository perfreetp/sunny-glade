# 区县教育装备教具选型门户

面向 **区县教育装备中心** 与学校 **总务处 / 教务处** 共用的教具选型门户。基于 **React 18 + Vite 6 + Module Federation（@module-federation/vite + @module-federation/runtime）** 实现：门户 Shell 按路由/菜单按需加载三个**独立构建的远程容器**，并由零依赖本地 Mock 接口提供登录、批次、预算与比价数据。

## 功能总览

| 子系统 | MF 容器 | 端口（dev） | 核心能力 |
| --- | --- | --- | --- |
| 门户 Shell | 宿主（不暴露） | http://127.0.0.1:5310 | 统一登录、启动拉取登录态/学校/当前批次/预算、全局学校切换、菜单与哈希路由、远程加载失败重试降级页 + 日志 |
| 选型比价 | `selection` | http://127.0.0.1:5311 | 按学科/年级/品类/关键词筛选课桌椅、实验台、讲台、储物柜；同规格多家供应商报价比价（最低价/价差/评分/交期）；选供应商+数量加入批次并占用预算；**超预算当场拦截并提示差额**（门户预校验 + 服务端二次拦截）；批次清单可改量/移除 |
| 教室布局 | `layout` | http://127.0.0.1:5312 | 把批次已选教具**拖拽**进教室 SVG 平面（也可点 `+` 放置）；拖动移动、50mm 吸附、旋转/删除；自动计算每间教室**容纳数、前排距黑板、后排距黑板、纵向通道净宽、排距**；重叠/越界/挡门/超员/通道不足等**不合规项标红脉冲**并可点击定位；布局防抖自动保存 |
| 采购单 | `purchase` | http://127.0.0.1:5313 | 汇总批次明细与预算执行；**总务处提交 → 装备中心审核通过/退回（退回必填原因）→ 学校修改后重新提交**；完整审计时间线（操作人、角色、时间、动作、明细、退回原因）；CSV 导出；15s 轮询同步 |
| Mock API | Node 原生 http | http://127.0.0.1:8180 | 登录/会话、学校、供应商、18 个规格品 × 2–3 家报价、5 所学校 × 多批次（草稿/待审/退回/通过四种状态种子）、预算校验、批次明细、审核流、布局存取、客户端日志收集 |

### 跨子系统状态贯通

Shell 持有唯一 `PortalStore`（`packages/shared/src/store.tsx`）：启动时先恢复统一登录态，再拉学校列表与当前采购批次/预算；Store 实例通过 MF `mount(container, { portal })` 容器协议传给每个远程。任一端切换学校（头部选择器或子系统内选择器）都会更新同一份状态并广播，所有子系统经 `useSyncExternalStore` 拿到**同一份当前学校、采购批次、预算余额**。

### 样式与主题隔离

- 三个远程各自是独立 Vite 应用、独立打包 React（不配置 shared React），通过 `mount/unmount` 在 Shell 提供的容器内自建 React Root 渲染，运行时互不共享。
- 每个子系统的样式表所有选择器都以各自根类名前缀（`.rsel-root` / `.rlay-root` / `.rp-root`）。
- 主题色以 CSS 自定义属性（`--edu-accent*`）由各远程根节点 inline 注入，主题切换器只改本容器状态与 `localStorage` 键（`edu-theme-selection|layout|purchase`），**改一个子系统主题色不会污染另外两个或门户外壳**。

### 远程加载失败处理

`apps/shell/src/RemoteSlot.tsx` + `mf-loader.ts` 通过 MF runtime `loadRemote('selection/RemoteEntry')` 按需加载，20s 超时；失败时展示**可重试降级页**（重新加载 / 诊断信息 / 直接打开远程入口），并通过 `PortalLogger` 同时输出控制台与 `POST /api/client-logs`（Mock 服务控制台打印 `[client-log][error]`，并可 `GET /api/client-logs` 查看）。

## 快速开始

```bash
# 1. 安装依赖（Node ≥ 20，推荐 Node 22/26；npm 10+）
npm install

# 2. 一键启动：mock API(8180) + Shell(5310) + 三个远程(5311-5313)
npm run dev
```

打开门户：**http://127.0.0.1:5310/**

也可以分别启动：

```bash
npm run dev:mock       # 仅模拟接口 :8180
npm run dev:shell      # 门户 :5310
npm run dev:selection  # 选型比价 :5311（可独立打开，自动以教务处账号登录）
npm run dev:layout     # 教室布局 :5312（可独立打开，自动以教务处账号登录）
npm run dev:purchase   # 采购单 :5313（可独立打开，自动以装备中心账号登录）
```

构建全部应用（含三个 MF 远程容器产物）：

```bash
npm run build          # build:selection → layout → purchase → shell
```

重置 Mock 种子数据（重启服务也会回到种子）：

```bash
npm run reset:mock     # 以 --reset 启动一次
# 或运行中调用 POST http://127.0.0.1:8180/api/reset
```

### 端到端冒烟（真实 Chrome）

`scripts/e2e-smoke.mjs` 使用 playwright-core 驱动本机系统 Chrome（无需下载浏览器），覆盖 25 项断言：四账号登录、MF 三容器按需加载、主题隔离、筛选比价、超预算拦截差额、加入批次、布局标红/点击定位/点放/HTML5 拖拽/自动保存、总务提交、装备中心空原因拦截与退回留痕、远程入口中止后的降级页与日志上报、重试恢复。

```bash
npm install            # 已含 playwright-core（devDependency）
# 先 npm run dev 启动全栈，然后：
node scripts/e2e-smoke.mjs
```

截图与结果输出在 `e2e-shots/`（已 gitignore）。最近一次运行结果：**25/25 通过，console error / page error 均为 0**。

端口均可通过环境变量覆盖：`MOCK_PORT`、`VITE_API_BASE`、`VITE_REMOTE_SELECTION_ENTRY`、`VITE_REMOTE_LAYOUT_ENTRY`、`VITE_REMOTE_PURCHASE_ENTRY`。

> 端口说明：本机为多任务共享环境，5173/8080 常被其他进程占用，因此本项目默认使用 **8180（Mock）与 5310–5313（Shell + 三远程）** 的专用端口段；所有 Vite 配置均为 `strictPort`，端口被占会直接报错而非静默换口。

## 演示账号（密码均为 `123456`，登录页可一键填充）

| 账号 | 身份 | 所属学校 | 可体验流程 |
| --- | --- | --- | --- |
| `center` | 周明远 · 区教育装备中心审核员 | 全区 | 切换到「江城区第二实验小学」（bat-02 待审核）→ 通过/退回（退回必填原因）；查看任意批次审计轨迹 |
| `zwc` | 陈桂兰 · 区第一小学总务处主任 | 江城区第一小学 | bat-01 草稿：选型加入/超预算拦截 → 布局拖拽 → 采购单提交 |
| `jwc` | 林晓梅 · 区第一小学教务处主任 | 江城区第一小学 | 选型筛选比价、教室布局（无提交权限，提交按钮不出现并提示切换总务） |
| `zwc2` | 黄志强 · 区第二实验小学总务处主任 | 江城区第二实验小学 | bat-02 已提交（配合 center 审核）；bat-03（区实验初中）为已退回样例 |

推荐演示路径：

1. 用 `zwc` 登录 → 工作台看统一上下文与容器在线探测 → 进「选型比价」。
2. 学科选「物理」/年级选「七年级」或直接搜「课桌椅」；展开比价，切换供应商；数量填 `9999` 点加入 → 看到**超预算拦截弹窗与差额**；改为正常数量加入 → 右侧清单与头部预算余额实时变化。
3. 进「教室布局」→ 种子平面已故意保留两处不合规（中央通道 420mm、前排距黑板 1900mm），红框脉冲；点右侧违规项定位；把左侧教具拖入平面、拖动/旋转/删除；观察指标与红框变化，等待自动保存。
4. 进「采购单」→ 查看汇总与审计轨迹 → 「总务处提交」（可填说明）→ 状态变待审核。
5. 头部退出 → `center` 登录 → 头部学校切到「江城区第二实验小学」→ 采购单里「退回」→ 不填原因提交会被拦截 → 填写原因确认 → 看到红色退回横幅与时间线原因。
6. （可选）停掉某个远程 dev 服务后点对应菜单 → 降级页 → 重启该服务后点「重新加载」恢复；Mock 控制台可见客户端错误日志。

## 目录结构

```
workspace/
├── package.json              # 单仓脚本：dev 并发 5 进程 / build 四应用
├── mock-server/
│   ├── seed.mjs              # 学校/用户/供应商/18 规格品报价/5 批次/布局/日志种子
│   └── server.mjs            # 零依赖 HTTP API（鉴权、预算拦截、审核流、布局、客户端日志）
├── packages/shared/src/      # 三应用 + Shell 源码级共享（各自打包，非运行时共享）
│   ├── types.ts              # 领域类型
│   ├── constants.ts          # 字典、状态元数据、远程注册表（端口/入口）
│   ├── api.ts                # fetch API 客户端（令牌/错误结构）
│   ├── logger.ts             # 控制台 + /api/client-logs 上报
│   ├── store.tsx             # PortalStore + React 绑定（统一上下文）
│   ├── compliance.ts         # 教室合规引擎（容纳/视距/通道/重叠/挡门）
│   ├── theme.tsx             # 作用域主题变量与主题切换器
│   ├── toast.tsx / format.ts / index.ts
└── apps/
    ├── shell/                # 门户宿主 :5310（登录/框架/路由/RemoteSlot/降级页/工作台）
    ├── selection/             # 选型比价远程 :5311（MF name=selection，expose ./RemoteEntry）
    ├── layout/                # 教室布局远程 :5312（MF name=layout）
    └── purchase/              # 采购单远程 :5313（MF name=purchase）
```

## Module Federation 契约

每个远程 `vite.config.ts` 使用 `@module-federation/vite` 的 `federation({ name, filename: 'remoteEntry.js', exposes: { './RemoteEntry': './src/remote-entry.ts' } })`；`remote-entry.ts` 导出：

```ts
mount(container: HTMLElement, props: { portal: PortalStore }) => void
unmount(container: HTMLElement) => void
```

Shell 用 `@module-federation/runtime` 的 `init({ name: 'edu_portal_shell', remotes: [{ name: 'selection', type: 'module', entry: 'http://127.0.0.1:5311/remoteEntry.js' }, ...] })` 后 `loadRemote('selection/RemoteEntry')`，调用 `mount` 并在路由离开时 `unmount`。远程也可通过各自 `index.html` + `src/main.tsx` 独立运行（自动演示登录）。

## 接口摘要（均为 JSON，CORS 全开）

`POST /api/auth/login` · `GET /api/session` · `GET /api/schools` · `GET /api/suppliers`
`GET /api/catalog?category=&subject=&grade=&q=` · `GET /api/catalog/:id`
`GET /api/batches?schoolId=` · `GET /api/batches/:id` · `GET /api/batches/:id/logs`
`POST /api/batches/:id/items`（服务端预算拦截 409 `BUDGET_EXCEEDED`）· `PATCH/DELETE /api/batches/:id/items/:itemId`
`POST /api/batches/:id/submit|approve|reject`（reject 必须 `reason`；角色校验）
`GET/PUT /api/layouts/:batchId` · `GET /api/rooms?schoolId=`
`POST/GET /api/client-logs` · `GET /api/health` · `POST /api/reset`
