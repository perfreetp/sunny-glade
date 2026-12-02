import { useMemo, useState } from 'react';
import { useApp } from '../store.jsx';
import { navigate } from '../router.jsx';
import { Btn, PageHeader, EmptyState, ProgressBar } from '../components/ui.jsx';
import PhotoThumb from '../components/PhotoThumb.jsx';
import { api } from '../lib/api.js';
import { SOIL_COLORS } from '../lib/domain.js';
import { toast } from '../lib/bus.js';

function deepEqual(a, b) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** 冲突并排中的单值展示 */
function ConflictValue({ field, value, side }) {
  if (field.type === 'photo') {
    if (!value) return <div className="choice-photo-missing">（无照片）</div>;
    if (side === 'local') {
      return <PhotoThumb photoId={value} className="choice-photo" loading="eager" />;
    }
    return <ServerPhoto photoId={value} />;
  }
  if (field.type === 'gps') {
    const g = value || {};
    if (g.lat === '' || g.lat == null) return <div className="choice-value">（空）</div>;
    return (
      <div className="choice-value">
        <div>纬度：<b>{Number(g.lat).toFixed(6)}</b></div>
        <div>经度：<b>{Number(g.lng).toFixed(6)}</b></div>
        {g.accuracy ? <div style={{ fontSize: '.78rem', color: 'var(--ink-500)' }}>精度 ±{g.accuracy}m{g.source ? ` · ${g.source === 'device' ? '设备定位' : g.source}` : ''}</div> : null}
      </div>
    );
  }
  if (field.type === 'soilLayers') {
    const layers = Array.isArray(value) ? value : [];
    if (!layers.length) return <div className="choice-value">（空）</div>;
    return (
      <div className="soil-compact">
        {layers.map((l, i) => {
          const colorIdx = SOIL_COLORS.indexOf(l.color);
          return (
            <div key={i} className="soil-compact-row">
              <span className={`soil-dot ${colorIdx >= 0 ? `swatch-${colorIdx}` : 'swatch-none'}`} />
              <span>第 {i + 1} 层：厚度 <b>{l.thickness ?? '?'}</b> cm · 颜色 <b>{l.color || '未选'}</b></span>
            </div>
          );
        })}
      </div>
    );
  }
  if (field.type === 'number') {
    return <div className="choice-value"><b style={{ fontSize: '1.05rem' }}>{value ?? '（空）'}</b> {field.unit || ''}</div>;
  }
  return <div className="choice-value">{value === '' || value == null ? '（空）' : String(value)}</div>;
}

function ServerPhoto({ photoId }) {
  const [failed, setFailed] = useState(false);
  const url = api.photoUrl(photoId);
  if (failed) return <div className="choice-photo-missing">服务端照片暂不可达（{String(photoId).slice(0, 12)}…）</div>;
  return <img className="choice-photo" src={url} alt="另一采样员的地表照片" onError={() => setFailed(true)} />;
}

export default function ConflictPage({ id }) {
  const { records, templates, resolve, currentSampler } = useApp();
  const record = records.find((r) => r.id === id);
  const [choices, setChoices] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const template = useMemo(
    () => (record ? templates.find((t) => t.id === record.templateId && t.versionNumber === record.templateVersionNumber) : null),
    [templates, record],
  );

  const diffs = useMemo(() => {
    if (!record?.conflict?.serverRecord || !template) return [];
    const serverValues = record.conflict.serverRecord.values || {};
    const localValues = record.values || {};
    return template.fields
      .map((field) => ({
        field,
        localValue: localValues[field.key],
        serverValue: serverValues[field.key],
        equal: deepEqual(localValues[field.key], serverValues[field.key]),
      }))
      .filter((d) => !d.equal);
  }, [record, template]);

  if (!record) {
    return <div className="card"><EmptyState title="冲突记录不存在" action={<Btn onClick={() => navigate('/sync')}>前往同步中心</Btn>} /></div>;
  }
  if (record.status !== 'conflict' || !record.conflict) {
    return (
      <div className="card">
        <EmptyState
          icon="✅"
          title="该记录没有待裁决的冲突"
          hint="冲突可能已被裁决并合并同步。"
          action={<Btn onClick={() => navigate(`/quadrat/${record.quadratId}`)}>返回样方详情</Btn>}
        />
      </div>
    );
  }
  if (!template) {
    return <div className="card"><EmptyState title="找不到锁定的模板版本" action={<Btn onClick={() => navigate('/templates')}>查看模板</Btn>} /></div>;
  }

  const serverRec = record.conflict.serverRecord;
  const chosenCount = diffs.filter((d) => choices[d.field.key]).length;
  const allChosen = chosenCount === diffs.length;

  const choose = (key, side) => setChoices((c) => ({ ...c, [key]: side }));
  const chooseAll = (side) => {
    const next = {};
    for (const d of diffs) next[d.field.key] = side;
    setChoices(next);
  };

  async function submit() {
    if (!allChosen) {
      toast(`还有 ${diffs.length - chosenCount} 个字段未选择保留哪边`, 'error');
      return;
    }
    setSubmitting(true);
    try {
      await resolve(id, choices);
      navigate(`/quadrat/${record.quadratId}`);
    } catch (e) {
      toast(`裁决提交失败：${e.message}（选择已保留，可重试）`, 'error');
      setSubmitting(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="字段级冲突裁决"
        sub={`样方 ${record.quadratId} · 裁决人：${currentSampler.name}（本机）`}
        onBack={() => navigate(`/quadrat/${record.quadratId}`)}
        actions={<Btn variant="ghost" onClick={() => navigate('/sync')}>同步中心</Btn>}
      />

      <div className="conflict-intro">
        <strong>⚖ 同一个样方记录被两名采样员修改，服务端版本号比对发现分歧。</strong>
        <p style={{ margin: '8px 0 0', fontSize: '.88rem', color: 'var(--ink-700)' }}>
          左边是本机 <b>{record.samplerName}</b> 的取值（{fmtTime(record.updatedAt)}）；
          右边是另一采样员 <b>{serverRec.samplerName || '未知'}</b> 已同步的取值（服务端 v{serverRec.version}，{fmtTime(serverRec.updatedAt)}）。
          请<strong>逐条</strong>点击选择保留哪一边；未选择的字段不能提交裁决。
        </p>
        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <Btn size="sm" variant="secondary" onClick={() => chooseAll('local')}>全部保留本机（{record.samplerName}）</Btn>
          <Btn size="sm" variant="secondary" onClick={() => chooseAll('server')}>全部保留对方（{serverRec.samplerName}）</Btn>
        </div>
      </div>

      <div className="conflict-submit-bar" style={{ position: 'static', marginBottom: 16 }}>
        <span className="choice-progress-text">裁决进度：{chosenCount}/{diffs.length} 个字段已选择</span>
        <div style={{ flex: 1, minWidth: 120 }}><ProgressBar value={chosenCount} max={diffs.length} tone={allChosen ? 'green' : 'amber'} /></div>
        <Btn variant="primary" onClick={submit} disabled={!allChosen || submitting}>
          {submitting ? '正在合并提交…' : '✔ 提交裁决并合并同步'}
        </Btn>
      </div>

      {diffs.map((d, idx) => {
        const key = d.field.key;
        const choice = choices[key];
        return (
          <div key={key} className="conflict-field-card">
            <div className="conflict-field-title">
              <span style={{ color: 'var(--ink-400)' }}>{String(idx + 1).padStart(2, '0')}</span>
              {d.field.label}
              <span className="chip">{d.field.type}</span>
              {choice && <span className={`chip ${choice === 'local' ? 'chip-green' : 'chip-red'}`}>已选：保留{choice === 'local' ? `本机 ${record.samplerName}` : `对方 ${serverRec.samplerName}`}</span>}
            </div>
            <div className="conflict-cols">
              <div
                className={`choice-col choice-local ${choice === 'local' ? 'selected' : ''}`}
                role="radio"
                aria-checked={choice === 'local'}
                tabIndex={0}
                onClick={() => choose(key, 'local')}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && choose(key, 'local')}
              >
                <div className="choice-col-head"><span className="choice-radio" /> 本机 · {record.samplerName}</div>
                <ConflictValue field={d.field} value={d.localValue} side="local" />
              </div>
              <div
                className={`choice-col choice-server ${choice === 'server' ? 'selected' : ''}`}
                role="radio"
                aria-checked={choice === 'server'}
                tabIndex={0}
                onClick={() => choose(key, 'server')}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && choose(key, 'server')}
              >
                <div className="choice-col-head"><span className="choice-radio" /> 对方设备 · {serverRec.samplerName || '另一采样员'}</div>
                <ConflictValue field={d.field} value={d.serverValue} side="server" />
              </div>
            </div>
          </div>
        );
      })}

      <div className="conflict-submit-bar">
        <span className="choice-progress-text">裁决进度：{chosenCount}/{diffs.length}</span>
        <div style={{ flex: 1, minWidth: 120 }}><ProgressBar value={chosenCount} max={diffs.length} tone={allChosen ? 'green' : 'amber'} /></div>
        <Btn variant="primary" onClick={submit} disabled={!allChosen || submitting}>
          {submitting ? '正在合并提交…' : '✔ 提交裁决并合并同步'}
        </Btn>
      </div>
    </div>
  );
}
