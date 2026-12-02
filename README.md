# 生态调查 · 野外方法流程离线采集系统

面向生态调查队采样员的野外离线采集 PWA：**现场无信号时按调查方法模板逐项录入样方数据（经纬度、植被盖度、土壤分层厚度与颜色、地表照片），全部数据与照片先落 IndexedDB；回到营地联网后自动批量补传到模拟接口服务；服务端版本号比对发现双人修改冲突时，逐字段并排展示两边取值，由采样员逐条选择保留哪边；照片按块上传、中断后断点续传；失败记录进入待处理区并写明原因、可重试；方法模板可另存为新版本下发，旧样方始终按原版本校验。**

技术栈：**React 18 + Vite 5 + Workbox（vite-plugin-pwa，injectManifest 自研 SW）+ IndexedDB（原生封装）**；模拟接口服务为**零依赖 Node.js**（内置 http/fs/crypto），并可直接托管 `dist/` 构建产物实现单端口演示。

---

## 一、快速开始

```bash
# 1. 安装依赖（Node 18+，开发机为 Node 26 验证通过）
npm install

# 2. 生成 PWA 图标（仓库已附带生成结果，一般无需重跑）
npm run icons

# 3. 构建前端（产出 dist/，含 Workbox Service Worker）
npm run build

# 4. 启动模拟接口服务并托管前端（单端口，推荐演示方式）
npm start            # 默认 http://127.0.0.1:8787
# 若 8787 被占用：PORT=41237 npm start，然后打开 http://127.0.0.1:41237
```

打开浏览器（建议 Chrome/Edge，手机模式或真机均可）访问上述地址即可。首次打开会自动播种演示数据（2 个调查项目、4 个样方、4 条记录、4 张演示地表照片），约 1.6 秒后若在线会自动把队列批量补传到服务端。

**开发模式（热更新 + API 代理）：**

```bash
npm run dev:all      # 同时启动 mock API（默认 8787）与 Vite（http://127.0.0.1:5173）
                     # 8787 被占用时自动选择空闲端口，并让 /api 代理指向该端口
# 或分两个终端：
npm run server       # 终端 A：模拟接口 8787
npm run dev          # 终端 B：Vite 5173（/api 已配置代理到 8787）
```

> 前端默认**同源**调用 `/api`：`npm start` 时前后端同端口；`npm run dev/preview` 时由 Vite 代理。也可以在「同步中心 → 接口服务地址」填写任意绝对地址（持久化到 localStorage）。

**自动化验证：**

```bash
npm run test:api     # 24 项接口端到端测试（自动在 8799 端口、临时数据目录启动服务）
npm run e2e          # 22 项真实浏览器 E2E（需系统 Chrome/Edge；puppeteer-core 已在 devDependencies）
                     # 先 npm run build 并启动 npm start，然后：E2E_BASE=http://127.0.0.1:8787 npm run e2e
```

当前仓库代码的验证结果：**API 冒烟 24/24 通过；Puppeteer E2E 22/22 通过**（覆盖首屏渲染、SW 注册与接管、黄色校验拦截、合规提交自动同步、一键双人冲突演练、逐字段裁决合并、照片双端显示、模板编辑器）。

---

## 二、需求与实现对照

| 需求 | 实现位置 | 说明 |
|---|---|---|
| React + Workbox + IndexedDB | `src/`、`vite.config.js`、`src/sw.js`、`src/lib/db.js` | React 18 组件化；Workbox 用 `injectManifest` 模式打包自研 SW（预缓存外壳 + `/api` NetworkOnly + 服务端照片 CacheFirst）；IndexedDB 七张对象仓库存项目/样方/记录/模板版本/照片 Blob/上传断点/KV |
| 三层组织：调查项目 → 样方 → 采样记录 | `src/pages/ProjectsPage.jsx`、`ProjectDetailPage.jsx`、`QuadratPage.jsx`、`RecordEditPage.jsx`；服务端 `projects/quadrats/records` | 项目下建样方（样方记录中心经纬度），样方下建多条采样记录；列表页带层级计数与状态 |
| 经纬度 / 植被盖度 / 土壤分层厚度颜色 / 地表照片 | `src/lib/domain.js`（模板 v1 字段）、`src/components/FieldInputs.jsx`、`PhotoCapture.jsx` | GPS 字段支持设备定位（`navigator.geolocation`）与手动录入、精度校验；盖度 0–100%；土壤 1–5 层，每层厚度 1–200cm + 比色颜色（9 色带色块）；照片调起相机 `capture="environment"`/相册，压缩到最长边 1600 后 Blob 入库 |
| 模板逐项校验范围、缺项/超范围当场标黄、不能提交 | `src/lib/validation.js`、`RecordEditPage.jsx`、`FieldInputs.jsx` | 纯函数校验产出字段级错误（含土壤逐行错误）；错误字段与容器黄色高亮（`--warn-bg`）；提交时二次校验，失败则显示汇总并滚动到首个错误，不进入队列 |
| 断网时数据连同照片先写本地库 | `src/lib/db.js`、`PhotoCapture.jsx`、`store.jsx` | 任何录入/拍照即时写 IndexedDB（照片存原始/压缩 Blob）；离线横幅 + `navigator.onLine` 状态；SW 预缓存保证 App 外壳离线可打开 |
| 回营地联网自动批量补传 | `src/lib/sync-engine.js`、`src/lib/api.js` | 触发时机：启动在线自动同步、`online` 事件、页面回前台、每 45s 检查队列、记录提交后、手动按钮；实体按 10 项分批 `POST /api/sync/batch` |
| 服务端版本号比对 | 记录/项目/样方均有单调 `version`；模板有 `versionNumber` | 推送携带 `baseVersion`；服务端发现 `existing.version > baseVersion` 时不覆盖，返回 `conflict` + 服务端完整快照；模板版本列表用于下发比对 |
| 同一音源样方两人修改 → 逐字段并排、本人逐条选择 | `src/pages/ConflictPage.jsx`、服务端 `/api/sync/resolve` | 自动 diff 模板全部字段（GPS/土壤数组/照片/标量）；每个差异字段左右两列卡片（本机采样员 vs 对方采样员，含照片缩略图与土壤色点）；逐字段单选、一键全选、进度条；未选完不能提交；裁决按选择合并后服务端版本 +1 |
| 照片按块上传、中断断点续传 | `src/lib/photo-sync.js`、`server/mock-server.mjs`（photos 路由） | 256KiB/块；`init` 返回已收块 → `PUT chunks/i` → `complete` 合并并 SHA256 校验；每块进度持久化到 `photoJobs`；重试时以服务端 `status` 为准只补缺失块；E2E/冒烟验证中断后 `[0,1]` 续传与哈希一致 |
| 失败记录留待处理区、写明原因、可重试 | `SyncCenterPage.jsx` 待处理区、`sync-engine.js` | 网络失败/服务端拒绝/照片中断都把记录置 `failed` 并写 `syncError`（如“照片分块上传中断：…（可重试，已传分块保留）”）；每条可点“重试”；同步日志保留最近 120 条 |
| 模板另存新版本再下发、旧样方按原版本校验 | `TemplatesPage.jsx`、`seed.js`、`RecordEditPage.jsx` | 模板编辑器可改版本号/变更说明/字段必填与数值范围、增删自定义字段；可“仅存本机”或“发布到服务端”；每条记录锁定 `templateId + templateVersionNumber`，录入页精确取该版本校验；新记录默认用最新版；同步时拉取服务端模板版本入库 |

---

## 三、目录结构

```
workspace/
├── index.html                  # 入口 HTML（中文、viewport、主题色、favicon）
├── vite.config.js              # Vite + vite-plugin-pwa（injectManifest）+ 代理
├── package.json
├── public/
│   ├── favicon.svg
│   └── icons/                  # 192/512/maskable PNG（scripts/make-icons.mjs 生成）
├── src/
│   ├── main.jsx                # React 挂载 + workbox-window 注册 SW/更新刷新
│   ├── App.jsx                 # 骨架：顶栏状态/采样员切换、侧栏+移动底栏、哈希路由
│   ├── store.jsx               # Context 状态层：IDB 读写、actions、自动同步调度、Toast
│   ├── router.jsx              # 极简哈希路由（离线友好）
│   ├── styles.css              # 设计系统（移动优先、黄色校验态、响应式）
│   ├── sw.js                   # Workbox SW 源码（预缓存清单注入、NetworkOnly/CacheFirst）
│   ├── lib/
│   │   ├── domain.js           # 共享领域定义：模板 v1、采样员、土壤色、常量（服务端共用）
│   │   ├── db.js               # IndexedDB 封装（7 个 store + KV + 照片 Blob）
│   │   ├── validation.js       # 模板驱动校验 + 值格式化
│   │   ├── api.js              # 接口客户端 + 故障注入开关 + 地址配置
│   │   ├── sync-engine.js      # 同步引擎：批量补传/版本比对/冲突/裁决/演练/重置
│   │   ├── photo-sync.js       # 照片分块上传与断点续传
│   │   ├── seed.js             # 演示种子数据（项目/样方/记录/模板/照片）
│   │   ├── demo-photo.js       # Canvas 生成演示地表照片 Blob
│   │   ├── geo.js              # 设备定位封装
│   │   └── bus.js              # 事件总线 + Toast
│   ├── components/
│   │   ├── ui.jsx              # Btn/Modal/Confirm/Toast/徽章/进度条/页头等
│   │   ├── FieldInputs.jsx     # 6 类模板字段渲染 + 黄色错误态 + 土壤编辑器
│   │   ├── PhotoCapture.jsx    # 拍照/相册、压缩、Blob 入库、上传进度
│   │   └── PhotoThumb.jsx      # IDB 照片缩略图
│   └── pages/
│       ├── ProjectsPage.jsx        # 项目列表 + 新建项目
│       ├── ProjectDetailPage.jsx   # 项目概况 + 样方列表 + 新建样方（坐标）
│       ├── QuadratPage.jsx         # 样方详情 + 记录时间线
│       ├── RecordEditPage.jsx      # 核心录入页（校验/标黄/提交门禁/示例填充）
│       ├── SyncCenterPage.jsx      # 统计/待处理区/冲突队列/日志/演练/故障模拟/设置
│       ├── ConflictPage.jsx        # 字段级并排裁决
│       └── TemplatesPage.jsx       # 模板版本时间线 + 另存新版本编辑器
├── server/
│   ├── mock-server.mjs         # 零依赖模拟接口 + 静态托管（版本/冲突/分块照片/重置）
│   └── smoke-test.mjs          # 24 项端到端 API 测试
└── scripts/
    ├── make-icons.mjs          # 零依赖 PNG 图标生成器
    ├── start-all.mjs          # dev:all 并行启动（自动选空闲端口）
    └── e2e-check.mjs          # Puppeteer 真实浏览器 E2E（22 项）
```

---

## 四、数据模型与同步协议

**本地 IndexedDB（`eco-field-survey-db` v1）**

- `projects`：`{ id, code, name, region, leader, startDate, endDate, description, templateId, syncState, serverVersion }`
- `quadrats`：`{ id, projectId, code, name, location:{lat,lng,accuracy}, note, syncState, serverVersion }`
- `records`：`{ id, projectId, quadratId, templateId, templateVersionNumber, templateVersion, samplerId, samplerName, status, serverVersion, syncError, conflict, values, createdAt, updatedAt }`
  - `status`：`draft | pending | syncing | synced | failed | conflict`
  - `values` 按模板字段 key 存放：`recordDate/weather/gps{lat,lng,accuracy,source}/altitude/slope/vegetationCover/dominantSpecies/soilLayers[{thickness,color}]/surfacePhoto(photoId)/notes`
  - `conflict`：`{ serverRecord, detectedAt, clientId }`
- `templates`：key 为 `` `${id}@${versionNumber}` ``，存完整模板文档（含 fields 校验规则）
- `photos`：`{ id, blob:Blob, name, type, size }`（照片本体，离线可用）
- `photoJobs`：`{ photoId, uploadId, totalChunks, chunkSize, doneChunks[], status, error }`（续传断点）
- `kv`：当前采样员、clientId、API 地址、同步日志、种子标记、最近同步时间

**HTTP 协议（模拟服务，CORS 全开）**

| 方法路径 | 作用 |
|---|---|
| `GET /api/health` | 探活与计数 |
| `GET /api/templates` / `POST /api/templates` | 模板全部版本 / 发布新版本 |
| `POST /api/sync/batch` | `{clientId, items:[{kind,id,baseVersion,payload}]}` → 每项 `accepted(+serverVersion)` / `conflict(+serverRecord)` / `error` |
| `GET /api/sync/records/:id` | 读取服务端记录 |
| `POST /api/sync/resolve` | `{recordId, choices:{field:'local'\|'server'}, mergedValues, baseVersion}` → 合并后记录（version+1） |
| `POST /api/photos/init` | `{photoId,size,chunkSize,totalChunks,...}` → `{uploadId, received[]}` |
| `GET /api/photos/uploads/:uid/status` | 已收分块索引（续传依据） |
| `PUT /api/photos/uploads/:uid/chunks/:i` | 上传分块（octet-stream） |
| `POST /api/photos/uploads/:uid/complete` | 合并 → `{url,size,sha256}` |
| `GET /api/photos/:photoId` | 读取合并后的照片 |
| `POST /api/admin/reset` | 清空演示业务数据与照片（保留内置模板） |

服务端持久化在 `server/data/`（`db.json` + `uploads/` + `photos/`，运行时自动创建、已被 `.gitignore` 忽略）。可用 `PORT` / `HOST` / `DATA_DIR` 环境变量覆盖。

---

## 五、推荐演示路径（约 3 分钟）

1. `npm run build && npm start`，浏览器打开 `http://127.0.0.1:8787`（移动端视图更佳）。
2. 首页可见两个种子项目；顶栏显示「服务已连接」，日志显示启动自动同步完成（9 项实体、3 张照片）。
3. 进入项目「澜沧江源区高寒草地生态调查」→ 样方 **Q-02 昂赛乡高山草甸样方** → 打开草稿 `李梅 的采样记录`：可见盖度 135、坡度 120、经纬度空缺、第二层土壤缺厚度/颜色、缺照片全部**黄色标黄**，顶部汇总 5 项问题；点提交被拦截。点「✨ 填入合规示例」→ 照片生成并预览 →「校验并提交」→ 自动同步并跳转样方页显示「已同步（服务端版本 v1）」。
4. 进入「同步中心」→ 点 **⚖ 一键演练：两名采样员改同一样方**：系统自动完成李梅基线同步 → 模拟王强在另一设备上传新照片并把盖度改为 74、土壤改色、坐标微调 → 李梅基于旧版本再改为 68 → 版本比对拦截生成冲突 → 自动跳转裁决页。
5. 裁决页 7 个差异字段左右并排（含两张地表照片对比）；可逐字段点选或「全部保留本机/对方」；未选完提交按钮禁用；提交后合并为服务端 v3，样方页显示已同步。
6. 故障与续传演示：同步中心打开「注入：下一个照片分块中断」，在任意记录上触发同步（或重置后走演练），可见照片分块传到一半失败、记录进入待处理区并写明原因；关闭/保持注入后点重试，客户端查询服务端已收块并**只补传缺失块**，最终 SHA256 一致。「注入：接口服务完全不可达」可演示纯离线队列保留。
7. 「方法模板」页点「另存为新版本」→ 新增一个必填数值指标（如枯落物盖度 0–100）→「保存并发布到服务端下发」；之后新建记录默认用 v2，而 Q-01/Q-03 等旧记录仍显示并按 `v1.0.0 (#1)` 校验。
8. 离线 PWA：DevTools → Application → Service Workers 可见 `sw.js` 已激活并接管；勾选 Offline 后刷新页面仍可打开 App 外壳，录入与排队照常。

> 切换顶栏采样员（李梅/王强/赵晓）可模拟不同采样员身份；冲突演练内部固定以「王强（client-wang-demo）」作为对方设备。

---

## 六、验证记录

- `npm run test:api`：**24/24 通过**——健康/模板播种、v2 发布、三层批量同步、A→B→陈旧 A 的版本号冲突、裁决逐字段合并（v3）、分块 `[0,1]` 中断续传、合并 SHA256 与字节一致、缺块 409、管理重置。
- `node scripts/e2e-check.mjs`（puppeteer-core + 系统 Chrome，390×844 移动视口）：**22/22 通过**——种子渲染、Workbox SW 注册且 `controller` 接管、黄色字段与提交拦截、示例→提交→同步已同步、演练生成 7 个差异字段卡片与 14 个选择列、冲突双照片（本地 Blob 与服务端合并图均 `naturalWidth=960`）、未选拦截、全选裁决→服务端 v3（盖度保留本机 68）、模板编辑器、无未捕获脚本错误。
- `npm run build`：Vite + vite-plugin-pwa `injectManifest` 构建成功，预缓存 12 个条目（约 315 KiB），SW 内 Workbox 运行时已打包、**无 CDN 运行时依赖**。

## 七、说明与边界

- 模拟接口服务是教学/评测用的零依赖实现，数据落本地 JSON/文件；生产环境可按同一 HTTP 协议替换为真实后端（客户端仅需改「接口服务地址」）。
- 演示照片由 Canvas 生成；真实使用时通过相机/相册采集真实照片（自动压缩）。
- 定位在非安全上下文（如 `http://非localhost`）可能不可用，此时可手动录入经纬度，校验范围与精度规则不变。
- 共享机器上若 8787 等常用端口被其他进程占用，使用 `PORT=<空闲端口> npm start`（同源自动适配）或 `npm run dev:all`（自动选端口并联动代理）。
