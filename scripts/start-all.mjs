/**
 * 开发联调一键启动：同时拉起模拟接口服务与 Vite 开发服务器。
 * 用法：
 *   npm run dev:all                 # API 默认 8787，Web 5173（/api 代理到 API）
 *   API_PORT=41237 npm run dev:all  # API 占用时自动改用指定/随机空闲端口
 * 端口被占用且未指定 API_PORT 时，会自动挑选一个空闲端口，并让 Vite 代理指向它。
 *
 * 生产演示（单端口、Workbox 完整生效）请用：npm run build && npm start
 * （mock 服务直接托管 dist；端口冲突时：PORT=xxxx npm start，浏览器打开对应端口即可，
 *   前端默认同源调用 /api，无需额外配置）。
 */
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';

function findFreePort(preferred) {
  return new Promise((resolve) => {
    const tryListen = (port) => {
      const server = net.createServer();
      server.on('error', () => {
        if (port !== 0) tryListen(0); // 首选端口被占 → 随机空闲端口
        else resolve(0);
      });
      server.listen(port, '127.0.0.1', () => {
        const chosen = server.address().port;
        server.close(() => resolve(chosen));
      });
    };
    tryListen(preferred || 0);
  });
}

const children = [];

function run(name, cmd, args, color, envExtra = {}) {
  const child = spawn(cmd, args, {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: isWin,
    env: { ...process.env, ...envExtra },
  });
  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
  const pipe = (stream) => {
    stream.on('data', (d) => {
      for (const line of d.toString().split(/\r?\n/)) {
        if (line.trim()) process.stdout.write(`${prefix}${line}\n`);
      }
    });
  };
  pipe(child.stdout);
  pipe(child.stderr);
  child.on('exit', (code) => {
    console.log(`${prefix}进程退出 code=${code}`);
    shutdown(code ?? 0);
  });
  children.push(child);
  return child;
}

function shutdown(code = 0) {
  for (const c of children) {
    try { c.kill(); } catch { /* ignore */ }
    if (isWin) {
      try { spawn('taskkill', ['/pid', String(c.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* ignore */ }
    }
  }
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

const apiPort = Number(process.env.API_PORT) || (await findFreePort(8787));
run('api', process.execPath, [path.join(ROOT, 'server', 'mock-server.mjs')], '36', { PORT: String(apiPort) });
run('web', isWin ? 'npm.cmd' : 'npm', ['run', 'dev'], '33', { API_PORT: String(apiPort) });

console.log('────────────────────────────────────────────────────────');
console.log(`  API 模拟服务 : http://127.0.0.1:${apiPort}/api/health`);
console.log(`  Web 开发服务器: http://127.0.0.1:5173 （/api 已代理到 ${apiPort}）`);
console.log('  提示：生产/PWA 离线体验请用 npm run build && npm start');
console.log('────────────────────────────────────────────────────────');
