# 翻糖蛋糕结构工作台（Fondant Cake Structure Studio）

给**异形定制多层翻糖蛋糕造型师**使用的三维结构编辑工具：新建三层蛋糕 → 按客户人数定底层直径 →
逐层调直径 / 高度 / 错位角度 → 系统用 **manifold-3d 实体布尔**重算层间接触面、自动重排承重柱并
校验柱顶是否从上层边缘露出（红点）、判断上层悬空比例与整体高瘦运输风险 → 一键生成交给组装师的
**分层结构图**（可打印 / 另存 PDF / 下载 SVG / 导出 JSON）。

> 面向单件异形定制蛋糕；量产标准款有标准模具与配方表，用不上这套逐参数结构校验。

## 技术栈

- **Svelte 4**（响应式界面，`src/components` + `src/App.svelte`）
- **three.js 0.169**（WebGL 渲染、OrbitControls、射线拾取、环形把手拖拽、尺寸参考线）
- **manifold-3d 3.5**（WASM 实体布尔：薄层探针 `intersect` 求真实接触面面积/轮廓/形心）
- **Vite 5** 构建；无其他运行时依赖

## 快速开始

```bash
npm install
npm run dev        # 开发模式，默认 http://127.0.0.1:5173
npm run build      # 生产构建到 dist/
npm run preview    # 预览生产构建，http://127.0.0.1:4173
```

打开页面后：在开始弹窗输入客户人数（默认 20 → 底层 Ø24 cm，人数档映射见 `src/lib/model.js`
`SERVING_TABLE`），选择初始圆柱/方体，点「创建三层蛋糕」。方案自动保存到浏览器 localStorage。

## 工作流与功能对应

| 需求 | 实现 |
| --- | --- |
| 按人数定底层直径 | 开始弹窗人数步进器 + `bottomSizeForGuests()` 分档（1–6 人 Ø16 … 81–120 人 Ø44） |
| 三层、每层圆柱/方体可选 | 每层独立形状切换；圆柱用直径、方体用边长，布尔与渲染分别处理 |
| 拖直径整层变粗变细 / 拖高度 | 左栏滑块（5–46 cm / 5–20 cm），three 模型与分析实时重建 |
| 错位角度用环形把手转，上层跟着歪出去 | 选中层外围橙色 Torus 环 + 旋钮；指针增量角拖拽（`scene.js`），错位沿堆叠**逐级累加**，带动其上方所有层；另有错位量滑块与角度滑块 |
| 每改一次重判承重柱、露边标红点 | `stores.js` 55ms 防抖 → `analysis-core.js` 重算；柱圆盘与上层边界解析校验，暴露柱在 3D 柱顶渲染脉冲红点+光晕，右栏柱 chip 标红，层列表红点徽标 |
| 接触面用实体布尔算 | 每层界面在 manifold 坐标系（XY=蛋糕 XZ，Z=堆叠方向）建 0.4 cm 探针实体，`lower.intersect(upper)`，面积=`volume/T`，`slice(0).toPolygons()` 取接触轮廓与形心；3D 青色面片与图纸平面均来自该结果 |
| 错位过大悬空超比例 → 提示加中柱 | 悬空率 = 1 − 接触面积/上层面积，阈值 28%（`OVERHANG_LIMIT`）；预警卡一键在**接触区形心**添加中柱（r=1.15），进入 3D、柱位表与图纸 |
| 改中间层直径，上下接触面联动、柱 2→3 | 柱数按被支撑层尺寸自动分档：<19 cm 两根、19–27 三根、≥27 四根；柱位锚定下层节圆（系数 0.55，并 clamp 到上层安全半径），改中层尺寸同时影响接口①柱数与接口②节圆；日志记录「2 根 → 3 根」 |
| 整体比例参考线 + 运输风险 | 右栏 H/D₀ 仪表（1.08 关注 / 1.22 危险）；3D 场景有总高竖线、底层直径横线、D₀ 等长紫色参考段与比值标签；超阈值给运输提示 |
| 分层结构图交组装师 | `src/lib/diagram.js` 生成 1240×1960 SVG：侧视尺寸链、整体俯视总览、底板平面、两张接口柱位平面（含接触区/错位箭头/红点）、每层尺寸表、柱位坐标表（X/Z/柱径/状态）、底板尺寸、风险结论、签字栏；图纸页支持打印（`@media print` 只输出图纸）、下载 SVG、导出 JSON |

## 目录结构

```
index.html / vite.config.js / package.json
src/
  main.js
  app.css                  # 工坊暖色主题、控件、打印样式
  App.svelte               # 顶栏 + 三栏布局 + 视图切换
  lib/
    model.js               # 数据模型、人数映射、二维几何、柱位排布、阈值
    analysis-core.js       # manifold 布尔接触 + 柱位校验（纯计算，可 Node 测试）
    contact.js             # 浏览器端 manifold wasm 加载（?url 资源）
    stores.js              # Svelte stores、动作、防抖分析流水线、localStorage、日志
    scene.js               # CakeScene：three 渲染/拾取/环拖/红点脉冲/参考线/自适应取景
    diagram.js             # 组装结构图 SVG 生成器
  components/
    StartScreen.svelte     # 新建/继续方案弹窗
    Viewport.svelte        # 画布挂载、场景生命周期、rAF 节流同步、HUD
    LeftPanel.svelte       # 方案、层列表、选中层参数、底板、判断日志
    RightPanel.svelte      # 比例仪表、接口分析卡、柱位模式/中柱、风险汇总
    DiagramSheet.svelte    # 图纸页：打印 / SVG / JSON 导出
scripts/
  smoke-manifold.mjs       # manifold API 冒烟（npm run smoke:manifold）
  test-analysis.mjs       # 6 组参数场景的分析流水线断言式打印（npm run test:analysis）
  browser-check.mjs        # 无头 Chrome 端到端验证（需先起 preview/dev，puppeteer-core）
  diagram-shot.mjs / diagram-red-shot.mjs / rasterize-svg.mjs
  shots/                   # 验证截图与生成的 SVG/PNG（QA 产物）
```

## 验证

- `npm run smoke:manifold`：Node 下验证交集/体积/包围盒/网格/slice 等 API。
- `npm run test:analysis`：默认三层、中层加大 2→3 柱、错位 7cm@0°/90° 的红点方向、
  全方体+中柱、高瘦比例等场景，输出接触面积/悬空率/每柱边距与状态。
- `npm run build`：Svelte + Vite 生产构建通过，manifold.wasm 作为资产输出。
- 无头 Chrome E2E（`npm run preview` 后 `npm run check:browser`；可用
  `BASE_URL=http://127.0.0.1:5174/` 指向 dev）：覆盖新建 → 调径柱数变化 → 错位红点 →
  加中柱 → **真实指针拖拽环形把手改变角度** → 图纸 SVG 完整性，10 项断言全过、无控制台错误。
  `scripts/shots/` 内有各阶段截图与整图渲染 PNG。

## 单位与坐标约定

- 所有尺寸内部单位为 **cm**；three.js 中 Y 向上，水平面为 X/Z。
- 每层 `offsetAngle` 是该层中心相对下一层中心的偏移方向角：0° = +X，90° = +Z；
  偏移量 `offsetDist` 为两级中心距。世界中心逐级累加。
- 柱位表坐标原点为**底板中心**（= 底层中心），X 向右、Z 向前。
- 柱半径默认 0.5 cm（Ø10 mm 承重栓），中柱 1.15 cm；层间托板厚 0.25 cm，底板厚 0.7 cm。

## 说明

- 柱位/悬空/比例校验是**设计辅助判断**（几何与面积规则 + 实体布尔接触），不替代结构工程师
  对真实蛋糕荷载、材料与运输工况的核算；图纸风险项需组装师现场复核。
- 方案仅存于浏览器 localStorage；「下载方案 JSON」可归档或交接。
