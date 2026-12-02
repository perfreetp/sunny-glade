import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getDemoConfig, updateDemoConfig, expireToken, getStats, getMeta, listAids } from '../api/endpoints';
import { useAuthStore } from '../store/authStore';
import type { DemoConfig } from '../api/types';
import { ErrorBanner, Spinner } from '../components/ui';

export default function DemoPanelPage() {
  const [cfg, setCfg] = useState<DemoConfig | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);

  useEffect(() => { getDemoConfig().then(setCfg).catch((e) => setError(e.message)); }, []);

  const save = async () => {
    if (!cfg) return;
    setBusy(true); setError(''); setMsg('');
    try {
      setCfg(await updateDemoConfig(cfg));
      setMsg('模拟参数已更新并立即生效');
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  // 核心演示：令令牌过期后，立刻并发三个请求 → 应全部排队，刷新后按 seq 顺序重放
  const simulateExpiredBurst = async () => {
    setBusy(true); setMsg(''); setError('');
    try {
      await expireToken();
      setMsg('令牌已置为过期：正在并发发出 统计/基础数据/列表 三个请求，请切到「请求监控」查看排队与顺序重放');
      await Promise.all([getStats(), getMeta(), listAids({})]);
      setMsg((m) => m + '；三个请求均已在刷新后按原顺序重放成功 ✅');
    } catch (e) {
      setError((e as Error).message);
    } finally { setBusy(false); }
  };

  if (!cfg) return <Spinner />;

  return (
    <div>
      <h2 className="page-title">演示控制台</h2>
      <p className="page-desc">通过模拟服务的延迟与令牌参数，驱动排队重放、单飞去重、缓存失效等行为的演示。</p>
      <ErrorBanner message={error} />
      {msg && <div className="banner banner-info">{msg}</div>}

      <div className="panel">
        <div className="panel-title">模拟延迟（毫秒）</div>
        <div className="grid grid-3">
          {Object.entries(cfg.latencyMs ?? {}).map(([k, v]) => (
            <div className="field" key={k}>
              <label>{k}</label>
              <input
                type="number"
                value={v}
                onChange={(e) => setCfg({ ...cfg, latencyMs: { ...cfg.latencyMs, [k]: Number(e.target.value) } })}
              />
            </div>
          ))}
        </div>
        <div className="grid grid-3" style={{ marginTop: 14 }}>
          <div className="field">
            <label>Access Token 有效期（秒，可调到 10 快速观察自动过期）</label>
            <input type="number" value={cfg.accessTokenTtlSec}
              onChange={(e) => setCfg({ ...cfg, accessTokenTtlSec: Number(e.target.value) })} />
          </div>
          <div className="field">
            <label>随机抖动（毫秒）</label>
            <input type="number" value={cfg.jitterMs}
              onChange={(e) => setCfg({ ...cfg, jitterMs: Number(e.target.value) })} />
          </div>
          <div className="field">
            <label>基础数据缓存版本 epoch（只读）</label>
            <input value={cfg.masterEpoch} disabled />
          </div>
        </div>
        <div className="row" style={{ marginTop: 16 }}>
          <button className="btn btn-primary" disabled={busy} onClick={save}>保存模拟参数</button>
        </div>
      </div>

      <div className="panel">
        <div className="panel-title">场景触发器</div>
        <div className="grid grid-2">
          <div className="field">
            <label>场景 A：登录态过期 + 三请求并发排队重放</label>
            <button className="btn btn-primary" disabled={busy} onClick={simulateExpiredBurst}>
              令令牌过期并并发 3 个请求
            </button>
          </div>
          <div className="field">
            <label>场景 B：跨页签即时登出（再开一个页签登录同账号，本页点退出）</label>
            <button className="btn btn-danger" disabled={busy} onClick={async () => {
              await useAuthStore.getState().signOut();
              navigate('/login', { replace: true });
            }}>
              退出登录（当前账号：{user?.displayName}）
            </button>
          </div>
        </div>
        <div className="banner banner-warn" style={{ marginTop: 14 }}>
          场景操作指引：① 打开两个浏览器页签并登录同一账号；② 在任意页签点击退出；③ 另一个页签会立刻被踢回登录页（BroadcastChannel + storage 双通道）。
        </div>
      </div>
    </div>
  );
}
