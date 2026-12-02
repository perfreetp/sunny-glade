import { useRequestLogStore } from '../store/requestLogStore';
import { formatTime } from '../components/ui';

const PHASE_TEXT: Record<string, string> = {
  start: '发起', sent: '已发送', 'cache-hit': '缓存命中', 'queued-refresh': '排队等刷新',
  refreshing: '刷新令牌中', replayed: '刷新后重放', 'dedupe-hit': '单飞拦截',
  success: '成功', fail: '失败', 'auth-fail': '登录失效',
};

export default function RequestMonitorPage() {
  const logs = useRequestLogStore((s) => s.logs);
  const clear = useRequestLogStore((s) => s.clear);

  return (
    <div>
      <h2 className="page-title">请求监控</h2>
      <p className="page-desc">
        实时记录每个请求的生命周期与全局序号（seq）。重点观察：
        ① 令牌过期时并发请求进入「排队等刷新」，刷新完成后按 seq 顺序「重放」；
        ② 重复点击提交时出现「单飞拦截」，实际只发一次；③ 基础数据二次访问出现「缓存命中」。
      </p>
      <div className="panel">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="muted" style={{ fontSize: 12.5 }}>共 {logs.length} 条（最新在前，上限 150）</div>
          <button className="btn btn-ghost btn-sm" onClick={clear}>清空日志</button>
        </div>
        <div style={{ marginTop: 10 }}>
          <div className="log-line" style={{ fontWeight: 700, color: 'var(--fg-2)' }}>
            <span>seq</span><span>时间</span><span>方法</span><span>事件 / URL</span>
          </div>
          {logs.map((l) => (
            <div className="log-line" key={l.id}>
              <span className="mono">#{l.seq}</span>
              <span className="muted">{formatTime(l.at).slice(11)}</span>
              <span className="log-method">{l.method}</span>
              <span>
                <span className={`phase phase-${l.phase}`}>{PHASE_TEXT[l.phase] ?? l.phase}</span>
                {typeof l.status === 'number' && <span className="tag" style={{ margin: '0 8px' }}>{l.status}</span>}
                <span className="log-url">{l.url} — {l.detail}</span>
              </span>
            </div>
          ))}
          {!logs.length && <div className="muted" style={{ padding: 16 }}>暂无请求，去其他页面操作后再回来。</div>}
        </div>
      </div>
    </div>
  );
}
