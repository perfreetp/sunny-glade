# 同人展摊位申请页（导出包）

本目录由「同人展摊位申请页低代码搭建器」一键导出，是一个**可直接运行**的完整页面源码包。
不依赖任何外部服务、CDN 或 npm 第三方包。

## 快速运行

需要 Node.js 16+（安装：https://nodejs.org/ ）。

### Windows
双击 `start.bat`，或在本目录打开终端执行：

```bash
node server.js
```

### macOS / Linux

```bash
chmod +x start.sh
./start.sh
# 或
node server.js
```

启动后用浏览器打开：

- http://127.0.0.1:8080/

端口被占用时可换端口：`PORT=8090 node server.js`（Windows PowerShell：`$env:PORT=8090; node server.js`）。

## 提交数据存在哪里

- 所有表单提交（含绑定的摊位单字段：摊位名、社团名、分区、期望尺寸等）以 JSON 形式保存在本地：
  `data/submissions.json`（数组，每条含 id、receivedAt 与完整 data）。
- 图片上传以 data URL 形式随提交记录保存在该文件中。
- 也可用 `GET /api/submissions` 查看全部记录。

## 文件说明

| 文件 | 作用 |
| --- | --- |
| `index.html` | 页面结构，内嵌页面 schema（搭建结果） |
| `app.js` | 原生 JS 渲染器：按 schema 渲染控件、校验、提交 |
| `styles.css` | 全部样式（含分栏比例布局与手机响应式） |
| `schema.json` | 页面 schema 副本，便于二次开发 |
| `server.js` | 零依赖本地静态服务 + 提交接收/存储 API |
| `start.bat` / `start.sh` | 一键启动脚本 |

## 接口

- `POST /api/submissions`：接收提交 JSON，写入 `data/submissions.json`，返回 `{ ok, id, count }`。
- `GET /api/submissions`：返回全部本地提交。

直接用浏览器打开 `index.html`（file://）也能填写，提交会兜底保存在浏览器 localStorage；
但正式收集请使用 `node server.js`，数据才会写入服务器本地文件。
