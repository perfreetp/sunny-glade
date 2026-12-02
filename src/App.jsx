import { useEffect } from 'react';
import { useApp } from './store.jsx';
import { useHashRoute, parseRoute, navigate } from './router.jsx';
import ProjectsPage from './pages/ProjectsPage.jsx';
import ProjectDetailPage from './pages/ProjectDetailPage.jsx';
import QuadratPage from './pages/QuadratPage.jsx';
import RecordEditPage from './pages/RecordEditPage.jsx';
import SyncCenterPage from './pages/SyncCenterPage.jsx';
import ConflictPage from './pages/ConflictPage.jsx';
import TemplatesPage from './pages/TemplatesPage.jsx';
import { Btn, Spinner } from './components/ui.jsx';

const NAV = [
  { to: '/', label: '调查项目', icon: '🗂', match: (p) => p.name === 'projects' || p.name === 'project' },
  { to: '/sync', label: '同步中心', icon: '🔄', match: (p) => p.name === 'sync' || p.name === 'conflict' },
  { to: '/templates', label: '方法模板', icon: '📋', match: (p) => p.name === 'templates' },
];

function ConnectionPill() {
  const { online, serverOnline, syncing } = useApp();
  if (!online) return <span className="conn-pill conn-offline">● 设备离线</span>;
  if (syncing) return <span className="conn-pill conn-syncing"><Spinner size={12} /> 同步中…</span>;
  if (serverOnline === false) return <span className="conn-pill conn-warn">● 接口服务未连接</span>;
  if (serverOnline === true) return <span className="conn-pill conn-online">● 服务已连接</span>;
  return <span className="conn-pill conn-unknown">● 状态检测中</span>;
}

function Header() {
  const { currentSamplerId, samplers, setCurrentSampler, syncNow, syncing, counts, online, serverOnline, apiBase } = useApp();
  return (
    <header className="app-header">
      <div className="header-inner">
        <button className="brand" onClick={() => navigate('/')}>
          <span className="brand-mark">🌿</span>
          <span className="brand-text">
            <strong>野外方法流程采集</strong>
            <small>生态调查 · 离线优先</small>
          </span>
        </button>
        <div className="header-right">
          <ConnectionPill />
          <label className="sampler-switch">
            <span className="sampler-avatar">{samplers.find((s) => s.id === currentSamplerId)?.name?.[0] || '采'}</span>
            <select
              value={currentSamplerId}
              onChange={(e) => setCurrentSampler(e.target.value)}
              aria-label="切换当前采样员"
            >
              {samplers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}（{s.role}）</option>
              ))}
            </select>
          </label>
          <Btn
            className="header-sync-btn"
            onClick={() => syncNow('顶部手动同步')}
            disabled={syncing || !online}
            title={online ? '立即同步本地队列' : '设备离线，恢复网络后自动同步'}
          >
            {syncing ? <Spinner size={14} /> : '⇅'}
            <span className="header-sync-text">同步</span>
            {(counts.pending + counts.failed + counts.conflict) > 0 && (
              <span className="sync-badge">{counts.pending + counts.failed + counts.conflict}</span>
            )}
          </Btn>
        </div>
      </div>
      {!online && (
        <div className="offline-banner">
          📵 当前无网络信号：录入与照片全部保存在本机 IndexedDB，回到营地联网后将自动批量补传。
        </div>
      )}
      {online && serverOnline === false && (
        <div className="offline-banner banner-warn">
          ⚠ 设备有网络，但模拟接口服务（{apiBase}）不可达：数据仍在本地待处理区，服务恢复后可重试。
        </div>
      )}
    </header>
  );
}

function SideNav({ route }) {
  const { counts } = useApp();
  const badgeFor = (to) => {
    if (to === '/sync') return counts.failed + counts.conflict || counts.pending;
    return 0;
  };
  return (
    <nav className="side-nav" aria-label="主导航">
      {NAV.map((n) => (
        <button
          key={n.to}
          className={`side-nav-item ${n.match(route) ? 'active' : ''}`}
          onClick={() => navigate(n.to)}
        >
          <span className="nav-icon">{n.icon}</span>
          <span className="nav-label">{n.label}</span>
          {badgeFor(n.to) > 0 && <span className="nav-badge">{badgeFor(n.to)}</span>}
        </button>
      ))}
    </nav>
  );
}

function BottomNav({ route }) {
  const { counts } = useApp();
  return (
    <nav className="bottom-nav" aria-label="主导航">
      {NAV.map((n) => {
        const badge = n.to === '/sync' ? counts.failed + counts.conflict || counts.pending : 0;
        return (
          <button
            key={n.to}
            className={`bottom-nav-item ${n.match(route) ? 'active' : ''}`}
            onClick={() => navigate(n.to)}
          >
            <span className="nav-icon">{n.icon}</span>
            <span className="nav-label">{n.label}</span>
            {badge > 0 && <span className="nav-badge">{badge}</span>}
          </button>
        );
      })}
    </nav>
  );
}

function ConflictStrip() {
  const { counts, records } = useApp();
  if (!counts.conflict) return null;
  const first = records.find((r) => r.status === 'conflict');
  return (
    <div className="conflict-strip" onClick={() => first && navigate(`/conflict/${first.id}`)} role="button">
      ⚖ 有 {counts.conflict} 条样方记录存在双人修改冲突，需逐字段选择保留哪边 —— 点击前往裁决 →
    </div>
  );
}

export default function App() {
  const { path } = useHashRoute();
  const route = parseRoute(path);
  const { ready } = useApp();

  useEffect(() => {
    document.title = '野外方法流程离线采集系统';
  }, []);

  if (!ready) {
    return (
      <div className="boot-screen">
        <div className="boot-logo">🌿</div>
        <div className="boot-text">正在打开本地采集库…</div>
        <Spinner size={22} />
      </div>
    );
  }

  let page;
  switch (route.name) {
    case 'projects': page = <ProjectsPage />; break;
    case 'project': page = <ProjectDetailPage id={route.id} />; break;
    case 'quadrat': page = <QuadratPage id={route.id} />; break;
    case 'record': page = <RecordEditPage id={route.id} />; break;
    case 'sync': page = <SyncCenterPage />; break;
    case 'conflict': page = <ConflictPage id={route.id} />; break;
    case 'templates': page = <TemplatesPage />; break;
    default: page = <ProjectsPage />;
  }

  return (
    <div className="app-shell">
      <Header />
      <div className="app-body">
        <SideNav route={route} />
        <main className="app-main">
          <ConflictStrip />
          <div className="page-container" key={path}>{page}</div>
        </main>
      </div>
      <BottomNav route={route} />
    </div>
  );
}
