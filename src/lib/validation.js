/**
 * 模板驱动校验：录入时对每个字段逐项校验。
 * 返回 { [fieldKey]: { missing?: boolean, outOfRange?: boolean, message: string, layerErrors?: ... } }
 * UI 据此把缺项/超范围字段当场标黄并阻止提交。
 * 校验只依赖模板定义，因此旧样方锁定旧模板版本时，规则天然是旧版本的。
 */

export function isEmptyValue(v) {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string' && v.trim() === '') return true;
  if (Array.isArray(v) && v.length === 0) return true;
  if (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0) return true;
  return false;
}

function num(v) {
  if (v === '' || v === null || v === undefined) return NaN;
  return typeof v === 'number' ? v : Number(String(v).trim());
}

/** 校验单个字段，返回错误对象或 null */
export function validateField(field, value, ctx = {}) {
  const label = field.label;

  switch (field.type) {
    case 'date': {
      if (isEmptyValue(value)) {
        return field.required ? { missing: true, message: `请选择${label}` } : null;
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
        return { outOfRange: true, message: `${label}格式应为 YYYY-MM-DD` };
      }
      const d = new Date(value + 'T00:00:00');
      if (Number.isNaN(d.getTime())) return { outOfRange: true, message: `${label}不是有效日期` };
      return null;
    }

    case 'text': {
      if (isEmptyValue(value)) {
        return field.required ? { missing: true, message: `请填写${label}` } : null;
      }
      if (field.maxLength && String(value).length > field.maxLength) {
        return { outOfRange: true, message: `${label}不能超过 ${field.maxLength} 字` };
      }
      return null;
    }

    case 'select': {
      if (isEmptyValue(value)) {
        return field.required ? { missing: true, message: `请选择${label}` } : null;
      }
      if (Array.isArray(field.options) && !field.options.includes(value)) {
        return { outOfRange: true, message: `${label}取值不在模板选项内` };
      }
      return null;
    }

    case 'number': {
      if (isEmptyValue(value)) {
        return field.required ? { missing: true, message: `请填写${label}` } : null;
      }
      const n = num(value);
      if (!Number.isFinite(n)) {
        return { outOfRange: true, message: `${label}必须是数字` };
      }
      if (field.min !== undefined && n < field.min) {
        return { outOfRange: true, message: `${label}不能小于 ${field.min}${field.unit || ''}` };
      }
      if (field.max !== undefined && n > field.max) {
        return { outOfRange: true, message: `${label}不能大于 ${field.max}${field.unit || ''}` };
      }
      return null;
    }

    case 'gps': {
      const g = value || {};
      const lat = num(g.lat);
      const lng = num(g.lng);
      const hasAny = g.lat !== '' && g.lat !== null && g.lat !== undefined
        && g.lng !== '' && g.lng !== null && g.lng !== undefined;
      if (!hasAny) {
        return field.required ? { missing: true, message: `请记录${label}（定位或手动输入）` } : null;
      }
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return { outOfRange: true, message: '经纬度必须是数字' };
      }
      if (lat < field.latMin || lat > field.latMax) {
        return { outOfRange: true, message: `纬度 ${lat} 超出有效范围 ${field.latMin} ~ ${field.latMax}` };
      }
      if (lng < field.lngMin || lng > field.lngMax) {
        return { outOfRange: true, message: `经度 ${lng} 超出有效范围 ${field.lngMin} ~ ${field.lngMax}` };
      }
      if (g.accuracy !== undefined && g.accuracy !== '' && g.accuracy != null) {
        const acc = num(g.accuracy);
        if (Number.isFinite(acc) && field.accuracyMax && acc > field.accuracyMax) {
          return { outOfRange: true, message: `定位精度 ${acc}m 过差（要求 ≤ ${field.accuracyMax}m），请到开阔处重定位` };
        }
      }
      return null;
    }

    case 'soilLayers': {
      const cfg = ctx.soilConfig || field.soilConfig || {};
      const layers = Array.isArray(value) ? value : [];
      if (layers.length === 0) {
        return field.required ? { missing: true, message: '请至少添加 1 层土壤记录' } : null;
      }
      if (cfg.maxLayers && layers.length > cfg.maxLayers) {
        return { outOfRange: true, message: `土壤分层最多 ${cfg.maxLayers} 层（当前 ${layers.length} 层）` };
      }
      const layerErrors = [];
      layers.forEach((layer, i) => {
        const errs = {};
        const t = num(layer.thickness);
        if (isEmptyValue(layer.thickness)) {
          errs.thickness = `第 ${i + 1} 层缺厚度`;
        } else if (!Number.isFinite(t)) {
          errs.thickness = `第 ${i + 1} 层厚度不是数字`;
        } else if (cfg.thicknessMin !== undefined && t < cfg.thicknessMin) {
          errs.thickness = `第 ${i + 1} 层厚度 ${t}cm < ${cfg.thicknessMin}cm`;
        } else if (cfg.thicknessMax !== undefined && t > cfg.thicknessMax) {
          errs.thickness = `第 ${i + 1} 层厚度 ${t}cm > ${cfg.thicknessMax}cm`;
        }
        if (isEmptyValue(layer.color)) {
          errs.color = `第 ${i + 1} 层缺颜色`;
        }
        if (Object.keys(errs).length) layerErrors.push({ index: i, errors: errs });
      });
      if (layerErrors.length) {
        return {
          outOfRange: true,
          message: `土壤分层有 ${layerErrors.length} 处厚度/颜色问题（已逐行标黄）`,
          layerErrors,
        };
      }
      return null;
    }

    case 'photo': {
      if (isEmptyValue(value)) {
        return field.required ? { missing: true, message: '请拍摄/选择地表照片' } : null;
      }
      return null;
    }

    default:
      return null;
  }
}

/** 校验整条记录的 values，返回 errors map 与统计 */
export function validateRecord(template, values) {
  const errors = {};
  for (const field of template.fields) {
    const err = validateField(field, values[field.key], { soilConfig: template.soilConfig });
    if (err) errors[field.key] = err;
  }
  const missingCount = Object.values(errors).filter((e) => e.missing).length;
  const rangeCount = Object.values(errors).filter((e) => e.outOfRange).length;
  return {
    errors,
    valid: Object.keys(errors).length === 0,
    errorFieldCount: Object.keys(errors).length,
    missingCount,
    rangeCount,
  };
}

/** 生成空 values（按模板字段初始化） */
export function emptyValues(template) {
  const v = {};
  for (const f of template.fields) {
    if (f.type === 'soilLayers') v[f.key] = [];
    else if (f.type === 'gps') v[f.key] = { lat: '', lng: '', accuracy: '', source: '' };
    else if (f.type === 'photo') v[f.key] = null; // photoId
    else v[f.key] = '';
  }
  return v;
}

/** 把字段值格式化为可读文本（冲突并排展示 / 详情用） */
export function formatValue(field, value) {
  if (value === null || value === undefined || value === '') return '（空）';
  switch (field.type) {
    case 'gps': {
      const g = value || {};
      if (g.lat === '' && g.lng === '') return '（空）';
      return `${Number(g.lat).toFixed(6)}, ${Number(g.lng).toFixed(6)}${g.accuracy ? ` ±${g.accuracy}m` : ''}`;
    }
    case 'soilLayers': {
      if (!Array.isArray(value) || !value.length) return '（空）';
      return value
        .map((l, i) => `第${i + 1}层 ${l.thickness ?? '?'}cm / ${l.color || '未选色'}`)
        .join('；');
    }
    case 'photo':
      return value ? `照片 ${String(value).slice(0, 8)}…` : '（无照片）';
    case 'number':
      return `${value}${field.unit || ''}`;
    default:
      return String(value);
  }
}
