import { useEffect, useState } from 'react';
import { useApp } from '../store.jsx';
import { navigate } from '../router.jsx';
import { Btn, Modal, ConfirmModal, ProgressBar, StatusBadge } from '../components/ui.jsx';
import * as db from '../lib/db.js';

function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function Toggle({ checked, onChange, label, desc, danger }) {
  return (
    <div className="setting-row">
      <div>
        <div style={{ fontWeight: 700 }}>{label}</div>
        {desc && <div className="setting-desc">{desc}</div>}
      </div>
      <label className="switch">
        <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="switch-track" style={danger && checked ? { background: 'var(--red-500)' } : undefined} />
      </label>
    </div>
  );
}

export default function SyncCenterPage() {
  const {
    counts, records, logs, syncing, syncNow, retry, runDrill, resetDemo,
    apiBase, changeApiBase, faults, toggleFault, online, serverOnline, photoProgress,
  } = useApp();

  const [lastSyncAt, setLastSyncAt] = useState(null);
  const [drilling, setDrilling] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [baseInput, setBaseInput] = useState(apiBase);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setBaseInput(apiBase);
  }, [apiBase]);

  useEffect(() => {
    (async () => {
      setLastSyncAt(await db.kvGet('lastSyncAt', null));
    })();
  }, [logs, syncing]);

  const queueRecords = records.filter((r) => r.status === 'pending' || r.status === 'failed');
  const conflictRecords = records.filter((r) => r.status === 'conflict');
  const photoJobs = Object.values(photoProgress || {});

  async function handleSync() {
    await syncNow('同步中心手动同步');
    setLastSyncAt(await db.kvGet('lastSyncAt', null));
  }

  async function handleDrill() {
    setDrilling(true);
    try {
      const id = await runDrill();
      if (id) navigate(`/conflict/${id}`);
    } finally {
      setDrilling(false);
    }
  }

  async function handleTestBase() {
    setTesting(true);
    try {
      await changeApiBase(baseInput.trim()); // 留空 = 同源
    } finally {
      setTesting(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div className="page-header-main">
          <div>
            <h1>同步中心</h1>
            <div className="page-sub">断网数据全部留在本机；回到营地联网后自动批量补传，失败记录保留原因并可重试。</div>
          </div>
        </div>
        <div className="page-actions">
          <Btn variant="primary" onClick={handleSync} disabled={syncing || !online}>
            {syncing ? '同步中…' : '⇅ 立即同步'}
          </Btn>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card t-pending"><div className="stat-num">{counts.pending}</div><div className="stat-label">待同步</div></div>
        <div className="stat-card t-failed"><div className="stat-num">{counts.failed}</div><div className="stat-label">同步失败</div></div>
        <div className="stat-card t-conflict"><div className="stat-num">{counts.conflict}</div><div className="stat-label">字段冲突</div></div>
        <div className="stat-card t-draft"><div className="stat-num">{counts.draft}</div><div className="stat-label">本地草稿</div></div>
        <div className="stat-card t-synced"><div className="stat-num">{counts.synced}</div><div className="stat-label">已同步</div></div>
      </div>

      <div className="tool-grid">
        <div className="card">
          <div className="card-title">📡 连接与同步</div>
          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 700 }}>设备网络</div>
              <div className="setting-desc">{online ? '浏览器报告在线（online）' : '浏览器报告离线（offline）'}</div>
            </div>
            <StatusBadge status={online ? 'synced' : 'failed'} />
          </div>
          <div className="setting-row">
            <div>
              <div style={{ fontWeight: 700 }}>模拟接口服务</div>
              <div className="setting-desc">{apiBase}</div>
            </div>
            <span className={`status-badge ${serverOnline === true ? 'st-synced' : serverOnline === false ? 'st-failed' : 'st-pending'}`}>
              {serverOnline === true ? '已连接' : serverOnline === false ? '不可达' : '检测中'}
            </span>
          </div>
          <div className="form-item" style={{ marginTop: 12 }}>
            <label>接口服务地址（mock server）</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="input" value={baseInput} onChange={(e) => setBaseInput(e.target.value)} placeholder="留空=同源；或 http://127.0.0.1:8787" />
              <Btn variant="secondary" onClick={handleTestBase} disabled={testing}>{testing ? '测试中' : '测试'}</Btn>
            </div>
          </div>
          <div className="sync-note" style={{ marginTop: 10 }}>
            最近一次同步完成：<b>{fmtTime(lastSyncAt)}</b>；联网/页面回到前台/每 45 秒且队列非空时会自动同步。
          </div>
          {photoJobs.length > 0 && (
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {photoJobs.map((p) => (
                <div key={p.photoId}>
                  <div className="photo-upload-label">照片 {String(p.photoId).slice(0, 14)}… 分块 {p.done}/{p.total}</div>
                  <ProgressBar value={p.done} max={p.total} tone={p.done >= p.total ? 'green' : 'amber'} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-title">🧪 演练与故障模拟</div>
          <p style={{ fontSize: '.85rem', color: 'var(--ink-500)', margin: '0 0 10px' }}>
            一键编排完整的双人冲突场景：先同步李梅的样方记录 → 模拟王强在另一台设备修改同一 CD 样方并上传新照片 → 李梅基于旧版本再改 → 版本号比对拦截并生成逐字段冲突。
          </p>
          <Btn variant="primary" className="btn-block" onClick={handleDrill} disabled={drilling || syncing}>
            {drilling ? '演练进行中（约数秒）…' : '⚖ 一键演练：两名采样员改同一样方'}
          </Btn>
          <div style={{ height: 14 }} />
          <Toggle
            label="注入：下一个照片分块中断"
            desc="下一块上传失败一次，已传分块保留；重试时从断点续传"
            checked={!!faults.failNextChunk}
            onChange={() => toggleFault('failNextChunk')}
            danger
          />
          <Toggle
            label="注入：下一批推送失败"
            desc="下一次批量补传整体失败，记录进入待处理区并写明原因"
            checked={!!faults.failNextBatch}
            onChange={() => toggleFault('failNextBatch')}
            danger
          />
          <Toggle
            label="注入：接口服务完全不可达"
            desc="所有请求直接失败，模拟营地外无服务/断网"
            checked={!!faults.failAll}
            onChange={() => toggleFault('failAll')}
            danger
          />
          <div style={{ height: 10 }} />
          <Btn variant="danger-ghost" size="sm" onClick={() => setResetOpen(true)}>↺ 重置本地与服务端演示数据</Btn>
        </div>
      </div>

      <div className="card">
        <div className="card-title">📦 待处理区（{queueRecords.length}）</div>
        {queueRecords.length === 0 ? (
          <div className="empty-state" style={{ padding: '28px 10px' }}>
            <div className="empty-icon">🎉</div>
            <div className="empty-title">队列已清空</div>
            <div className="empty-hint">所有记录均已同步；新提交或同步失败的记录会出现在这里。</div>
          </div>
        ) : (
          <div className="record-list">
            {queueRecords.map((r) => (
              <div key={r.id} className={`record-row is-${r.status}`} onClick={() => navigate(`/record/${r.id}`)} role="button">
                <div className="record-main">
                  <div className="record-title-line">
                    <span className="record-name">{r.quadratId} · {r.samplerName}</span>
                    <StatusBadge status={r.status} />
                    <span className="chip">模板 v{r.templateVersion}</span>
                  </div>
                  <div className="record-summary">更新于 {fmtTime(r.updatedAt)} · 尝试 {r.syncAttempts || 0} 次</div>
                  {r.status === 'failed' && <div className="record-error">✕ 失败原因：{r.syncError}</div>}
                </div>
                <div className="record-side">
                  {r.status === 'failed' && (
                    <Btn size="sm" variant="danger" onClick={(e) => { e.stopPropagation(); retry(r.id); }} disabled={syncing}>↻ 重试</Btn>
                  )}
                  <Btn size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); navigate(`/record/${r.id}`); }}>打开</Btn>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">⚖ 冲突裁决队列（{conflictRecords.length}）</div>
        {conflictRecords.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px 10px' }}>
            <div className="empty-title" style={{ fontSize: '.95rem' }}>暂无冲突</div>
            <div className="empty-hint">可使用上方「一键演练」生成一条双人修改冲突。</div>
          </div>
        ) : (
          <div className="record-list">
            {conflictRecords.map((r) => (
              <div key={r.id} className="record-row is-conflict" onClick={() => navigate(`/conflict/${r.id}`)} role="button">
                <div className="record-main">
                  <div className="record-title-line">
                    <span className="record-name">{r.quadratId} · {r.samplerName} 本机 vs {r.conflict?.serverRecord?.samplerName}</span>
                    <StatusBadge status="conflict" />
                  </div>
                  <div className="record-summary">服务端版本 v{r.conflict?.serverRecord?.version} · 检测于 {fmtTime(r.conflict?.detectedAt)}</div>
                </div>
                <div className="record-side">
                  <Btn size="sm" variant="primary" onClick={(e) => { e.stopPropagation(); navigate(`/conflict/${r.id}`); }}>逐字段裁决 →</Btn>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-title">📜 同步日志（最近 {logs.length} 条）</div>
        <div className="log-list">
          {logs.length === 0 && <div className="sync-note">暂无日志。</div>}
          {logs.map((l) => (
            <div key={l.id} className={`log-row log-level-${l.level}`}>
              <span className="log-dot" />
              <span className="log-time">{fmtTime(l.at)}</span>
              <span className="log-msg">{l.message}</span>
            </div>
          ))}
        </div>
      </div>

      <ConfirmModal
        open={resetOpen}
        title="重置演示数据？"
        message="将清空本机 IndexedDB 中的项目/样方/记录/照片/模板版本，并清空模拟服务端的业务数据与已上传照片，然后重新载入初始演示数据。此操作不可撤销。"
        confirmText="全部重置"
        danger
        onConfirm={resetDemo}
        onClose={() => setResetOpen(false)}
      />
    </div>
  );
}
