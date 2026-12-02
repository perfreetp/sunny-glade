import { useMemo, useState } from 'react';
import { useApp } from '../store.jsx';
import { navigate } from '../router.jsx';
import { Btn, Modal, EmptyState, PageHeader, StatusBadge, Chip } from '../components/ui.jsx';
import PhotoThumb from '../components/PhotoThumb.jsx';
import { getCurrentPosition } from '../lib/geo.js';
import { toast } from '../lib/bus.js';
import { uid } from '../store.jsx';

function QuadratForm({ project, existingCodes, onClose, onSubmit }) {
  const nextCode = useMemo(() => {
    const nums = existingCodes
      .map((c) => Number(String(c).replace(/^Q-?/i, '')))
      .filter((n) => Number.isFinite(n));
    const next = (nums.length ? Math.max(...nums) : 0) + 1;
    return `Q-${String(next).padStart(2, '0')}`;
  }, [existingCodes]);

  const [form, setForm] = useState({
    code: nextCode, name: '', lat: '', lng: '', accuracy: '', note: '',
  });
  const [locating, setLocating] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function locate() {
    setLocating(true);
    try {
      const pos = await getCurrentPosition();
      setForm((f) => ({ ...f, lat: pos.lat, lng: pos.lng, accuracy: pos.accuracy }));
      toast('样方坐标定位成功', 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setLocating(false);
    }
  }

  function submit() {
    if (!form.code.trim()) return setErr('请填写样方编号');
    if (!form.name.trim()) return setErr('请填写样方名称');
    const lat = form.lat === '' ? null : Number(form.lat);
    const lng = form.lng === '' ? null : Number(form.lng);
    if (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) return setErr('纬度范围 -90 ~ 90');
    if (lng !== null && (!Number.isFinite(lng) || lng < -180 || lng > 180)) return setErr('经度范围 -180 ~ 180');
    onSubmit({
      code: form.code.trim(),
      name: form.name.trim(),
      note: form.note.trim(),
      location: lat != null && lng != null ? { lat, lng, accuracy: form.accuracy ? Number(form.accuracy) : null } : null,
    });
  }

  return (
    <Modal
      open
      title={`在「${project.name}」下新建样方`}
      onClose={onClose}
      wide
      footer={<><Btn variant="ghost" onClick={onClose}>取消</Btn><Btn onClick={submit}>创建样方并去录入</Btn></>}
    >
      <div className="form-grid">
        <div className="form-grid form-grid-2">
          <div className="form-item">
            <label>样方编号 *</label>
            <input className="input" value={form.code} onChange={set('code')} />
          </div>
          <div className="form-item">
            <label>样方名称 *</label>
            <input className="input" value={form.name} onChange={set('name')} placeholder="如：扎青乡河谷灌丛样方" />
          </div>
        </div>
        <div className="form-item">
          <label>样方中心经纬度（每个样方必测，录入记录时可再校核）</label>
          <div className="gps-grid">
            <div className="gps-cell">
              <span className="gps-tag">纬度 Lat</span>
              <input className="input" type="number" step="0.000001" value={form.lat} onChange={set('lat')} placeholder="32.876543" />
            </div>
            <div className="gps-cell">
              <span className="gps-tag">经度 Lng</span>
              <input className="input" type="number" step="0.000001" value={form.lng} onChange={set('lng')} placeholder="95.312345" />
            </div>
            <div className="gps-cell gps-acc">
              <span className="gps-tag">精度(m)</span>
              <input className="input" type="number" value={form.accuracy} onChange={set('accuracy')} placeholder="可选" />
            </div>
            <div className="gps-action">
              <Btn type="button" variant="secondary" size="sm" onClick={locate} disabled={locating}>
                {locating ? '定位中…' : '📍 用设备定位填充'}
              </Btn>
            </div>
          </div>
        </div>
        <div className="form-item">
          <label>样方备注 / 生境描述</label>
          <textarea className="input textarea" value={form.note} onChange={set('note')} placeholder="植被类型、地形、干扰情况…" />
        </div>
        {err && <div className="field-error" style={{ color: 'var(--red-600)' }}>⚠ {err}</div>}
      </div>
    </Modal>
  );
}

export default function ProjectDetailPage({ id }) {
  const { projects, quadrats, records, templates, saveQuadrat } = useApp();
  const [creating, setCreating] = useState(false);
  const project = projects.find((p) => p.id === id);

  const qs = useMemo(() => quadrats.filter((q) => q.projectId === id), [quadrats, id]);
  const rs = useMemo(() => records.filter((r) => r.projectId === id), [records, id]);
  const latestTpl = useMemo(() => {
    const vs = templates.filter((t) => t.id === (project?.templateId || 'veg-survey')).sort((a, b) => b.versionNumber - a.versionNumber);
    return vs[0];
  }, [templates, project]);

  if (!project) {
    return (
      <div className="card"><EmptyState title="项目不存在或已被删除" action={<Btn onClick={() => navigate('/')}>返回项目列表</Btn>} /></div>
    );
  }

  const recordsByQuadrat = (qid) => rs.filter((r) => r.quadratId === qid);
  const latestRecord = (qid) => recordsByQuadrat(qid).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0];

  async function handleCreate(data) {
    const q = await saveQuadrat(id, { ...data, id: uid('quad') });
    setCreating(false);
    navigate(`/quadrat/${q.id}`);
  }

  return (
    <div>
      <PageHeader
        title={project.name}
        sub={`${project.code} · 📍 ${project.region} · 负责人 ${project.leader} · ${project.startDate || '—'} ~ ${project.endDate || '长期'}`}
        onBack={() => navigate('/')}
        actions={<Btn onClick={() => setCreating(true)}>＋ 新建样方</Btn>}
      />

      <div className="card">
        <div className="card-title">📌 项目概况</div>
        {project.description && <p style={{ margin: '0 0 10px', color: 'var(--ink-700)', fontSize: '.9rem' }}>{project.description}</p>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Chip tone="green">方法模板：{latestTpl?.name} v{latestTpl?.version}（版本号 #{latestTpl?.versionNumber}）</Chip>
          <Chip>{qs.length} 个样方</Chip>
          <Chip>{rs.length} 条采样记录</Chip>
          {rs.filter((r) => r.status === 'conflict').length > 0 && <Chip tone="amber">⚖ {rs.filter((r) => r.status === 'conflict').length} 条冲突待裁决</Chip>}
        </div>
        <div className="sync-note" style={{ marginTop: 10 }}>
          🔒 样方创建后锁定当时的模板版本进行校验；即使模板另存新版本下发，旧样方仍按原版本规则录入与校验。
        </div>
      </div>

      <div className="card-title" style={{ padding: '0 2px' }}>样方列表（{qs.length}）</div>
      {qs.length === 0 ? (
        <div className="card">
          <EmptyState icon="📍" title="该项目下还没有样方" hint="样方是采样记录的归属单位，每个样方需记录经纬度、植被盖度、土壤分层并拍摄地表照片。" action={<Btn onClick={() => setCreating(true)}>＋ 新建第一个样方</Btn>} />
        </div>
      ) : (
        <div className="record-list">
          {qs.map((q) => {
            const qrs = recordsByQuadrat(q.id);
            const latest = latestRecord(q.id);
            const photoId = latest?.values?.surfacePhoto;
            return (
              <div key={q.id} className="entity-card quadrat-card" style={{ marginBottom: 0, cursor: 'pointer' }} onClick={() => navigate(`/quadrat/${q.id}`)}>
                <div className="quadrat-thumb">
                  {photoId ? <PhotoThumb photoId={photoId} /> : <span>🏞</span>}
                </div>
                <div className="quadrat-body">
                  <div className="quadrat-title-row">
                    <span className="entity-card-code">{q.code}</span>
                    <span style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--green-900)' }}>{q.name}</span>
                    {latest && <StatusBadge status={latest.status} />}
                  </div>
                  <div className="quadrat-coords">
                    {q.location ? `📍 ${Number(q.location.lat).toFixed(6)}, ${Number(q.location.lng).toFixed(6)}${q.location.accuracy ? ` · ±${q.location.accuracy}m` : ''}` : '📍 未记录坐标'}
                  </div>
                  {q.note && <div style={{ fontSize: '.82rem', color: 'var(--ink-500)' }}>{q.note}</div>}
                  <div className="entity-card-foot" style={{ paddingTop: 8, marginTop: 2 }}>
                    <span className="entity-stat">{qrs.length} 条采样记录</span>
                    {qrs.filter((r) => r.status === 'failed').length > 0 && <Chip tone="red">{qrs.filter((r) => r.status === 'failed').length} 失败</Chip>}
                    {qrs.filter((r) => r.status === 'conflict').length > 0 && <Chip tone="amber">⚖ 冲突</Chip>}
                    <span style={{ flex: 1 }} />
                    <Btn size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); navigate(`/quadrat/${q.id}`); }}>打开样方 →</Btn>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {creating && <QuadratForm project={project} existingCodes={qs.map((q) => q.code)} onClose={() => setCreating(false)} onSubmit={handleCreate} />}
    </div>
  );
}
