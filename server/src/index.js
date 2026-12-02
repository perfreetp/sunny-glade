import express from 'express';
import cors from 'cors';
import { PORT, DEMO_CONFIG } from './config.js';
import { authRouter, apiRouter } from './routes.js';

const app = express();
app.use(cors());
app.use(express.json());

// 模拟网络/业务延迟：按路由类别取参，带随机抖动。演示时可通过 /api/demo/config 实时调整
app.use((req, res, next) => {
  const cfg = DEMO_CONFIG;
  let base = cfg.latencyMs.default;
  if (req.path.startsWith('/auth')) base = cfg.latencyMs.auth;
  else if (req.path.includes('/stats')) base = cfg.latencyMs.stats;
  else if (req.method === 'GET' && /\/aids\/\d+$/.test(req.path)) base = cfg.latencyMs.detail;
  else if (req.method === 'GET') base = cfg.latencyMs.list;
  else base = cfg.latencyMs.submit;
  if (req.path === '/auth/refresh') base = cfg.latencyMs.refresh;
  const jitter = Math.floor(Math.random() * cfg.jitterMs);
  const started = Date.now();
  setTimeout(() => {
    res.on('finish', () => {
      console.log(
        `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - started}ms)`
      );
    });
    next();
  }, base + jitter);
});

app.get('/health', (req, res) => res.json({ ok: true, ts: Date.now() }));
app.use('/auth', authRouter);
app.use('/api', apiRouter);

// 统一错误处理
app.use((err, req, res, next) => {
  console.error('[error]', err);
  res.status(500).json({ code: 'INTERNAL_ERROR', message: err.message || '服务异常' });
});

app.listen(PORT, () => {
  console.log(`[server] listening on http://localhost:${PORT}`);
  console.log(`[server] 演示账号 buyer/123456(采购员)  boss/123456(主管)`);
  console.log(`[server] 当前 access token 有效期 ${DEMO_CONFIG.accessTokenTtlSec}s，可用 POST /api/demo/config 调整`);
});
