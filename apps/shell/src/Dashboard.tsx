import { useEffect, useState } from 'react';
import { usePortal, usePortalStore } from '../../../packages/shared/src/store';
import { REMOTE_REGISTRY, STATUS_META } from '../../../packages/shared/src/constants';
import { fmtMoney, fmtDateTime } from '../../../packages/shared/src/format';

type ProbeState = 'checking' | 'online' | 'offline';

function useServiceProbe() {
  const portal = usePortal();
  const [mockOk, setMockOk] = useState<ProbeState>('checking');
  const [remotes, setRemotes] = useState<Record<string, ProbeState>>({});

  useEffect(() => {
    let alive = true;
    const probe = async () => {
      try {
        await portal.api.get('/api/health');
        if (alive) setMockOk('online');
      } catch {
        if (alive) setMockOk('offline');
      }
      await Promise.all(REMOTE_REGISTRY.map(async (r) => {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 5000);
          const res = await fetch(r.entry, { signal: ctrl.signal, cache: 'no-store' });
          clearTimeout(t);
          if (alive) setRemotes((m) => ({ ...m, [r.key]: res.ok ? 'online' : 'offline' }));
        } catch {
          if (alive) setRemotes((m) => ({ ...m, [r.key]: 'offline' }));
        }
      }));
    };
    void probe();
    const timer = setInterval(probe, 10000);
    return () => { alive = false; clearInterval(timer); };
  }, [portal]);

  return { mockOk, remotes };
}

const SUBSYSTEM_ICONS: Record<string, JSX.Element> = {
  selection: (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="7" /><path d="m20 20-3.2-3.2" /><path d="M8.5 11h5M11 8.5v5" />
    </svg>
  ),
  layout: (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 21V9" /><path d="M13 13h5v5h-5z" />
    </svg>
  ),
  purchase: (
    <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 2h9l5 5v15H6z" /><path d="M14 2v6h6" /><path d="M9 13h6M9 17h6M9 9h2" />
    </svg>
  ),
};

export default function Dashboard() {
  const portal = usePortal();
  const state = usePortalStore();
  const { mockOk, remotes } = useServiceProbe();
  const school = state.schools.find((s) => s.id === state.schoolId);
  const batch = state.batch;
  const budgetPct = batch && batch.budgetTotal > 0 ? Math.min(100, Math.round((batch.used / batch.budgetTotal) * 100)) : 0;
  const status = batch ? STATUS_META[batch.status] : null;

  return (
    <div className="dashboard">
      <section className="dash-hero">
        <div>
          <h2>你好，{state.user?.name} <span className="dash-hero-role">{state.user?.roleLabel}</span></h2>
          <p>当前工作学校：<strong>{school?.name || '—'}</strong>（{school?.type}）。门户已拉取统一登录态、当前采购批次与预算余额，三个子系统共享同一份上下文。</p>
        </div>
        <div className="dash-arch" aria-hidden>
          <span className="arch-node arch-shell">门户 Shell<br /><small>登录态 / 学校 / 批次 / 预算</small></span>
          <span className="arch-line" />
          <span className="arch-node arch-remote">MF 远程容器 ×3<br /><small>独立构建 · 按需加载 · 样式隔离</small></span>
        </div>
      </section>

      <section className="dash-context-grid">
        <div className="ctx-card">
          <div className="ctx-label">当前采购批次</div>
          <div className="ctx-batch-name">{batch?.name || '暂无进行中的批次'}</div>
          <div className="ctx-meta">
            {status && <span className={`status-badge ${status.cls}`}><i style={{ background: status.dot }} />{status.label}</span>}
            <span>创建人 {batch?.createdBy || '—'}</span>
            <span>{fmtDateTime(batch?.createdAt)}</span>
          </div>
        </div>
        <div className="ctx-card ctx-budget">
          <div className="ctx-label">批次预算执行</div>
          <div className="budget-nums">
            <div><span className="bn-label">预算总额</span><strong>{fmtMoney(batch?.budgetTotal)}</strong></div>
            <div><span className="bn-label">已占用</span><strong className="bn-used">{fmtMoney(batch?.used)}</strong></div>
            <div><span className="bn-label">余额</span><strong className={batch && batch.remaining < 0 ? 'bn-over' : 'bn-left'}>{fmtMoney(batch?.remaining)}</strong></div>
          </div>
          <div className="budget-bar"><div className={`budget-bar-fill${budgetPct > 90 ? ' danger' : budgetPct > 70 ? ' warn' : ''}`} style={{ width: `${budgetPct}%` }} /></div>
          <div className="budget-foot">已用 {budgetPct}% ｜ 明细 {batch?.itemCount ?? 0} 行</div>
        </div>
        <div className="ctx-card ctx-service">
          <div className="ctx-label">本地服务状态</div>
          <div className="svc-row">
            <span className={`svc-dot ${mockOk}`} /> 模拟接口服务 :8080
            <span className={`svc-tag ${mockOk}`}>{mockOk === 'online' ? '在线' : mockOk === 'offline' ? '离线' : '探测中'}</span>
          </div>
          {REMOTE_REGISTRY.map((r) => (
            <div className="svc-row" key={r.key}>
              <span className={`svc-dot ${remotes[r.key] || 'checking'}`} />
              {r.title} 远程容器 :{r.port}
              <span className={`svc-tag ${remotes[r.key] || 'checking'}`}>
                {remotes[r.key] === 'online' ? '可加载' : remotes[r.key] === 'offline' ? '未启动' : '探测中'}
              </span>
            </div>
          ))}
          <div className="svc-hint">某个远程未启动时，进入对应菜单会显示可重试的降级页并记录日志。</div>
        </div>
      </section>

      <section className="dash-subs">
        {REMOTE_REGISTRY.map((r, i) => {
          const online = remotes[r.key] === 'online';
          return (
            <a key={r.key} className={`sub-card sub-card-${r.key}`} href={`#${r.route}`} style={{ ['--sub-accent' as any]: r.defaultAccent }}>
              <div className="sub-card-top">
                <span className="sub-icon">{SUBSYSTEM_ICONS[r.key]}</span>
                <span className={`sub-status ${online ? 'online' : remotes[r.key] === 'offline' ? 'offline' : ''}`}>
                  <i />{online ? '容器在线' : remotes[r.key] === 'offline' ? '容器离线（点击进入看降级页）' : '探测中'}
                </span>
              </div>
              <h3>{i + 1}. {r.title}</h3>
              <p>{r.description}</p>
              <div className="sub-card-foot">
                <span>进入子系统</span>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </div>
            </a>
          );
        })}
      </section>

      <section className="dash-flow">
        <h3>跨子系统数据如何贯通</h3>
        <ol className="flow-steps">
          <li><b>① 统一登录态</b><span>门户启动先恢复/登录，令牌由 Shell 持有，通过容器 props 下发给三个远程。</span></li>
          <li><b>② 同一份批次与预算</b><span>Shell 拉取当前学校的当前采购批次与预算余额，存于唯一 PortalStore。</span></li>
          <li><b>③ 学校切换联动</b><span>在头部或任一子系统切换学校，Store 广播新学校/批次/预算，其余子系统下次打开即为最新上下文。</span></li>
          <li><b>④ 操作实时回写</b><span>选型加入批次会占用预算并刷新全局余额；采购单审核流全程记录操作人与时间。</span></li>
        </ol>
      </section>
    </div>
  );
}
