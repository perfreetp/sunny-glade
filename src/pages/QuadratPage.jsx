import { useMemo } from 'react';
import { useApp } from '../store.jsx';
import { navigate } from '../router.jsx';
import { Btn, EmptyState, PageHeader, StatusBadge, Chip } from '../components/ui.jsx';
import PhotoThumb from '../components/PhotoThumb.jsx';
import { formatValue } from '../lib/validation.js';

function shortTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function QuadratPage({ id }) {
  const { quadrats, projects, records, templates, createRecord } = useApp();
  const q = quadrats.find((x) => x.id === id);
  const project = q ? projects.find((p) => p.id === q.projectId) : null;

  const qrs = useMemo(
    () => records.filter((r) => r.quadratId === id).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')),
    [records, id],
  );

  const tplOf = (r) => templates.find((t) => t.id === r.templateId && t.versionNumber === r.templateVersionNumber);

  async function handleCreate() {
    const rec = await createRecord(id);
    navigate(`/record/${rec.id}`);
  }

  if (!q) {
    return <div className="card"><EmptyState title="样方不存在" action={<Btn onClick={() => navigate('/')}>返回项目列表</Btn>} /></div>;
  }

  return (
    <div>
      <PageHeader
        title={`${q.code} · ${q.name}`}
        sub={project ? `${project.name}（${project.code}）` : ''}
        onBack={() => navigate(project ? `/project/${project.id}` : '/')}
        actions={<Btn onClick={handleCreate}>＋ 新建采样记录</Btn>}
      />

      <div className="card">
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: '.88rem', color: 'var(--ink-700)' }}>
          <span>📍 坐标：
            {q.location
              ? <b style={{ fontVariantNumeric: 'tabular-nums' }}>{Number(q.location.lat).toFixed(6)}, {Number(q.location.lng).toFixed(6)}</b>
              : <span style={{ color: 'var(--red-600)' }}>未记录</span>}
            {q.location?.accuracy ? `（±${q.location.accuracy}m）` : ''}
          </span>
          {q.note && <span>📝 {q.note}</span>}
        </div>
        <div style={{ marginTop: 10 }}>
          <Chip tone="green">🔒 样方模板版本锁定：{qrs[0] ? `v${qrs[0].templateVersion}（#${qrs[0].templateVersionNumber}）` : project ? '新项目最新版' : ''}</Chip>
        </div>
      </div>

      <div className="card-title" style={{ padding: '0 2px' }}>采样记录（{qrs.length}）</div>
      {qrs.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="📝"
            title="该样方还没有采样记录"
            hint="按方法模板逐项录入经纬度、植被盖度、土壤分层厚度与颜色，并拍摄一张地表照片。"
            action={<Btn onClick={handleCreate}>＋ 开始录入</Btn>}
          />
        </div>
      ) : (
        <div className="record-list">
          {qrs.map((r) => {
            const tpl = tplOf(r);
            const coverField = tpl?.fields.find((f) => f.key === 'vegetationCover');
            const soilField = tpl?.fields.find((f) => f.key === 'soilLayers');
            const cover = r.values?.vegetationCover;
            const soilCount = Array.isArray(r.values?.soilLayers) ? r.values.soilLayers.length : 0;
            return (
              <div
                key={r.id}
                className={`record-row is-${r.status}`}
                onClick={() => navigate(r.status === 'conflict' ? `/conflict/${r.id}` : `/record/${r.id}`)}
                role="button"
              >
                {r.values?.surfacePhoto
                  ? <PhotoThumb photoId={r.values.surfacePhoto} />
                  : <div className="record-thumb-placeholder">📷</div>}
                <div className="record-main">
                  <div className="record-title-line">
                    <span className="record-name">{r.samplerName} 的采样记录</span>
                    <StatusBadge status={r.status} />
                    <Chip>模板 v{r.templateVersion}</Chip>
                  </div>
                  <div className="record-summary">
                    {coverField && cover !== '' && cover != null ? `植被盖度 ${formatValue(coverField, cover)}　` : ''}
                    {soilField ? `土壤 ${soilCount} 层　` : ''}
                    {r.values?.weather ? `天气 ${r.values.weather}　` : ''}
                    {r.values?.gps?.lat ? `坐标 ${Number(r.values.gps.lat).toFixed(4)},${Number(r.values.gps.lng).toFixed(4)}` : ''}
                  </div>
                  {r.status === 'failed' && r.syncError && (
                    <div className="record-error">✕ {r.syncError}</div>
                  )}
                  {r.status === 'conflict' && (
                    <div className="record-error" style={{ color: '#d9480f' }}>⚖ 与 {r.conflict?.serverRecord?.samplerName || '另一采样员'} 的修改冲突，点击逐字段裁决</div>
                  )}
                  {r.status === 'synced' && r.lastSyncedAt && (
                    <div className="record-error" style={{ color: 'var(--green-700)' }}>✓ 已同步（服务端版本 v{r.serverVersion} · {shortTime(r.lastSyncedAt)}）</div>
                  )}
                </div>
                <div className="record-side">
                  <span className="record-time">{shortTime(r.updatedAt)}</span>
                  {r.status === 'conflict'
                    ? <Btn size="sm" variant="primary" onClick={(e) => { e.stopPropagation(); navigate(`/conflict/${r.id}`); }}>去裁决</Btn>
                    : r.status === 'failed'
                      ? <Btn size="sm" variant="danger-ghost" onClick={(e) => { e.stopPropagation(); navigate(`/record/${r.id}`); }}>查看/重试</Btn>
                      : <Btn size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); navigate(`/record/${r.id}`); }}>打开</Btn>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
