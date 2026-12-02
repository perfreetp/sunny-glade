import crypto from 'node:crypto';
import { db } from './db.js';
import { DEMO_CONFIG } from './config.js';

const nowSec = () => Math.floor(Date.now() / 1000);

// 前端把 access token 放在内存中，刷新令牌走 httpOnly Cookie；
// 为便于纯 fetch 演示，同时支持 Authorization 头携带刷新令牌（仅 /auth/refresh 与 /auth/logout）。
export function issueTokens(user) {
  const refreshToken = crypto.randomBytes(24).toString('hex');
  db.prepare(`INSERT INTO sessions (refresh_token,user_id,expires_at,created_at)
              VALUES (?,?,?,?)`)
    .run(refreshToken, user.id, nowSec() + DEMO_CONFIG.refreshTokenTtlSec, nowSec());
  return {
    accessToken: signAccessToken(user),
    refreshToken,
    expiresIn: DEMO_CONFIG.accessTokenTtlSec,
    user: { id: user.id, username: user.username, displayName: user.display_name, role: user.role },
  };
}

function signAccessToken(user) {
  // 演示用不透明令牌：base64(payload).hmac，服务端无状态校验
  const payload = {
    uid: user.id,
    role: user.role,
    name: user.display_name,
    iat: nowSec(),
    exp: nowSec() + DEMO_CONFIG.accessTokenTtlSec,
    jti: crypto.randomBytes(6).toString('hex'),
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', 'demo-secret').update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyAccessToken(token) {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expect = crypto.createHmac('sha256', 'demo-secret').update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expect);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let payload;
  try { payload = JSON.parse(Buffer.from(body, 'base64url').toString()); } catch { return null; }
  if (payload.exp < nowSec()) return null;
  // 按用户的强制过期时刻（演示“登录态过期/退出”）：早于该时刻签发的令牌立即失效
  const forceExpire = Number(
    db.prepare("SELECT value FROM kv WHERE key=?").get(`force_expire:${payload.uid}`)?.value || 0
  );
  if (forceExpire && payload.iat < forceExpire) return null;
  return payload;
}

export function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = verifyAccessToken(token);
  if (!payload) {
    return res.status(401).json({ code: 'TOKEN_EXPIRED', message: '登录态已过期，请刷新令牌' });
  }
  req.user = { id: payload.uid, role: payload.role, displayName: payload.name };
  next();
}

export function roleRequired(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({ code: 'FORBIDDEN', message: '当前角色无权执行该操作' });
    }
    next();
  };
}

export function rotateRefreshToken(oldToken) {
  const row = db.prepare('SELECT * FROM sessions WHERE refresh_token=?').get(oldToken);
  if (!row || row.revoked || row.expires_at < nowSec()) return null;
  const user = db.prepare('SELECT * FROM users WHERE id=?').get(row.user_id);
  db.prepare('UPDATE sessions SET revoked=1 WHERE id=?').run(row.id);
  // 刷新后解除该用户的强制过期时刻，新令牌携带新的 iat 放行
  db.prepare("INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
    .run(`force_expire:${row.user_id}`, String(nowSec()));
  return issueTokens(user);
}

export function revokeSession(refreshToken) {
  const row = db.prepare('SELECT user_id FROM sessions WHERE refresh_token=?').get(refreshToken);
  db.prepare('UPDATE sessions SET revoked=1 WHERE refresh_token=?').run(refreshToken);
  // 退出即让该用户所有已签发 access token 立即失效（另一页签下一次请求即 401 → 跳登录）
  if (row) {
    db.prepare("INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
      .run(`force_expire:${row.user_id}`, String(Math.floor(Date.now() / 1000)));
  }
}
