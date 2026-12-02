# 同人展摊位申请页 · 低代码搭建器（SvelteKit）

给同人展运营组使用的摊位申请页低代码搭建器：从左侧组件栏拖拽控件拼页面，
拖动时显示落点提示线并吸附网格 / 相邻控件边缘，重叠放置会被拦截；
控件可绑定摊位单字段（摊位名、社团名、分区、期望尺寸等），预览填写的值会进入提交结果；
页面可保存多个版本并字段级对比；一键导出**可独立运行**的页面源码，
导出包自带零依赖 Node 服务，提交数据保存在本地 JSON，不依赖任何外部服务 / CDN / 第三方 API。

## 快速开始

```bash
npm install
npm run dev        # 搭建器：http://127.0.0.1:5173 （端口被占用时自动顺延）
```

生产构建与运行（SvelteKit adapter-node）：

```bash
npm run build
npm start          # http://127.0.0.1:3000 （可用 PORT=3100 node build/index.js）
```

> 搭建器是纯客户端交互工具（路由已设置 `ssr = false`），版本与当前稿保存在浏览器 localStorage。

## 功能与操作对照

| 需求 | 实现 |
| --- | --- |
| 左侧组件栏 7 类控件 | 输入框、下拉选择、单选组、日期、图片上传、说明文字、分栏容器（`src/lib/components/Palette.svelte`） |
| 拖到画布 / 嵌套进容器 | 统一指针拖拽控制器 `src/lib/builder/dnd.js`；拖到分栏投放区显示插入线，松开即嵌套；支持容器间移动与排序、子控件拖出到画布 |
| 落点提示线 + 吸附 | 拖拽中渲染参考线；`snapCandidateRect` 对齐相邻控件的左/中/右边、顶/中/底边与画布边界，未命中时吸附 8px 网格；画布本身绘制 8px / 48px 网格并随缩放换算坐标 |
| 重叠拦截 + 提示 | 候选矩形与其他顶层卡片做相交检测，重叠时落点框变红抖动、Toast 提示具体冲突控件，松开不提交（移动则原位保留） |
| 属性面板 | 选中控件后可改标题、占位提示、必填开关、宽度（滑块 + 25/50/75/100 预设；分栏内为比例权重）、下拉/单选选项、说明内容、字段绑定；未选中时显示页面设置与绑定概览 |
| 画布 / 预览同步 | 画布设计态与预览填写态共用 `FieldControl.svelte` 和同一份 schema（Svelte 5 响应式 state），任何属性修改即时反映 |
| 绑定摊位单字段 | `BOOTH_FIELDS` 提供摊位名 `boothName`、社团名 `clubName`、分区 `zone`、期望尺寸 `expectedSize` 及联系人/电话/邮箱/布展日期/效果图/备注；绑定后提交结果以字段 key 为键 |
| 预览提交 | `PreviewModal` 内真实填写 + 必填校验，右侧实时展示提交 JSON 与字段映射；提交记录同时存浏览器 localStorage |
| 分栏比例布局 | 分栏子项以宽度值为 flex-grow 权重横向排列；调整容器整体宽度时子控件按比例缩放；窄屏自动堆叠（画布与导出页均有响应式规则） |
| 多版本保存 / 切换 / 对比 | 版本快照存 localStorage；版本弹窗可保存/切换/删除；对比弹窗提供 A/B 选择、字段级 diff 表（旧值→新值）、增删改统计与双栏并排预览 |
| 一键导出可运行源码 | `ExportModal` 可下载 ZIP（内置零依赖 ZIP 打包器 `src/lib/export/zip.js`），也会 `POST /api/export` 把文件写入 `exports/booth-app/` |
| 导出页独立起服务 + 本地提交 | 导出包内 `server.js`（仅 Node 内置模块）提供静态服务与 `POST /api/submissions`，数据写入 `data/submissions.json`；附 `start.bat` / `start.sh` / README |

## 导出产物怎么跑

工作区已预生成一份基于内置示例页面的导出包：`exports/booth-app/`（在搭建器里点「导出源码」会用当前页面覆盖同一目录，并生成 `exports/booth-app.zip`）。

```bash
cd exports/booth-app
node server.js          # 默认 http://127.0.0.1:8080 ，无需 npm install
# Windows 也可双击 start.bat；端口可改：PORT=8090 node server.js
```

打开 `http://127.0.0.1:8080/` 填写并提交，记录保存在：

```
exports/booth-app/data/submissions.json
```

也可用 `GET /api/submissions` 查看全部记录。导出页为原生 JS 渲染器（`app.js`），
读取内嵌的 schema（`index.html` 中 `#page-schema`），完整保留标题/占位/必填/宽度/分栏比例/字段绑定；
图片以 Data URL 随提交保存。若直接用 `file://` 打开 `index.html`，提交会兜底存入浏览器 localStorage。

## 目录结构

```
src/
  app.html / app.css              应用外壳与全局样式
  routes/
    +page.svelte / +page.js       搭建器页面（ssr=false）
    api/export/+server.js         导出接口：写 exports/booth-app + zip
  lib/
    builder/schema.js             节点模型、字段目录、几何/吸附/重叠/树操作/版本 diff
    builder/editor.svelte.js      全局响应式状态、选择、版本持久化、预览提交、Toast
    builder/dnd.js                指针拖拽控制器（新建/移动/嵌套/吸附/拦截）
    components/                   TopBar Palette Canvas CanvasNode FieldControl
                                  PropertyPanel Modal Toasts Icon FormRenderer/FormNode/FormFields
                                  PreviewModal VersionsModal CompareModal ExportModal Builder
    export/generate.js            导出源码文件生成器（HTML/JS/CSS/server.js/脚本/README）
    export/zip.js                 无依赖 ZIP(STORE+CRC32) 打包
scripts/
  generate-demo-export.mjs        用示例 schema 重新生成 exports/booth-app
  e2e-check.mjs                   Playwright + 本机 Chrome/Edge 的 54 项端到端校验
  debug-preview.mjs               预览提交链路调试脚本
exports/booth-app/                预生成的可独立运行导出包（运行后产生 data/）
```

## 自动化验证

`scripts/e2e-check.mjs` 覆盖：7 类组件、拖拽吸附参考线、重叠拦截 Toast 且不新增、
拖入分栏嵌套、标题/占位/宽度同步、面板绑定字段、预览必填提交与绑定键值、
版本保存与字段级对比计数、导出接口、导出页填写提交与 `submissions.json` 落盘。

```bash
# 先启动搭建器（默认 5173）与导出包服务（默认 8080），然后：
node scripts/e2e-check.mjs
# 自定义端口：BASE=http://127.0.0.1:5180 EXPORT_BASE=http://127.0.0.1:8091 node scripts/e2e-check.mjs
```

验证使用 `playwright-core`（已在 devDependencies）驱动本机已安装的 Chrome 或 Edge，无需下载浏览器。
最近一次完整运行结果：**54/54 通过**（截图见 `scripts/e2e-shots/`）；
生产构建 `npm run build` 与 `node build/index.js` 的页面 / 导出接口冒烟均通过；
导出包 `node server.js` 的静态资源、POST 提交、本地 JSON 持久化冒烟通过。
