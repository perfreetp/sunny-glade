import { useMemo, useState } from 'react';
import { useApp } from '../store.jsx';
import { navigate } from '../router.jsx';
import { Btn, Modal, EmptyState, PageHeader, SyncStateBadge, Chip } from '../components/ui.jsx';

function ProjectForm({ onClose, onSubmit }) {
  const { currentSampler } = useApp();
  const [form, setForm] = useState({
    name: '', code: '', region: '', leader: currentSampler.name,
    startDate: new Date().toISOString().slice(0, 10), endDate: '', description: '',
  });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function submit() {
    if (!form.name.trim()) return setErr('请填写项目名称');
    if (!form.code.trim()) return setErr('请填写项目编号');
    if (!form.region.trim()) return setErr('请填写调查区域');
    onSubmit(form);
  }

  return (
    <Modal
      open
      title="新建调查项目"
      onClose={onClose}
      footer={<><Btn variant="ghost" onClick={onClose}>取消</Btn><Btn onClick={submit}>创建项目</Btn></>}
    >
      <div className="form-grid">
        <div className="form-item">
          <label>项目名称 *</label>
          <input className="input" value={form.name} onChange={set('name')} placeholder="如：澜沧江源区高寒草地生态调查" />
        </div>
        <div className="form-grid form-grid-2">
          <div className="form-item">
            <label>项目编号 *</label>
            <input className="input" value={form.code} onChange={set('code')} placeholder="如 EC-2026-XX" />
          </div>
          <div className="form-item">
            <label>负责人</label>
            <input className="input" value={form.leader} onChange={set('leader')} />
          </div>
        </div>
        <div className="form-item">
          <label>调查区域 *</label>
          <input className="input" value={form.region} onChange={set('region')} placeholder="省 / 州 / 县" />
        </div>
        <div className="form-grid form-grid-2">
          <div className="form-item">
            <label>开始日期</label>
            <input className="input" type="date" value={form.startDate} onChange={set('startDate')} />
          </div>
          <div className="form-item">
            <label>结束日期</label>
            <input className="input" type="date" value={form.endDate} onChange={set('endDate')} />
          </div>
        </div>
        <div className="form-item">
          <label>项目说明</label>
          <textarea className="input textarea" value={form.description} onChange={set('description')} placeholder="调查目标、样线布置、方法依据…" />
        </div>
        {err && <div className="field-error" style={{ color: 'var(--red-600)' }}>⚠ {err}</div>}
        <div className="sync-note">📋 新项目默认使用当前最新版《植被样方调查方法》模板；模板可在「方法模板」中另存新版本下发。</div>
      </div>
    </Modal>
  );
}

export default function ProjectsPage() {
  const { projects, quadrats, records, templates, saveProject, counts } = useApp();
  const [creating, setCreating] = useState(false);

  const statsByProject = useMemo(() => {
    const map = {};
    for (const q of quadrats) {
      map[q.projectId] = map[q.projectId] || { quadrats: 0, records: 0, pending: 0, failed: 0, conflict: 0 };
      map[q.projectId].quadrats++;
    }
    for (const r of records) {
      map[r.projectId] = map[r.projectId] || { quadrats: 0, records: 0, pending: 0, failed: 0, conflict: 0 };
      map[r.projectId].records++;
      if (r.status === 'pending') map[r.projectId].pending++;
      if (r.status === 'failed') map[r.projectId].failed++;
      if (r.status === 'conflict') map[r.projectId].conflict++;
    }
    return map;
  }, [quadrats, records]);

  const latestTemplate = (pid) => {
    const p = projects.find((x) => x.id === pid);
    const tid = p?.templateId || 'veg-survey';
    const vs = templates.filter((t) => t.id === tid).sort((a, b) => b.versionNumber - a.versionNumber);
    return vs[0];
  };

  async function handleCreate(form) {
    const p = await saveProject(form);
    setCreating(false);
    navigate(`/project/${p.id}`);
  }

  return (
    <div>
      <PageHeader
        title="调查项目"
        sub={`共 ${projects.length} 个项目 · 本地待同步记录 ${counts.pending + counts.failed} 条 · 冲突 ${counts.conflict} 条`}
        actions={<Btn onClick={() => setCreating(true)}>＋ 新建调查项目</Btn>}
      />

      {projects.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="🗂"
            title="还没有调查项目"
            hint="创建第一个调查项目，然后在项目下建立样方、按方法模板录入采样记录。"
            action={<Btn onClick={() => setCreating(true)}>＋ 新建调查项目</Btn>}
          />
        </div>
      ) : (
        <div className="grid-cards grid-cards-2">
          {projects.map((p) => {
            const st = statsByProject[p.id] || { quadrats: 0, records: 0, pending: 0, failed: 0, conflict: 0 };
            const tpl = latestTemplate(p.id);
            return (
              <button key={p.id} className="entity-card" onClick={() => navigate(`/project/${p.id}`)}>
                <div className="entity-card-head">
                  <div className="entity-card-title">{p.name}</div>
                  <span className="entity-card-code">{p.code}</span>
                </div>
                <div className="entity-meta">
                  <span>📍 {p.region}</span>
                  <span>👤 负责人：<b>{p.leader}</b>　📅 {p.startDate || '—'} ~ {p.endDate || '长期'}</span>
                  {p.description && <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.description}</span>}
                </div>
                <div className="entity-card-foot">
                  <Chip tone="green">🌱 {tpl ? `方法模板 v${tpl.version}` : '无模板'}</Chip>
                  <Chip>{st.quadrats} 样方</Chip>
                  <Chip>{st.records} 记录</Chip>
                  {st.pending > 0 && <Chip tone="amber">{st.pending} 待传</Chip>}
                  {st.failed > 0 && <Chip tone="red">{st.failed} 失败</Chip>}
                  {st.conflict > 0 && <Chip tone="amber">⚖ {st.conflict} 冲突</Chip>}
                  <span style={{ flex: 1 }} />
                  <SyncStateBadge state={p.syncState} />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {creating && <ProjectForm onClose={() => setCreating(false)} onSubmit={handleCreate} />}
    </div>
  );
}
