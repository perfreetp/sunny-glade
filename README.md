# 幕序 StageSheet · 同人展舞台节目单协同编排

用 **Svelte 4 + Vite + Yjs (CRDT)** 实现的同人展舞台节目单协同编排页。
编排组与舞台监督两个角色在两个页签中同时在线，所有改动通过 Yjs CRDT 实时合并；
断网可继续编辑，恢复后自动合并，不丢不重；内容全部持久化在本机。

## 快速开始

```bash
npm install
npm run dev
```

打开终端输出的地址（默认 <http://127.0.0.1:5173>，端口被占用时 Vite 自动顺延）。
推荐用 Edge / Chrome 打开。生产构建：`npm run build`，预览：`npm run preview`。

## 双角色演示（两个页签）

1. 第一个页签打开首页，默认身份是 **编排组 · 林序**（靛蓝色）。
2. 点击右上角金色按钮 **「打开舞台监督页签」**，会在新页签打开 `?role=sm`，
   直接以 **舞台监督 · 沈台**（玫红色）进入；也可以手动复制地址并追加 `?role=sm`。
3. 两个页签即两个协同端：
   - **编排组**：拖拽手柄或 `↑/↓` 调整节目顺序；改标题、时长、上场/下场备注；
     维护每个节目下的 **演员表** 与 **道具需求**；添加 / 两步确认删除节目。
   - **舞台监督**：在每个节目块上 **添加批注**、**标记/取消冲突** 并填写冲突说明；
     节目顺序与内容对其只读（输入框禁用、拖拽手柄锁定）。
   - 页面顶部身份条可随时直接切换角色 / 改署名 / 改光标颜色，**无需登录**；
     选择保存在 `localStorage`，每个页签另有独立的 tabId 用于在场识别。
4. 实时协作可观察到：
   - 对方的 **彩色鼠标光标 + 名字/角色标签**（在大纲内容坐标系中，随滚动移动）；
   - 对方 **选中的节目块** 出现其颜色描边与「XX 选中」标签；
   - 对方正在拖拽的块显示同色虚线框；
   - 顶部头像堆与「N 个页签在线」、上线 Toast。
5. **断网合并验证**：任一页签点顶部胶囊里的 **「模拟断网」**（该页签关闭协同收发闸门，
   本地编辑与 IndexedDB 写入照常）→ 在两边分别改内容（如改时长、加批注）→
   点 **「恢复连接」**，双方交换 Yjs 全量状态后自动合并，Toast 提示合并完成。
6. **悬挂批注**：舞台监督在某节目上留批注后，编排组删除该节目（数据保留为墓碑），
   该批注立即变为 **悬挂批注**，集中出现在右侧面板顶部红色虚线区，并显示原节目名；
   种子数据里就内置了一个已撤下节目《午夜姬》群舞及其悬挂批注。
7. **重名提示**：种子中《星尘回响》原创音乐演出有两个不同社团的同名节目；
   重名允许保存，标题变琥珀色并提示「与另 N 个节目同名」，工具栏显示重名组数。
8. **时长上限**：所有存活节目时长自动求和；种子合计 102 分钟。把任一节目时长改大
   （例如 200），合计超过 **120 分钟** 时，顶部出现红色警报条（含超出分钟数与
   「定位最长节目」），时长仪表条变红。

## 自动化验证

```bash
npm run verify:crdt     # Node + 真实 Yjs：4 组合并性质（幂等同步/交错移动/
                        #   并发同拖一个节目+收敛/离线内容合并与删除）
npm run verify:e2e      # 先 build，再用 playwright-core 驱动系统 Edge 开两个页签，
                        #   跑完 19 组端到端断言（同步、光标、选中、重排、红条、
                        #   刷新持久化、断网合并、悬挂批注、角色切换），
                        #   截图输出到 .verify/e2e-shot-*.png
```

`verify:e2e` 需要本机安装 Edge（脚本会自动探测 `Program Files` 下的 msedge.exe）；
`playwright-core` 已在 devDependencies 中，无需下载浏览器。

## 架构与关键设计

```
src/
  main.js                  入口
  App.svelte               布局、超时红条、在线提示
  app.css                  设计系统与全部样式
  lib/
    collab.js              Y.Doc、身份、presence、IndexedDB 持久化、
                           BroadcastChannel 同步协议、离线闸门、种子锁
    model.js               读模型快照 + 全部编辑操作 + 顺序一致性 reconcile
    seed.js                示例节目单（9 节目 / 重名 / 冲突 / 批注 / 悬挂）
    ui.js                  Toast 与拖拽落点 store
    format.js              时间格式化
  components/
    Header.svelte         深色顶栏 + 身份/角色条
    ProgramOutline.svelte  工具栏、时长仪表、大纲滚动区
    ProgramBlock.svelte    节目块（编辑/拖拽/子表/批注/冲突/远端态）
    NoteCard.svelte        批注卡片
    SidePanel.svelte       批注（含悬挂区）/ 冲突两个页签
    PresenceLayer.svelte   远端光标层 + 本端指针采集
    ToastHost.svelte
scripts/
  verify-crdt.mjs          CRDT 合并性质验证
  smoke-browser.mjs        双页签端到端冒烟
```

### Yjs 数据模型

- `meta: Y.Map` —— 活动标题、场馆、`capacityMin=120`、`seeded` 标记。
- `order: Y.Array<string>` —— 存活节目的有序 id（大纲顺序；拖拽/按钮移动都走
  「删除原位置 + 插入锚点前」的同一个 CRDT 移动原语 `moveProgramBefore`）。
- `programs: Y.Map<id, Y.Map>` —— 节目块：标题、时长、上场/下场备注、冲突标记
  （开关/说明/标记人）、`deleted` 墓碑；每个节目内嵌 `cast: Y.Array<Y.Map>`
  与 `props: Y.Array<Y.Map>`。
- `annotations: Y.Array<Y.Map>` —— 批注：`programId` 外键、正文、作者名/颜色/角色、
  时间、解决状态。节目删除只置墓碑、不删节目记录与批注，因此批注可判定为悬挂。

### 同步协议（BroadcastChannel）

同源两个页签通过 `BroadcastChannel('muxu-stage-program-v1')` 通信：

- 本机事务的 Yjs 增量 update（origin = `LOCAL_ORIGIN`）实时广播 `{k:'upd', u}`；
- 新页签启动 / 重连时发 `hello`，携带 `Y.encodeStateAsUpdate(doc)` 全量状态与
  本端 presence；对端应用后回 `state`（同样携带全量状态），双方做一次幂等全量合并；
- `pres` 消息以 ~50ms 节流 + 1s 心跳广播光标/选中/拖拽；`leave` 与 4s 超时清理远端。

Yjs update 的应用是幂等的，全量 state 与增量混发不会产生重复结构。

### 离线与合并

`setOnline(false)` 关闭本端传输闸门（不发不收），但 Yjs 文档与 IndexedDB 写入照常；
恢复后重新 `hello/state` 全量交换，CRDT 自动合并离线期间两边的所有事务。
`scripts/verify-crdt.mjs` 第 3 组专门构造了「断网窗口内两个端并发把**同一个**节目
拖到不同位置」的最坏情况：Y.Array 合并后可能出现同 id 的两个存活项，
`model.reconcileOrder()` 按确定性规则（清墓碑/缺失项、重复 id 保留顺序中首次出现）
修复；修复事务本身也会同步，两端收敛到同一顺序。节目数据在 `programs` Map 中，
顺序修复不丢任何内容。

### 本地持久化

- IndexedDB（`muxu-stage-db-v1 / y-updates`）以**只追加 update 日志**保存本机
  origin 的事务；启动时按序回放。多个页签共享同一库，日志只增不改；
  刷新后节目、时长、演员表/道具、批注全部还在（E2E 已验证）。
- 身份（名字/颜色/角色）存 `localStorage`；`?role=sm` 链接可在打开时强制角色人格。

### 角色权限

权限是**页面内的角色视图约束**（无登录、无服务端鉴权）：编排组可写结构与内容，
舞台监督只能写批注与冲突标记；UI 上通过 `disabled` / 锁定手柄 / 隐藏编辑入口实现。
协同层同步的是同一份 Yjs 文档，角色切换只改变本端能发起的操作。

## 跨机器 / 真实多人部署

当前传输层选用 BroadcastChannel，覆盖题目要求的「同一浏览器两个页签」场景，
且零后端、开箱即跑。若要让不同机器 / 不同浏览器协同，只需把 `collab.js` 的
Transport 换成 Yjs 官方 `y-websocket`（或 `y-webrtc`）：数据层、操作与合并逻辑
完全不变；生产环境再在 WebSocket 服务端加房间与鉴权，并把角色权限从 UI 约束
升级为服务端/CRDT 子文档级写权限即可。

## 已验证结果

- `npm run build` 通过（Svelte 编译 + Rollup，产物约 160KB JS / 27KB CSS，gzip ~56KB / 6KB）。
- `npm run verify:crdt`：4 组 CRDT 合并场景全部通过。
- `npm run verify:e2e`：19 组双页签断言全部通过，无未捕获页面异常；
  关键画面截图在 `.verify/e2e-shot-*.png`。
