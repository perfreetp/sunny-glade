// 生成样例模板 schema(v1/v2)与历史草稿,输出到 src/assets/
// 用法: node tools/generate-schema.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets');
mkdirSync(outDir, { recursive: true });

const opt = (value, label) => ({ value, label: label ?? value });

/* ---------------- 模板 v1 ---------------- */

const groups = [];

groups.push({
  id: 'basic',
  title: '基本信息',
  fields: [
    { id: 'basic.transectId', type: 'text', label: '样带编号', required: true, placeholder: '如 TR-2026-001' },
    { id: 'basic.establishDate', type: 'date', label: '样带建立日期', required: true },
    { id: 'basic.recordDate', type: 'date', label: '记录日期', required: true },
    { id: 'basic.surveyor', type: 'text', label: '调查员', required: true },
    { id: 'basic.weatherCode', type: 'text', label: '天气代码(旧)' },
    { id: 'basic.weather', type: 'select', label: '天气状况', options: ['晴', '多云', '阴', '小雨', '大雨', '雪'].map(v => opt(v)) },
    { id: 'basic.temperature', type: 'number', label: '气温', unit: '℃', min: -40, max: 50 },
    { id: 'basic.windLevel', type: 'number', label: '风力等级', min: 0, max: 12 },
    { id: 'basic.gpsLon', type: 'number', label: '经度', unit: '°', min: -180, max: 180 },
    { id: 'basic.gpsLat', type: 'number', label: '纬度', unit: '°', min: -90, max: 90 },
    { id: 'basic.altitude', type: 'number', label: '海拔', unit: 'm', min: -100, max: 6000 },
    { id: 'basic.slope', type: 'number', label: '坡度', unit: '°', min: 0, max: 90 },
    { id: 'basic.aspect', type: 'select', label: '坡向', options: ['北', '东北', '东', '东南', '南', '西南', '西', '西北', '平地'].map(v => opt(v)) },
  ],
});

groups.push({
  id: 'veg',
  title: '植被分层',
  fields: [
    {
      id: 'veg.type', type: 'select', label: '植被类型', required: true,
      options: ['森林', '灌丛', '草原', '荒漠', '湿地', '农田', '无植被'].map(v => opt(v)),
    },
    { id: 'veg.hasTreeLayer', type: 'boolean', label: '存在乔木层' },
    { id: 'veg.treeDbh', type: 'number', label: '平均胸径', unit: 'cm', min: 0, max: 300 },
    { id: 'veg.treeCanopy', type: 'number', label: '郁闭度', unit: '%', min: 0, max: 100 },
    { id: 'veg.treeSublayers', type: 'number', label: '乔木亚层数', min: 1, max: 5 },
    { id: 'veg.sublayerDetail', type: 'textarea', label: '亚层结构明细' },
    { id: 'veg.shrubCover', type: 'number', label: '灌木层盖度', unit: '%', min: 0, max: 100 },
    { id: 'veg.shrubHeight', type: 'number', label: '灌木层均高', unit: 'cm', min: 0 },
    { id: 'veg.herbCover', type: 'number', label: '草本层盖度', unit: '%', min: 0, max: 100 },
    { id: 'veg.herbHeight', type: 'number', label: '草本层均高', unit: 'cm', min: 0 },
    { id: 'veg.litterDepth', type: 'number', label: '凋落物厚度', unit: 'cm', min: 0 },
    { id: 'veg.phenology', type: 'select', label: '物候期', options: ['萌芽期', '展叶期', '开花期', '结果期', '落叶期'].map(v => opt(v)) },
  ],
});

groups.push({
  id: 'soil',
  title: '土壤调查',
  fields: [
    {
      id: 'soil.type', type: 'select', label: '土壤类型', required: true,
      options: ['棕壤', '褐土', '黑土', '红壤', '黄壤', '草甸土', '盐碱土', '风沙土'].map(v => opt(v)),
    },
    { id: 'soil.texture', type: 'select', label: '土壤质地', options: ['砂土', '壤土', '黏土', '砾质土'].map(v => opt(v)) },
    { id: 'soil.ph', type: 'number', label: 'pH 值', min: 0, max: 14 },
    { id: 'soil.organicMatter', type: 'number', label: '有机质含量', unit: 'g/kg', min: 0 },
    { id: 'soil.moisture', type: 'number', label: '土壤含水率', unit: '%', min: 0, max: 100 },
    { id: 'soil.depth', type: 'number', label: '土层厚度', unit: 'cm', min: 0 },
    { id: 'soil.salinized', type: 'boolean', label: '存在盐碱化' },
    { id: 'soil.salinity', type: 'number', label: '含盐量', unit: 'g/kg', min: 0 },
    { id: 'soil.erosion', type: 'select', label: '侵蚀程度', options: ['无', '轻度', '中度', '重度', '剧烈'].map(v => opt(v)) },
  ],
});

groups.push({
  id: 'disturb',
  title: '干扰与威胁',
  fields: [
    {
      id: 'disturb.type', type: 'select', label: '主要干扰类型',
      options: ['无', '放牧', '采伐', '旅游', '火灾', '病虫害', '工程建设'].map(v => opt(v)),
    },
    { id: 'disturb.grazingIntensity', type: 'select', label: '放牧强度', options: ['轻度', '中度', '重度'].map(v => opt(v)) },
    { id: 'disturb.stockingRate', type: 'number', label: '载畜量', unit: '羊单位/hm²', min: 0 },
    { id: 'disturb.grazingNote', type: 'textarea', label: '放牧情况备注(旧)' },
    { id: 'disturb.fireYear', type: 'number', label: '最近火险年份', min: 1900, max: 2100 },
    { id: 'disturb.note', type: 'textarea', label: '干扰情况说明' },
  ],
});

// 10 个样方 × 24 个字段 = 240 字段,把总量推到 300 左右
const quadratFields = [
  ['cover', 'number', '总盖度', '%'], ['bareCover', 'number', '裸地盖度', '%'],
  ['shrubCover', 'number', '灌木盖度', '%'], ['herbCover', 'number', '草本盖度', '%'],
  ['mossCover', 'number', '苔藓盖度', '%'], ['litterCover', 'number', '凋落物盖度', '%'],
  ['rockCover', 'number', '岩石裸露率', '%'], ['speciesCount', 'number', '物种数', '种'],
  ['avgHeight', 'number', '平均高度', 'cm'], ['maxHeight', 'number', '最大高度', 'cm'],
  ['dominantSpecies', 'text', '优势种', null], ['companionSpecies', 'text', '伴生种', null],
  ['biomass', 'number', '地上生物量', 'g/m²'], ['litterMass', 'number', '凋落物量', 'g/m²'],
  ['soilMoisture', 'number', '土壤含水率', '%'], ['soilTemp', 'number', '土壤温度', '℃'],
  ['lightIntensity', 'number', '光照强度', 'klx'], ['canopyOpenness', 'number', '林冠开度', '%'],
  ['slopePosition', 'select', '坡位', null], ['microtopography', 'select', '微地形', null],
  ['grazingTrace', 'boolean', '有放牧痕迹', null], ['trampling', 'select', '践踏程度', null],
  ['photoNo', 'text', '照片编号', null], ['remark', 'textarea', '备注', null],
];
for (let q = 1; q <= 10; q++) {
  groups.push({
    id: `q${q}`,
    title: `样方 ${q}`,
    collapsed: q > 1,
    fields: quadratFields.map(([key, type, label, unit]) => {
      const f = { id: `q${q}.${key}`, type, label };
      if (unit) f.unit = unit;
      if (type === 'number') f.min = 0;
      if (key.endsWith('Cover') || key === 'canopyOpenness' || key === 'soilMoisture') f.max = 100;
      if (key === 'slopePosition') f.options = ['坡顶', '上坡', '中坡', '下坡', '坡麓', '平地'].map(v => opt(v));
      if (key === 'microtopography') f.options = ['平坦', '凸起', '凹陷', '沟槽', '丘状'].map(v => opt(v));
      if (key === 'trampling') f.options = ['无', '轻', '中', '重'].map(v => opt(v));
      return f;
    }),
  });
}

groups.push({
  id: 'species',
  title: '物种清单',
  fields: [
    { id: 'species.list', type: 'species-list', label: '物种记录' },
    { id: 'species.totalCount', type: 'number', label: '清单物种总数', min: 0 },
  ],
});

const rules = [
  // 一级: 选乔木相关植被类型 -> 亮出乔木层字段
  { target: 'veg.hasTreeLayer', when: [{ field: 'veg.type', op: 'in', value: ['森林', '灌丛'] }] },
  // 二级: 存在乔木层 -> 亮出胸径/郁闭度/亚层数
  { target: 'veg.treeDbh', when: [{ field: 'veg.hasTreeLayer', op: 'eq', value: true }] },
  { target: 'veg.treeCanopy', when: [{ field: 'veg.hasTreeLayer', op: 'eq', value: true }] },
  { target: 'veg.treeSublayers', when: [{ field: 'veg.hasTreeLayer', op: 'eq', value: true }] },
  // 三级: 亚层数 > 1 -> 亮出亚层明细(串联三层联动)
  { target: 'veg.sublayerDetail', when: [{ field: 'veg.treeSublayers', op: 'gt', value: 1 }] },
  // 无植被 -> 隐藏物种清单与分层盖度字段
  { target: 'species.list', when: [{ field: 'veg.type', op: 'neq', value: '无植被' }] },
  { target: 'species.totalCount', when: [{ field: 'veg.type', op: 'neq', value: '无植被' }] },
  { target: 'veg.shrubCover', when: [{ field: 'veg.type', op: 'neq', value: '无植被' }] },
  { target: 'veg.herbCover', when: [{ field: 'veg.type', op: 'neq', value: '无植被' }] },
  // 盐碱化 -> 含盐量
  { target: 'soil.salinity', when: [{ field: 'soil.salinized', op: 'eq', value: true }] },
  // 放牧 -> 放牧强度 -> (重度)载畜量,又一条三层链
  { target: 'disturb.grazingIntensity', when: [{ field: 'disturb.type', op: 'eq', value: '放牧' }] },
  { target: 'disturb.stockingRate', when: [{ field: 'disturb.grazingIntensity', op: 'eq', value: '重度' }] },
  { target: 'disturb.grazingNote', when: [{ field: 'disturb.type', op: 'eq', value: '放牧' }] },
  { target: 'disturb.fireYear', when: [{ field: 'disturb.type', op: 'eq', value: '火灾' }] },
];

const validations = [
  {
    id: 'cover-sum', fields: ['q1.cover', 'q1.bareCover'],
    message: '样方1 总盖度 + 裸地盖度 不能超过 100%',
    expr: 'isEmpty(q1_cover) || isEmpty(q1_bareCover) || q1_cover + q1_bareCover <= 100',
  },
  {
    id: 'date-order', fields: ['basic.recordDate', 'basic.establishDate'],
    message: '记录日期不能早于样带建立日期',
    expr: 'isEmpty(basic_recordDate) || isEmpty(basic_establishDate) || basic_recordDate >= basic_establishDate',
  },
  {
    id: 'canopy-range', fields: ['veg.treeCanopy'],
    message: '郁闭度须在 0–100 之间',
    expr: 'isEmpty(veg_treeCanopy) || (veg_treeCanopy >= 0 && veg_treeCanopy <= 100)',
  },
  {
    id: 'herb-shrub-sum', fields: ['veg.shrubCover', 'veg.herbCover'],
    message: '灌木层盖度 + 草本层盖度 不能超过 100%',
    expr: 'isEmpty(veg_shrubCover) || isEmpty(veg_herbCover) || veg_shrubCover + veg_herbCover <= 100',
  },
];

const templateV1 = {
  id: 'transect-template',
  version: 1,
  title: '野外样带观测记录模板',
  groups, rules, validations,
};

/* ---------------- 模板 v2(升级演示) ----------------
 * - 删除字段: basic.weatherCode, disturb.grazingNote (旧草稿里的值变历史值)
 * - 新增必填: basic.gpsAccuracy, veg.invasiveSpecies
 * - 改标签: soil.ph 改名
 */
const clone = JSON.parse(JSON.stringify(templateV1));
clone.version = 2;
clone.title = '野外样带观测记录模板 v2';
const basicG = clone.groups.find(g => g.id === 'basic');
basicG.fields = basicG.fields.filter(f => f.id !== 'basic.weatherCode');
basicG.fields.splice(4, 0, { id: 'basic.gpsAccuracy', type: 'number', label: '定位精度', unit: 'm', required: true, min: 0 });
const vegG = clone.groups.find(g => g.id === 'veg');
vegG.fields.push({ id: 'veg.invasiveSpecies', type: 'text', label: '入侵物种记录', required: true, placeholder: '无则填“无”' });
const soilG = clone.groups.find(g => g.id === 'soil');
soilG.fields.find(f => f.id === 'soil.ph').label = '土壤 pH 值(电位法)';
const disturbG = clone.groups.find(g => g.id === 'disturb');
disturbG.fields = disturbG.fields.filter(f => f.id !== 'disturb.grazingNote');
clone.rules = clone.rules.filter(r => r.target !== 'disturb.grazingNote');

/* ---------------- 历史草稿(基于 v1) ---------------- */

const draftA = {
  templateId: 'transect-template',
  templateVersion: 1,
  savedAt: '2026-11-20T08:30:00.000Z',
  activeGroup: 'veg',
  collapsedGroups: ['q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10'],
  focus: { fieldId: 'veg.treeCanopy', selectionStart: 2, selectionEnd: 2 },
  scrollY: 640,
  values: {
    'basic.transectId': 'TR-2026-041',
    'basic.establishDate': '2026-05-01',
    'basic.recordDate': '2026-11-19',
    'basic.surveyor': '王磊',
    'basic.weatherCode': 'W-03(旧代码)',
    'basic.weather': '多云',
    'basic.temperature': 12,
    'basic.gpsLon': 101.23,
    'basic.gpsLat': 25.61,
    'basic.altitude': 2450,
    'veg.type': '森林',
    'veg.hasTreeLayer': true,
    'veg.treeDbh': 18.5,
    'veg.treeCanopy': 65,
    'veg.treeSublayers': 2,
    'veg.sublayerDetail': '上层云南松,下层栎类',
    'veg.shrubCover': 30,
    'veg.herbCover': 45,
    'soil.type': '棕壤',
    'soil.ph': 6.2,
    'disturb.type': '放牧',
    'disturb.grazingIntensity': '重度',
    'disturb.stockingRate': 4.5,
    'disturb.grazingNote': '沟谷附近有牛群活动(旧字段)',
    'q1.cover': 75,
    'q1.bareCover': 20,
    'q1.dominantSpecies': '云南松',
    'species.list': [
      { name: '云南松', cover: 40, abundance: '多', height: 1200 },
      { name: '高山栎', cover: 20, abundance: '中', height: 800 },
      { name: '野青茅', cover: 10, abundance: '少', height: 60 },
    ],
    'species.totalCount': 3,
  },
};

const draftB = {
  templateId: 'transect-template',
  templateVersion: 1,
  savedAt: '2026-11-25T14:05:00.000Z',
  activeGroup: 'q1',
  collapsedGroups: ['q3', 'q4', 'q5', 'q6', 'q7', 'q8', 'q9', 'q10'],
  focus: { fieldId: 'q1.cover', selectionStart: 1, selectionEnd: 1 },
  scrollY: 1200,
  values: {
    'basic.transectId': 'TR-2026-052',
    'basic.establishDate': '2026-06-10',
    'basic.recordDate': '2026-06-05',
    'basic.surveyor': '李雪',
    'veg.type': '草原',
    'veg.herbCover': 80,
    'soil.type': '黑土',
    'q1.cover': 88,
    'q1.bareCover': 25,
    'q1.speciesCount': 14,
    'species.list': Array.from({ length: 60 }, (_, i) => ({
      name: `物种${i + 1}号`, cover: Math.round(Math.random() * 30 * 10) / 10,
      abundance: ['多', '中', '少'][i % 3], height: 20 + (i % 40),
    })),
    'species.totalCount': 60,
  },
};

const write = (name, data) => writeFileSync(join(outDir, name), JSON.stringify(data, null, 2));
write('template-v1.json', templateV1);
write('template-v2.json', clone);
write('draft-old-a.json', draftA);
write('draft-old-b.json', draftB);

const count = g => g.reduce((n, gr) => n + gr.fields.length, 0);
console.log(`v1 字段数: ${count(templateV1.groups)}, v2 字段数: ${count(clone.groups)}`);
console.log('已生成 template-v1.json / template-v2.json / draft-old-a.json / draft-old-b.json');
