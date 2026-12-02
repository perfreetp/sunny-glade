# 野外样带观测记录动态表单引擎

基于 Angular 22(signals + 独立组件)的野外生态调查动态表单系统。模板由 JSON Schema 描述,
引擎解释生成约 300 字段的分组折叠表单,支持字段联动、跨字段校验、本地草稿自动保存与模板版本迁移。

## 运行

```bash
npm install
npm start          # http://localhost:4200
npm test           # 单元测试(规则引擎 / 表达式 / 迁移,20 例)
npm run build      # 生产构建
node tools/smoke-test.mjs   # 端到端冒烟(需 dev server 运行中,22 项交互断言)
node tools/generate-schema.mjs  # 重新生成样例模板与历史草稿
```

页面工具栏可切换模板 v1/v2、载入两份历史草稿(v1 格式)演示迁移。

## 功能与实现

| 需求 | 实现 |
| --- | --- |
| JSON Schema 解释生成表单 | `public/assets/template-v1.json`(282 字段、15 分组),`FormStateService.loadTemplate` 编译为分组/字段模型 |
| 分组折叠 | `GroupComponent`,折叠状态计入草稿,恢复时展开离开时的活动分组 |
| 字段联动/显隐规则 | `core/rule-engine.ts`:编译期建依赖图并拓扑排序,运行期工作列表式增量求值,支持任意层串联(改上层连带算下层);隐藏字段对下游视为"不适用" |
| 三层联动示例 | 植被类型→乔木层开关→胸径/郁闭度/亚层数→亚层明细;干扰类型→放牧强度→载畜量 |
| 跨字段校验 | `core/expr.ts` 安全表达式求值器(无 eval),如 `q1_cover + q1_bareCover <= 100`、`basic_recordDate >= basic_establishDate`;错误挂到涉事字段并在顶部汇总,点击定位滚动+聚焦+高亮 |
| 1.5s 停顿自动存草稿 | `FormStateService.scheduleSave` 防抖 1500ms 写 localStorage;`beforeunload` 兜底 |
| 强刷/切分组原样恢复 | 草稿含值、折叠状态、滚动位置、焦点字段与光标选区,恢复时全部还原 |
| 百级字段不卡 | 每字段独立 signal(输入只更新本字段)、可见性/校验按依赖增量重算、全面 OnPush |
| 长物种清单虚拟滚动 | `SpeciesListComponent` 用 CDK `cdk-virtual-scroll-viewport`,60 条数据仅渲染约 13 行 DOM |
| 模板升级迁移 | `core/migration.ts`:按字段 id 映射旧值到新版 schema |
| 删除字段保留展示 | 旧草稿中已删除字段的非空值进入"历史值"只读表格(标签取自旧版模板) |
| 新增必填顶部提醒 | 新版新增的必填且无值字段汇总在顶部横幅,点击定位 |

## 模板格式要点

- **字段 id 是迁移的稳定键**,升级模板时 id 不变则值自动带过去。
- 显隐规则:`{ target, when: [{ field, op, value }], combinator }`,
  op 支持 `eq/neq/in/gt/lt/gte/lte/truthy/falsy`;条件全部满足(all)或任一(any)时显示,否则隐藏。
- 跨字段校验:`{ id, fields, message, expr }`,expr 中字段 id 把点号换成下划线
  (如 `q1.cover` 写作 `q1_cover`),支持 `&& || ! 比较 算术 括号 isEmpty(x)`。

## 目录

```
src/app/
  models/schema.model.ts   模板/草稿/迁移结果类型
  core/expr.ts             表达式求值器(跨字段校验用)
  core/rule-engine.ts      显隐规则编译 + 拓扑排序 + 增量求值
  core/form-state.service.ts  状态中枢:每字段 signal、校验、自动保存、恢复
  core/draft.service.ts    localStorage 草稿读写
  core/migration.ts        模板升级迁移
  components/              分组 / 字段 / 物种清单(虚拟滚动)
public/assets/             template-v1/v2.json、draft-old-a/b.json(由 tools/generate-schema.mjs 生成)
tools/smoke-test.mjs       无头浏览器端到端冒烟测试
```
