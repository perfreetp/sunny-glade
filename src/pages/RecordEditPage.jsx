import { useMemo, useState } from 'react';
import { useApp, uid } from '../store.jsx';
import { navigate } from '../router.jsx';
import { Btn, PageHeader, StatusBadge } from '../components/ui.jsx';
import FieldRenderer from '../components/FieldInputs.jsx';
import { validateRecord, emptyValues } from '../lib/validation.js';
import { makeDemoPhotoBlob } from '../lib/demo-photo.js';
import * as db from '../lib/db.js';

export default function RecordEditPage({ id }) {
  const { records, templates, submitRecord, saveRecordValues, retry, syncing, photoProgress, currentSampler } = useApp();
  const record = records.find((r) => r.id === id);

  const template = useMemo(
    () => (record ? templates.find((t) => t.id === record.templateId && t.versionNumber === record.templateVersionNumber) : null),
    [templates, record],
  );

  const [values, setValues] = useState(() => (record ? JSON.parse(JSON.stringify(record.values)) : {}));
  const [touched, setTouched] = useState({});
  const [attempted, setAttempted] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [exampleBusy, setExampleBusy] = useState(false);
  // 打开一条本就含超范围/分层错误的旧草稿时，立即揭示全部错误以便演示“当场标黄”
  const [revealAll] = useState(() => {
    if (!record || !template) return false;
    const v = validateRecord(template, record.values);
    return Object.values(v.errors).some((e) => e.outOfRange);
  });

  const validation = useMemo(() => (template ? validateRecord(template, values) : { errors: {}, valid: false }), [template, values]);

  if (!record || !template) {
    return (
      <div className="card">
        <PageHeader title="记录不可用" onBack={() => navigate('/')} />
        <p>找不到该采样记录或其锁定的方法模板版本（模板数据可能尚未加载）。</p>
        <Btn onClick={() => navigate('/')}>返回项目列表</Btn>
      </div>
    );
  }

  const backTo = `/quadrat/${record.quadratId}`;
  const visibleError = (key) => (attempted || revealAll || touched[key] ? validation.errors[key] : null);
  const photoProgressFor = Object.values(photoProgress || {}).find((p) => p.photoId === values.surfacePhoto);

  function updateField(key, next) {
    setValues((v) => ({ ...v, [key]: next }));
    setTouched((t) => ({ ...t, [key]: true }));
  }

  function scrollToField(key) {
    const el = document.querySelector(`[data-field-key="${key}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function handleSubmit() {
    setAttempted(true);
    const result = await submitRecord(id, values);
    if (result.ok) {
      navigate(backTo);
    } else {
      const firstKey = Object.keys(result.errors || {})[0];
      if (firstKey) setTimeout(() => scrollToField(firstKey), 80);
    }
  }

  async function handleSaveDraft() {
    setSavingDraft(true);
    try {
      await saveRecordValues(id, values);
    } finally {
      setSavingDraft(false);
    }
  }

  async function fillExample() {
    setExampleBusy(true);
    try {
      const photoId = uid('photo');
      const blob = await makeDemoPhotoBlob(`${record.quadratId} 合规示例照片`, 'C');
      await db.savePhotoBlob({ id: photoId, blob, name: `${photoId}.jpg`, type: 'image/jpeg' });
      const sample = {
        ...emptyValues(template),
        recordDate: new Date().toISOString().slice(0, 10),
        weather: '多云',
        gps: { lat: 32.901234, lng: 95.456789, accuracy: 9, source: 'manual' },
        altitude: 4420,
        slope: 15,
        vegetationCover: 65,
        dominantSpecies: '高寒嵩草、金露梅',
        soilLayers: [
          { thickness: 10, color: '暗棕' },
          { thickness: 24, color: '棕色' },
          { thickness: 40, color: '黄棕' },
        ],
        surfacePhoto: photoId,
        notes: '一键填入的合规示例数据，可在此基础上修改为真实观测值。',
      };
      setValues(sample);
      setTouched({});
      setAttempted(false);
    } finally {
      setExampleBusy(false);
    }
  }

  const errorEntries = Object.entries(validation.errors);
  const showSummary = attempted || revealAll;

  return (
    <div>
      <PageHeader
        title={`采样记录 · ${record.samplerName}`}
        sub={`样方 ${record.quadratId} · 创建于 ${new Date(record.createdAt).toLocaleString('zh-CN')} · 裁决/录入人：${currentSampler.name}`}
        onBack={() => navigate(backTo)}
        actions={<StatusBadge status={record.status} />}
      />

      <div className="card" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '12px 16px' }}>
        <span className="chip chip-green">📋 按《{template.name}》v{template.version}（版本号 #{template.versionNumber}）校验</span>
        <span className="chip">模板字段 {template.fields.length} 项</span>
        <span style={{ flex: 1 }} />
        <Btn size="sm" variant="secondary" onClick={fillExample} disabled={exampleBusy}>
          {exampleBusy ? '生成示例照片中…' : '✨ 填入合规示例'}
        </Btn>
        <Btn size="sm" variant="ghost" onClick={() => navigate('/templates')}>管理模板版本</Btn>
      </div>

      {record.status === 'conflict' && record.conflict && (
        <div className="conflict-intro" style={{ cursor: 'pointer' }} onClick={() => navigate(`/conflict/${id}`)}>
          <strong>⚖ 该记录存在双人修改冲突。</strong>
          <div style={{ fontSize: '.86rem', margin: '6px 0 10px' }}>
            服务端保存了 {record.conflict.serverRecord?.samplerName}（另一采样员）的版本，与本机 {record.samplerName} 的取值在多个字段上不一致。
            请进入裁决页逐字段并排比较并选择保留哪边。
          </div>
          <Btn variant="primary" size="sm" onClick={(e) => { e.stopPropagation(); navigate(`/conflict/${id}`); }}>前往字段级裁决 →</Btn>
        </div>
      )}

      {record.status === 'failed' && (
        <div className="validation-summary vs-errors" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <strong>✕ 上次同步失败，记录已留在待处理区：</strong>
            <div style={{ marginTop: 4 }}>{record.syncError || '未知原因'}</div>
          </div>
          <Btn size="sm" variant="danger" onClick={() => retry(id)} disabled={syncing}>↻ 重试同步</Btn>
        </div>
      )}

      {showSummary && errorEntries.length > 0 && (
        <div className="validation-summary vs-errors">
          <strong>⚠ 模板校验未通过：{validation.errorFieldCount} 个字段有问题（缺项 {validation.missingCount} · 超范围 {validation.rangeCount}），已当场标黄，修复前不能提交。</strong>
          <ul className="vs-list">
            {errorEntries.map(([key, e]) => {
              const f = template.fields.find((x) => x.key === key);
              return (
                <li key={key} onClick={() => scrollToField(key)}>
                  {f?.label || key}：{e.message}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {showSummary && validation.valid && (
        <div className="validation-summary vs-ok">✅ 全部字段通过模板范围与必填校验，可以提交同步。</div>
      )}

      <form
        onSubmit={(e) => { e.preventDefault(); handleSubmit(); }}
        className="card"
        style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}
      >
        {template.fields.map((field) => (
          <FieldRenderer
            key={field.key}
            field={field}
            value={values[field.key]}
            error={visibleError(field.key)}
            onChange={(next) => updateField(field.key, next)}
            photoProgress={field.type === 'photo' ? photoProgressFor : undefined}
          />
        ))}

        <div className="form-actions-bar" style={{ position: 'static', margin: '10px 4px 4px' }}>
          <div className="sync-note">
            {validation.valid
              ? <span style={{ color: 'var(--green-700)', fontWeight: 700 }}>✓ 校验通过</span>
              : <span style={{ color: 'var(--warn-text)', fontWeight: 700 }}>还有 {validation.errorFieldCount} 项待修正</span>}
            <span>· 数据先写本机 IndexedDB，断网可继续录入</span>
          </div>
          <span className="spacer" />
          <Btn type="button" variant="ghost" onClick={handleSaveDraft} disabled={savingDraft}>
            {savingDraft ? '保存中…' : '💾 保存草稿'}
          </Btn>
          {record.status === 'conflict' ? (
            <Btn type="button" variant="primary" onClick={() => navigate(`/conflict/${id}`)}>⚖ 去裁决冲突</Btn>
          ) : (
            <Btn type="submit" variant="primary" disabled={syncing}>
              {syncing ? '同步进行中…' : '✔ 校验并提交（入待传队列）'}
            </Btn>
          )}
        </div>
      </form>
    </div>
  );
}
