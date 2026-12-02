/**
 * 模板字段渲染器：按 field.type 渲染对应录入控件，
 * 校验错误以黄色高亮（缺项/超范围当场标黄），土壤分层逐行标错。
 */
import { useState } from 'react';
import { SOIL_COLORS } from '../lib/domain.js';
import { getCurrentPosition } from '../lib/geo.js';
import { toast } from '../lib/bus.js';
import { FieldError, Btn, Spinner } from './ui.jsx';
import PhotoCapture from './PhotoCapture.jsx';

function FieldWrap({ field, error, children, hint, extra }) {
  const invalid = !!error;
  return (
    <div className={`field ${invalid ? 'field-invalid' : ''}`} data-field-key={field.key}>
      <label className="field-label">
        {field.required && <span className="req-star">*</span>}
        {field.label}
        {field.type === 'number' && field.unit && <span className="field-unit">单位：{field.unit}</span>}
      </label>
      {children}
      {hint && !invalid && <div className="field-hint">{hint}</div>}
      {invalid && <FieldError error={error} />}
      {extra}
    </div>
  );
}

function NumberInput({ field, value, onChange, invalid }) {
  return (
    <div className={`input-suffix ${field.unit ? 'has-unit' : ''}`}>
      <input
        className={`input ${invalid ? 'input-invalid' : ''}`}
        type="number"
        inputMode="decimal"
        step={field.step ?? 'any'}
        min={field.min}
        max={field.max}
        value={value ?? ''}
        placeholder={field.placeholder || `请输入 ${field.label}`}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
      />
      {field.unit && <span className="suffix-text">{field.unit}</span>}
    </div>
  );
}

function GpsInput({ field, value, onChange, error }) {
  const [locating, setLocating] = useState(false);
  const g = value || { lat: '', lng: '', accuracy: '' };
  const invalid = !!error;

  async function locate() {
    setLocating(true);
    try {
      const pos = await getCurrentPosition();
      onChange(pos);
      toast(`定位成功：${pos.lat}, ${pos.lng}（精度 ±${pos.accuracy}m）`, 'success');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setLocating(false);
    }
  }

  const set = (k) => (e) => onChange({ ...g, [k]: e.target.value === '' ? '' : Number(e.target.value), source: 'manual' });

  return (
    <div className={`gps-grid ${invalid ? 'gps-invalid' : ''}`}>
      <div className="gps-cell">
        <span className="gps-tag">纬度 Lat</span>
        <input
          className={`input ${invalid && (g.lat === '' || g.lat < field.latMin || g.lat > field.latMax) ? 'input-invalid' : ''}`}
          type="number" step="0.000001" inputMode="decimal"
          value={g.lat ?? ''} placeholder="如 32.876543"
          onChange={set('lat')}
        />
      </div>
      <div className="gps-cell">
        <span className="gps-tag">经度 Lng</span>
        <input
          className={`input ${invalid && (g.lng === '' || g.lng < field.lngMin || g.lng > field.lngMax) ? 'input-invalid' : ''}`}
          type="number" step="0.000001" inputMode="decimal"
          value={g.lng ?? ''} placeholder="如 95.312345"
          onChange={set('lng')}
        />
      </div>
      <div className="gps-cell gps-acc">
        <span className="gps-tag">精度(m)</span>
        <input
          className="input" type="number" inputMode="numeric" value={g.accuracy ?? ''}
          placeholder="可选" onChange={set('accuracy')}
        />
      </div>
      <div className="gps-action">
        <Btn type="button" variant="secondary" onClick={locate} disabled={locating}>
          {locating ? <><Spinner size={13} /> 定位中…</> : '📍 获取当前定位'}
        </Btn>
        {g.source === 'device' && <span className="gps-source">设备定位</span>}
        {g.source === 'quadrat' && <span className="gps-source">取自样方坐标</span>}
      </div>
    </div>
  );
}

function SoilLayersEditor({ field, value, onChange, error }) {
  const cfg = field.soilConfig || {};
  const layers = Array.isArray(value) ? value : [];
  const layerErrors = error?.layerErrors || [];
  const errByIndex = new Map(layerErrors.map((l) => [l.index, l.errors]));

  const update = (i, patch) => {
    const next = layers.map((l, idx) => (idx === i ? { ...l, ...patch } : l));
    onChange(next);
  };
  const addLayer = () => {
    if (cfg.maxLayers && layers.length >= cfg.maxLayers) {
      toast(`最多记录 ${cfg.maxLayers} 层`, 'warn');
      return;
    }
    onChange([...layers, { thickness: '', color: '' }]);
  };
  const removeLayer = (i) => onChange(layers.filter((_, idx) => idx !== i));

  return (
    <div className="soil-editor">
      {layers.length === 0 && <div className="soil-empty">还没有土壤分层，点击下方按钮添加第 1 层</div>}
      {layers.map((layer, i) => {
        const le = errByIndex.get(i) || {};
        return (
          <div key={i} className={`soil-row ${le.thickness || le.color ? 'soil-row-invalid' : ''}`}>
            <div className="soil-row-head">
              <span className="soil-layer-index">第 {i + 1} 层</span>
              {layers.length > 1 && (
                <button type="button" className="link-danger" onClick={() => removeLayer(i)}>删除</button>
              )}
            </div>
            <div className="soil-row-inputs">
              <div className="soil-thickness">
                <label className="mini-label">厚度 (cm，{cfg.thicknessMin ?? 1}–{cfg.thicknessMax ?? 200})</label>
                <input
                  className={`input ${le.thickness ? 'input-invalid' : ''}`}
                  type="number" inputMode="decimal" min={cfg.thicknessMin} max={cfg.thicknessMax} step="1"
                  value={layer.thickness ?? ''} placeholder="如 12"
                  onChange={(e) => update(i, { thickness: e.target.value === '' ? '' : Number(e.target.value) })}
                />
                {le.thickness && <div className="row-error">{le.thickness}</div>}
              </div>
              <div className="soil-color">
                <label className="mini-label">土壤颜色（比色）</label>
                <div className="color-select-wrap">
                  <span className={`color-swatch ${layer.color ? `swatch-${SOIL_COLORS.indexOf(layer.color)}` : 'swatch-none'}`} />
                  <select
                    className={`input ${le.color ? 'input-invalid' : ''}`}
                    value={layer.color || ''}
                    onChange={(e) => update(i, { color: e.target.value })}
                  >
                    <option value="">请选择颜色…</option>
                    {SOIL_COLORS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                {le.color && <div className="row-error">{le.color}</div>}
              </div>
            </div>
          </div>
        );
      })}
      <Btn type="button" variant="secondary" size="sm" onClick={addLayer}>＋ 添加土层（最多 {cfg.maxLayers || 5} 层）</Btn>
    </div>
  );
}

export default function FieldRenderer({ field, value, error, onChange, photoProgress }) {
  const invalid = !!error;
  let control;
  switch (field.type) {
    case 'date':
      control = (
        <input
          className={`input ${invalid ? 'input-invalid' : ''}`}
          type="date" value={value || ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );
      break;
    case 'text':
      control = field.multiline ? (
        <textarea
          className={`input textarea ${invalid ? 'input-invalid' : ''}`}
          rows={3} maxLength={field.maxLength} value={value || ''}
          placeholder={field.placeholder || `请输入${field.label}`}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        <input
          className={`input ${invalid ? 'input-invalid' : ''}`}
          type="text" maxLength={field.maxLength} value={value || ''}
          placeholder={field.placeholder || `请输入${field.label}`}
          onChange={(e) => onChange(e.target.value)}
        />
      );
      break;
    case 'select':
      control = (
        <select
          className={`input select ${invalid ? 'input-invalid' : ''}`}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">请选择{field.label}…</option>
          {(field.options || []).map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      );
      break;
    case 'number':
      control = <NumberInput field={field} value={value} onChange={onChange} invalid={invalid} />;
      break;
    case 'gps':
      control = <GpsInput field={field} value={value} onChange={onChange} error={error} />;
      break;
    case 'soilLayers':
      control = <SoilLayersEditor field={field} value={value} onChange={onChange} error={error} />;
      break;
    case 'photo':
      control = <PhotoCapture photoId={value} onChange={onChange} progress={photoProgress} />;
      break;
    default:
      control = <input className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
  }

  return (
    <FieldWrap field={field} error={error} hint={field.hint}>
      {control}
    </FieldWrap>
  );
}
