/*
 * 同人展摊位申请页 —— 零依赖本地服务（Node >= 16）
 * 启动：node server.js   （或双击 start.bat）
 * 访问：http://127.0.0.1:8080
 * 提交数据保存在 ./data/submissions.json（本地文件，不依赖任何外部服务）
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'submissions.json');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_BODY = 20 * 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

function ensureDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, '[]', 'utf8');
}
function readDb() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch (e) { return []; }
}
function writeDb(arr) {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(arr, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}
function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

const server = http.createServer(function (req, res) {
  const url = new URL(req.url, 'http://' + HOST + ':' + PORT);
  const pathname = decodeURIComponent(url.pathname);

  if (req.method === 'POST' && pathname === '/api/submissions') {
    let size = 0;
    const chunks = [];
    let aborted = false;
    req.on('data', function (c) {
      size += c.length;
      if (size > MAX_BODY) { aborted = true; sendJson(res, 413, { ok: false, error: '提交内容过大（图片请压缩）' }); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', function () {
      if (aborted) return;
      let payload;
      try { payload = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch (e) { sendJson(res, 400, { ok: false, error: '请求体不是合法 JSON' }); return; }
      ensureDb();
      const db = readDb();
      const id = (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2, 10));
      const record = Object.assign({ id: id, receivedAt: new Date().toISOString() }, payload);
      db.push(record);
      writeDb(db);
      console.log('[submit] #' + id + ' 已保存，累计 ' + db.length + ' 份');
      sendJson(res, 200, { ok: true, id: id, count: db.length });
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/submissions') {
    ensureDb();
    const db = readDb();
    sendJson(res, 200, { ok: true, count: db.length, submissions: db });
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    let rel = pathname === '/' ? '/index.html' : pathname;
    const filePath = path.normalize(path.join(ROOT, rel));
    if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('403 Forbidden');
      return;
    }
    fs.readFile(filePath, function (err, data) {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found: ' + pathname);
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
    return;
  }

  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('405 Method Not Allowed');
});

server.listen(PORT, HOST, function () {
  ensureDb();
  console.log('==============================================');
  console.log('  同人展摊位申请页服务已启动');
  console.log('  访问地址: http://' + HOST + ':' + PORT + '/');
  console.log('  提交数据: ' + DB_FILE);
  console.log('  按 Ctrl+C 停止服务');
  console.log('==============================================');
});
