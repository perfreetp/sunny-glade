import { useEffect, useState } from 'react';
import type { PortalStore } from '../../../packages/shared/src/store';
import { usePortalStore } from '../../../packages/shared/src/store';
import { REMOTE_REGISTRY, STATUS_META } from '../../../packages/shared/src/constants';
import { fmtMoney } from '../../../packages/shared/src/format';
import Login from './Login';
import Dashboard from './Dashboard';
import RemoteSlot from './RemoteSlot';

const NAV_ITEMS = [
  { route: '/', key: 'home', label: '工作台', icon: 'home' },
  ...REMOTE_REGISTRY.map((r) => ({ route: r.route, key: r.key, label: r.title, icon: r.key })),
];

function useHashRoute(): string {
  const [route, setRoute] = useState(() => {
    const h = window.location.hash.replace(/^#/, '');
    return h || '/';
  });
  useEffect(() => {
    const onChange = () => {
      const h = window.location.hash.replace(/^#/, '');
      setRoute(h || '/');
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

function NavIcon({ name }: { name: string }) {
  const common = { width: 19, height: 19, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (name) {
    case 'home':
      return (<svg {...common}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M9.5 21v-6h5v6" /></svg>);
    case 'selection':
      return (<svg {...common}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.2-3.2" /><path d="M8.5 11h5M11 8.5v5" /></svg>);
    case 'layout':
      return (<svg {...common}><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 21V9" /><path d="M13 13h5v5h-5z" /></svg>);
    case 'purchase':
      return (<svg {...common}><path d="M6 2h9l5 5v15H6z" /><path d="M14 2v6h6" /><path d="M9 13h6M9 17h6" /></svg>);
    default:
      return null;
  }
}

function BootScreen({ portal }: { portal: PortalStore }) {
  const state = usePortalStore();
  const steps = [
    { label: '恢复统一登录态', done: !!state.user },
    { label: '拉取学校名录', done: state.schools.length > 0 },
    { label: '加载当前采购批次', done: !!state.batch },
    { label: '同步预算余额', done: !!state.batch },
  ];
  return (
    <div className="boot-page">
      <div className="boot-card">
        <div className="boot-logo">
          <svg viewBox="0 0 32 32" width="40" height="40" fill="none"><path d="M4 26V12l12-7 12 7v14" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" /><path d="M10 26v-8h12v8" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" /></svg>
        </div>
        <h1>区县教育装备教具选型门户</h1>
        <p className="boot-sub">正在初始化统一上下文…</p>
        <ul className="boot-steps">
          {steps.map((s) => (
            <li key={s.label} className={s.done ? 'done' : 'running'}>
              <span className="boot-step-icon">{s.done ? '✓' : <span className="mini-spinner" />}</span>
              {s.label}
            </li>
          ))}
        </ul>
        {state.bootError && (
          <div className="boot-error">
            <p>初始化失败：{state.bootError}</p>
            <p className="boot-error-hint">请先启动本地模拟接口服务：<code>npm run dev:mock</code>（默认 127.0.0.1:8180）</p>
            <button type="button" className="btn btn-primary" onClick={() => portal.loadSchoolContext()}>重试初始化</button>
          </div>
        )}
      </div>
    </div>
  );
}

function Header({ portal }: { portal: PortalStore }) {
  const state = usePortalStore();
  const batch = state.batch;
  const status = batch ? STATUS_META[batch.status] : null;
  const pct = batch && batch.budgetTotal > 0 ? Math.min(100, Math.round((batch.used / batch.budgetTotal) * 100)) : 0;

  return (
    <header className="shell-header">
      <div className="shell-brand">
        <span className="shell-logo" aria-hidden>
          <svg viewBox="0 0 32 32" width="22" height="22" fill="none"><path d="M4 26V12l12-7 12 7v14" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" /><path d="M10 26v-8h12v8" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" /></svg>
        </span>
        <div className="shell-brand-text">
          <strong>教具选型门户</strong>
          <span>区县教育装备中心 · 校端共用</span>
        </div>
      </div>

      <div className="shell-context">
        <label className="context-school">
          <span className="context-label">当前学校</span>
          <select
            value={state.schoolId}
            onChange={(e) => { void portal.selectSchool(e.target.value); }}
            title="切换学校，三个子系统共享上下文将联动刷新"
          >
            {state.schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>

        <div className="context-batch" title={batch?.name}>
          <span className="context-label">当前批次</span>
          <span className="context-batch-name">
            {batch ? batch.name.replace(/^2026年秋季学期/, '').slice(0, 18) : '—'}
            {status && <em className={`status-badge ${status.cls}`}><i style={{ background: status.dot }} />{status.label}</em>}
          </span>
        </div>

        <div className="context-budget" title={`预算总额 ${fmtMoney(batch?.budgetTotal)}，已占用 ${fmtMoney(batch?.used)}`}>
          <span className="context-label">预算余额</span>
          <span className={`context-budget-value${batch && batch.remaining < 0 ? ' over' : ''}`}>{fmtMoney(batch?.remaining)}</span>
          <span className="context-budget-bar"><i style={{ width: `${pct}%` }} className={pct > 90 ? 'danger' : pct > 70 ? 'warn' : ''} /></span>
        </div>
      </div>

      <div className="shell-user">
        <div className="shell-user-info">
          <strong>{state.user?.name}</strong>
          <span>{state.user?.roleLabel}</span>
        </div>
        <span className="shell-avatar" aria-hidden>{state.user?.name?.slice(0, 1)}</span>
        <button type="button" className="btn btn-ghost btn-sm logout-btn" onClick={() => { void portal.logout(); }} title="退出登录">退出</button>
      </div>
    </header>
  );
}

function Sidebar({ route }: { route: string }) {
  return (
    <nav className="shell-sidebar" aria-label="子系统菜单">
      {NAV_ITEMS.map((item) => {
        const active = item.route === '/' ? route === '/' : route.startsWith(item.route);
        return (
          <a key={item.key} href={`#${item.route}`} className={`nav-item${active ? ' active' : ''}`}>
            <NavIcon name={item.icon} />
            <span className="nav-label">{item.label}</span>
            {item.key !== 'home' && <span className="nav-mf-tag">MF</span>}
          </a>
        );
      })}
      <div className="sidebar-foot">
        <div className="sidebar-foot-title">架构</div>
        <p>Shell 门户按需加载<br />3 个独立 MF 远程容器<br />样式变量按子系统隔离</p>
      </div>
    </nav>
  );
}

export default function Shell({ portal }: { portal: PortalStore }) {
  const state = usePortalStore();
  const route = useHashRoute();

  if (!state.user) {
    return <Login portal={portal} />;
  }
  if (state.booting && !state.batch) {
    return <BootScreen portal={portal} />;
  }

  const remoteKey = REMOTE_REGISTRY.find((r) => r.route === route)?.key;

  return (
    <div className="shell-app">
      <Header portal={portal} />
      <div className="shell-body">
        <Sidebar route={route} />
        <main className="shell-main">
          {route === '/' && <Dashboard />}
          {remoteKey && <RemoteSlot key={remoteKey} remoteKey={remoteKey} portal={portal} />}
          {route !== '/' && !remoteKey && (
            <div className="not-found">
              <h2>页面不存在</h2>
              <p>路由 <code>{route}</code> 未注册。</p>
              <a className="btn btn-primary" href="#/">返回工作台</a>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
