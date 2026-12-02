import { useMemo, useState } from 'react';
import { useApp } from '../store.jsx';
import { Btn, Modal, PageHeader, Chip, EmptyState } from '../components/ui.jsx';
import { TEMPLATE_V1, makeCustomField } from '../lib/domain.js';
import { toast } from '../lib/bus.js';
import * as db from '../lib/db.js';
import { syncAll } from '../lib/sync-engine.js';

const TYPE_LABEL = { number: '数值', text: '文本', select: '单选', gps: '经纬度', soilLayers: '土壤分层', photo: '照片', date: '日期' };

function TemplateEditor({ base, allVersions, onClose, onSave }) {
  const maxNum = Math.max(...allVersions.filter((t) => t.id === base.id).map((t) => t.versionNumber));
  const [version, setVersion] = useState(() => bumpVersion(base.version));
  const [changelog, setChangelog] = useState('');
  const [fields, setFields] = useState(() => base.fields.map((f) => ({ ...f, options: f.options ? [...f.options] : undefined })));
  const [busy, setBusy] = useState(false);

  const newVersionNumber = maxNum + 1;

  function bumpVersion(v) {
    const parts = String(v).split('.').map((n) => Number(n) || 0);
    parts[1] = (parts[1] || 0) + 1;
    return parts.join('.');
  }

  function updateField(key, patch) {
    setFields((fs) => fs.map((f) => (f.key === key ? { ...f, ...patch } : f)));
  }
  function removeField(key) {
    setFields((fs) => fs.filter((f) => f.key !== key));
  }
  function addField(kind) {
    const seq = fields.filter((f) => f.key.startsWith('custom_')).length + 1;
    setFields((fs) => [...fs, makeCustomField(kind, seq)]);
  }

  function buildDoc() {
    if (!version.trim()) throw new Error('请填写新版本号');
    if (!changelog.trim()) throw new Error('请填写版本变更说明');
    const keys = new Set();
    for (const f of fields) {
      if (!f.key || keys.has(f.key)) throw new Error(`字段 key 重复或为空：${f.key}`);
      keys.add(f.key);
      if (!f.label) throw new Error(`字段 ${f.key} 缺少名称`);
      if (f.type === 'number') {
        if (f.min !== undefined && f.max !== undefined && Number(f.min) > Number(f.max)) {
          throw new Error(`数值字段「${f.label}」的最小值大于最大值`);
        }
      }
    }
    return {
      ...base,
      name: base.name,
      id: base.id,
      version: version.trim(),
      versionNumber: newVersionNumber,
      status: 'published',
      releasedAt: new Date().toISOString(),
      changelog: changelog.trim(),
      fields: fields.map((f) => ({ ...f })),
    };
  }

  async function handleSave(publish) {
    let doc;
    try {
      doc = buildDoc();
    } catch (e) {
      toast(e.message, 'error');
      return;
    }
    setBusy(true);
    try {
      await onSave(doc, publish);
      onClose();
    } catch (e) {
      toast(`保存失败：${e.message}`, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title={`另存为新版本 · 基于 v${base.version}（#${base.versionNumber}）`}
      onClose={onClose}
      wide
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>取消</Btn>
          <Btn variant="secondary" onClick={() => handleSave(false)} disabled={busy}>仅保存到本机</Btn>
          <Btn onClick={() => handleSave(true)} disabled={busy}>{busy ? '处理中…' : '保存并发布到服务端下发'}</Btn>
        </>
      }
    >
      <div className="form-grid">
        <div className="form-grid form-grid-2">
          <div className="form-item">
            <label>新版本号（语义化版本）</label>
            <input className="input" value={version} onChange={(e) => setVersion(e.target.value)} />
            <div className="field-hint">服务端版本号（单调递增整数）将为 <b>#{newVersionNumber}</b>，用于版本号比对</div>
          </div>
          <div className="form-item">
            <label>版本变更说明 *</label>
            <input className="input" value={changelog} onChange={(e) => setChangelog(e.target.value)} placeholder="如：新增枯落物盖度指标；调整盖度上限说明" />
          </div>
        </div>

        <div>
          <div className="card-title" style={{ marginBottom: 8 }}>字段定义（{fields.length} 项）</div>
          <div className="sync-note" style={{ marginBottom: 10 }}>
            🔒 新字段/新规则只对<strong>之后新建</strong>的样方记录生效；已锁定旧版本的样方仍按旧模板校验。可调整数值字段范围与必填，或新增指标。
          </div>
          {fields.map((f) => (
            <div key={f.key} className="diff-editor-field">
              <div className="diff-editor-field-head">
                <div style={{ fontWeight: 800, fontSize: '.9rem' }}>
                  {f.label} <span style={{ color: 'var(--ink-400)', fontWeight: 600 }}>{f.key}</span>
                  <Chip>{TYPE_LABEL[f.type] || f.type}</Chip>
                  {f.required && <Chip tone="red">必填</Chip>}
                </div>
                {f.key.startsWith('custom_') && (
                  <button className="link-danger" onClick={() => removeField(f.key)}>删除新字段</button>
                )}
              </div>
              <div className="diff-editor-grid">
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={!!f.required} onChange={(e) => updateField(f.key, { required: e.target.checked })} />
                  必填
                </label>
                {f.type === 'number' && (
                  <>
                    <div>
                      <label>最小值</label>
                      <input className="input" type="number" value={f.min ?? ''} onChange={(e) => updateField(f.key, { min: e.target.value === '' ? undefined : Number(e.target.value) })} />
                    </div>
                    <div>
                      <label>最大值</label>
                      <input className="input" type="number" value={f.max ?? ''} onChange={(e) => updateField(f.key, { max: e.target.value === '' ? undefined : Number(e.target.value) })} />
                    </div>
                    <div>
                      <label>单位</label>
                      <input className="input" value={f.unit || ''} onChange={(e) => updateField(f.key, { unit: e.target.value })} />
                    </div>
                  </>
                )}
                {f.type === 'select' && (
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label>选项（逗号分隔）</label>
                    <input className="input" value={(f.options || []).join('，')} onChange={(e) => updateField(f.key, { options: e.target.value.split(/[，,]/).map((s) => s.trim()).filter(Boolean) })} />
                  </div>
                )}
              </div>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Btn size="sm" variant="secondary" onClick={() => addField('number')}>＋ 新增数值指标</Btn>
            <Btn size="sm" variant="secondary" onClick={() => addField('select')}>＋ 新增单选指标</Btn>
            <Btn size="sm" variant="secondary" onClick={() => addField('text')}>＋ 新增文本指标</Btn>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export default function TemplatesPage() {
  const { templates, records, projects, publishTemplate, reload } = useApp();
  const [editing, setEditing] = useState(null);
  const [busyPull, setBusyPull] = useState(false);

  // 按模板家族分组
  const families = useMemo(() => {
    const map = new Map();
    for (const t of templates) {
      if (!map.has(t.id)) map.set(t.id, { id: t.id, name: t.name, versions: [] });
      map.get(t.id).versions.push(t);
    }
    for (const f of map.values()) f.versions.sort((a, b) => b.versionNumber - a.versionNumber);
    return [...map.values()];
  }, [templates]);

  const pinnedCount = (t) => records.filter((r) => r.templateId === t.id && r.templateVersionNumber === t.versionNumber).length;
  const projectCount = (tid) => projects.filter((p) => p.templateId === tid).length;

  async function handleSave(doc, publish) {
    if (publish) {
      await publishTemplate(doc);
      toast(`模板 v${doc.version} 已发布并下发到模拟服务`, 'success');
    } else {
      // 仅写入本机模板库
      await db.idbPut(db.STORES.templates, { key: `${doc.id}@${doc.versionNumber}`, ...doc });
      await reload();
      toast(`新版本 v${doc.version} 已保存到本机（未发布）`, 'success');
    }
  }

  async function pullFromServer() {
    setBusyPull(true);
    try {
      await syncAll({ reason: '模板页检查更新' });
      await reload();
    } finally {
      setBusyPull(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="调查方法模板"
        sub="模板即校验规则：版本号单调递增、服务端比对下发；样方创建时锁定版本，旧样方永远按原版本校验。"
        actions={<Btn variant="secondary" onClick={pullFromServer} disabled={busyPull}>{busyPull ? '检查中…' : '⇩ 从服务端检查/拉取'}</Btn>}
      />

      {families.length === 0 && (
        <div className="card"><EmptyState icon="📋" title="本地没有模板" hint="系统内置《植被样方调查方法》v1.0.0。" /></div>
      )}

      {families.map((fam) => (
        <div key={fam.id} style={{ marginBottom: 22 }}>
          <div className="card-title">📚 {fam.name} <span className="chip">{fam.id}</span> <Chip tone="green">{projectCount(fam.id)} 个项目使用</Chip></div>
          {fam.versions.map((t, idx) => (
            <div key={t.key} className={`card tpl-version-card ${idx === 0 ? 'is-latest' : ''}`}>
              <div className="entity-card-head">
                <div>
                  <div className="entity-card-title">
                    v{t.version}
                    {idx === 0 && <Chip tone="amber">最新版本</Chip>}
                    <Chip>版本号 #{t.versionNumber}</Chip>
                    <Chip tone="green">{t.status === 'published' ? '已发布' : t.status || '本地'}</Chip>
                  </div>
                  <div className="entity-meta" style={{ marginBottom: 6 }}>
                    <span>发布时间：{new Date(t.releasedAt || Date.now()).toLocaleString('zh-CN')}</span>
                    <span>变更说明：{t.changelog || '—'}</span>
                    <span>🔒 被 <b>{pinnedCount(t)}</b> 条已有采样记录锁定使用（按此版本校验）</span>
                  </div>
                </div>
                <Btn size="sm" onClick={() => setEditing(t)}>📝 另存为新版本</Btn>
              </div>
              <div className="tpl-fields">
                {t.fields.map((f) => (
                  <span key={f.key} className="tpl-field-chip">
                    <b>{f.label}</b> · {TYPE_LABEL[f.type] || f.type}
                    {f.required ? ' · 必填' : ' · 可选'}
                    {f.type === 'number' && f.min !== undefined ? ` [${f.min}~${f.max}${f.unit || ''}]` : ''}
                    {f.type === 'select' ? ` {${(f.options || []).join('/')}}` : ''}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}

      <div className="card">
        <div className="card-title">💡 版本与校验规则说明</div>
        <ul style={{ margin: 0, paddingLeft: 20, color: 'var(--ink-700)', fontSize: '.88rem', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <li>每个模板版本含完整字段定义、必填标记与数值范围（如植被盖度 0–100%、坡度 0–90°、土壤厚度 1–200cm）。</li>
          <li>录入页按记录锁定的 <code>templateVersionNumber</code> 取模板校验；缺项与超范围字段当场标黄且无法提交。</li>
          <li>「另存为新版本」生成版本号 +1 的新模板，可仅存本机或发布到模拟服务；联网同步时其他终端会拉取到新版本。</li>
          <li>旧样方/旧记录始终引用旧版本号，不受新版本字段（如新增必填指标）影响。</li>
          <li>内置基线模板：<code>{TEMPLATE_V1.id}@1</code>（{TEMPLATE_V1.version}）。</li>
        </ul>
      </div>

      {editing && <TemplateEditor base={editing} allVersions={templates} onClose={() => setEditing(null)} onSave={handleSave} />}
    </div>
  );
}
