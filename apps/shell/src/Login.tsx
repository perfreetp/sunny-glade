import { useState } from 'react';
import type { PortalStore } from '../../../packages/shared/src/store';

const DEMO_ACCOUNTS = [
  { username: 'center', password: '123456', label: '装备中心审核员', name: '周明远', tone: 'center' },
  { username: 'zwc', password: '123456', label: '区一小 · 总务处', name: '陈桂兰', tone: 'general' },
  { username: 'jwc', password: '123456', label: '区一小 · 教务处', name: '林晓梅', tone: 'academic' },
  { username: 'zwc2', password: '123456', label: '区二小 · 总务处', name: '黄志强', tone: 'general' },
];

export default function Login({ portal }: { portal: PortalStore }) {
  const [username, setUsername] = useState('zwc');
  const [password, setPassword] = useState('123456');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      await portal.login(username.trim(), password);
    } catch (err: any) {
      setError(err?.message || '登录失败，请确认模拟接口服务已启动（端口 8180）');
    } finally {
      setLoading(false);
    }
  }

  function fill(a: (typeof DEMO_ACCOUNTS)[number]) {
    setUsername(a.username);
    setPassword(a.password);
    setError('');
  }

  return (
    <div className="login-page">
      <div className="login-bg-decor" aria-hidden>
        <span className="login-blob b1" />
        <span className="login-blob b2" />
        <span className="login-blob b3" />
      </div>
      <div className="login-card">
        <div className="login-brand">
          <div className="login-logo" aria-hidden>
            <svg viewBox="0 0 32 32" width="34" height="34" fill="none">
              <path d="M4 26V12l12-7 12 7v14" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" />
              <path d="M10 26v-8h12v8" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" />
              <path d="M13 26v-5h6v5" stroke="#fff" strokeWidth="2.4" />
            </svg>
          </div>
          <div>
            <h1>区县教育装备教具选型门户</h1>
            <p>选型比价 · 教室布局 · 采购单审核　|　装备中心 / 总务处 / 教务处 共用</p>
          </div>
        </div>

        <form className="login-form" onSubmit={submit}>
          <label className="field">
            <span className="field-label">账号</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="请输入账号"
              autoComplete="username"
            />
          </label>
          <label className="field">
            <span className="field-label">密码</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              autoComplete="current-password"
            />
          </label>
          {error && <div className="login-error" role="alert">{error}</div>}
          <button type="submit" className="btn btn-primary btn-block login-submit" disabled={loading}>
            {loading ? '正在登录并拉取采购批次…' : '登录门户'}
          </button>
        </form>

        <div className="login-demo">
          <div className="login-demo-title">演示账号（点击自动填充，密码均为 123456）</div>
          <div className="login-demo-grid">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.username}
                type="button"
                className={`demo-account demo-${a.tone}${username === a.username ? ' selected' : ''}`}
                onClick={() => fill(a)}
              >
                <span className="demo-name">{a.name}</span>
                <span className="demo-role">{a.label}</span>
                <span className="demo-user">{a.username} / 123456</span>
              </button>
            ))}
          </div>
        </div>
        <div className="login-foot">本地模拟接口服务：http://127.0.0.1:8180 ｜ React + Module Federation 三远程容器</div>
      </div>
    </div>
  );
}
