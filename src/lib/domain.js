/**
 * 领域共享定义：方法模板、采样员、常量。
 * 该文件是纯 ESM、不依赖浏览器/React，前端与 server/mock-server.mjs 共同引用，
 * 保证“模板版本 / 字段校验 / 服务端种子数据”口径一致。
 */

export const APP_NAME = '生态调查野外离线采集系统';
export const APP_SHORT = '野外采集';

/** 采样员（演示用账号；实际系统由调查队花名册下发） */
export const SAMPLERS = [
  { id: 'u-li-mei', name: '李梅', role: '调查队长', team: '第一调查小组' },
  { id: 'u-wang-qiang', name: '王强', role: '采样员', team: '第一调查小组' },
  { id: 'u-zhao-xiao', name: '赵晓', role: '采样员', team: '第二调查小组' },
];

/** 土壤颜色谱（野外比色卡简化版） */
export const SOIL_COLORS = [
  '黑色', '暗棕', '棕色', '黄棕', '黄色', '红棕', '红色', '灰色', '灰白',
];

export const WEATHER_OPTIONS = ['晴', '多云', '阴', '小雨', '中雨', '大雨', '雾'];

/**
 * 方法模板 v1.0.0（versionNumber = 1，单调递增，用于服务端版本号比对）。
 * 字段类型：gps / number / select / text / soilLayers / photo / date
 * 校验规则全部声明在模板里，录入表单与服务端都按同一份规则判定。
 */
export const TEMPLATE_V1 = {
  id: 'veg-survey',
  name: '植被样方调查方法',
  version: '1.0.0',
  versionNumber: 1,
  status: 'published',
  family: '植被生态调查',
  releasedAt: '2026-01-12T09:00:00.000Z',
  changelog: '初始版本：经纬度、植被盖度、土壤分层厚度与颜色、地表照片、天气与坡度。',
  soilConfig: { minLayers: 1, maxLayers: 5, thicknessMin: 1, thicknessMax: 200, thicknessUnit: 'cm' },
  fields: [
    {
      key: 'recordDate', label: '调查日期', type: 'date', required: true,
      hint: '现场记录的实际调查日期',
    },
    {
      key: 'weather', label: '天气状况', type: 'select', required: true,
      options: WEATHER_OPTIONS,
    },
    {
      key: 'gps', label: '样方经纬度', type: 'gps', required: true,
      hint: 'WGS-84 坐标；可使用设备定位或手动录入',
      latMin: -90, latMax: 90, lngMin: -180, lngMax: 180, accuracyMax: 5000,
    },
    {
      key: 'altitude', label: '海拔', type: 'number', required: false,
      min: 0, max: 9000, unit: 'm', step: 1, hint: '可选，0–9000 米',
    },
    {
      key: 'slope', label: '坡度', type: 'number', required: false,
      min: 0, max: 90, unit: '°', step: 0.5, hint: '可选，0–90°',
    },
    {
      key: 'vegetationCover', label: '植被总盖度', type: 'number', required: true,
      min: 0, max: 100, unit: '%', step: 1,
      hint: '样方内植被垂直投影占比，必须在 0–100 之间',
    },
    {
      key: 'dominantSpecies', label: '优势种', type: 'text', required: false,
      placeholder: '如：高寒嵩草、金露梅', maxLength: 60,
    },
    {
      key: 'soilLayers', label: '土壤分层（厚度与颜色）', type: 'soilLayers', required: true,
      hint: '逐层记录厚度（厘米）与比色颜色，至少 1 层、最多 5 层',
    },
    {
      key: 'surfacePhoto', label: '地表照片', type: 'photo', required: true,
      hint: '每个样方拍摄 1 张地表全貌照片（带样方标记更佳）',
    },
    {
      key: 'notes', label: '现场备注', type: 'text', required: false,
      placeholder: '干扰情况、异常现象等', maxLength: 300, multiline: true,
    },
  ],
};

/** 另存新版本时演示用的字段工厂（Templates 页“新增字段”） */
export function makeCustomField(kind, seq) {
  const base = {
    key: `custom_${kind}_${seq}`,
    label: `新增指标 ${seq}`,
    type: kind,
    required: false,
  };
  if (kind === 'number') return { ...base, min: 0, max: 100, unit: '', step: 1, hint: '模板新版本新增的数值指标' };
  if (kind === 'select') return { ...base, options: ['选项A', '选项B', '选项C'], hint: '模板新版本新增的选择指标' };
  return { ...base, placeholder: '请输入', maxLength: 120, hint: '模板新版本新增的文本指标' };
}

export const SYNC_BATCH_SIZE = 10;
export const PHOTO_CHUNK_SIZE = 256 * 1024; // 256 KiB/块，便于观察分块进度
export const SYNC_INTERVAL_MS = 45_000;
