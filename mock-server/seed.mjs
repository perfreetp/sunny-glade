// 模拟接口服务的种子数据（零依赖，Node 原生 ESM）
// 所有金额单位：元；几何尺寸单位：毫米(mm)；时间为 ISO 字符串

export const SCHEMA_VERSION = 3;

export const GRADE_LABELS = {
  g1: '一年级', g2: '二年级', g3: '三年级', g4: '四年级', g5: '五年级', g6: '六年级',
  g7: '七年级', g8: '八年级', g9: '九年级', g10: '高一', g11: '高二', g12: '高三',
};

export const SUBJECT_LABELS = {
  general: '通用', chinese: '语文', math: '数学', english: '英语', physics: '物理',
  chemistry: '化学', biology: '生物', science: '科学', politics: '道德与法治',
  history: '历史', geography: '地理', tech: '通用技术', music: '音乐', art: '美术', pe: '体育',
};

export const CATEGORY_LABELS = {
  'desk-chair': '课桌椅',
  'lab-table': '实验台',
  podium: '讲台',
  locker: '储物柜',
};

export const schools = [
  { id: 'sch-syxx', name: '江城区第一小学', shortName: '区一小', type: '小学', stageMaxBackMm: 8000,
    address: '江城区文化路 12 号', contact: '陈桂兰', phone: '0662-8801001' },
  { id: 'sch-syex', name: '江城区第二实验小学', shortName: '区二小', type: '小学', stageMaxBackMm: 8000,
    address: '江城区实验路 8 号', contact: '黄志强', phone: '0662-8802002' },
  { id: 'sch-cz', name: '江城区实验初级中学', shortName: '区实验初中', type: '初中', stageMaxBackMm: 9000,
    address: '江城区学府路 66 号', contact: '吴启明', phone: '0662-8803003' },
  { id: 'sch-gz', name: '江城区高级中学', shortName: '区高中', type: '高中', stageMaxBackMm: 9000,
    address: '江城区育才大道 1 号', contact: '郑海燕', phone: '0662-8804004' },
  { id: 'sch-wz', name: '江城区职业中等专业学校', shortName: '区职专', type: '中职', stageMaxBackMm: 9000,
    address: '江城区工业路 19 号', contact: '马建国', phone: '0662-8805005' },
];

export const users = [
  { id: 'u-center', username: 'center', password: '123456', name: '周明远', role: 'center_admin',
    roleLabel: '区教育装备中心 · 采购审核员', org: '江城区教育装备中心', schoolId: null },
  { id: 'u-zwc1', username: 'zwc', password: '123456', name: '陈桂兰', role: 'school_general',
    roleLabel: '区一小 · 总务处主任', org: '江城区第一小学', schoolId: 'sch-syxx' },
  { id: 'u-jwc1', username: 'jwc', password: '123456', name: '林晓梅', role: 'school_academic',
    roleLabel: '区一小 · 教务处主任', org: '江城区第一小学', schoolId: 'sch-syxx' },
  { id: 'u-zwc2', username: 'zwc2', password: '123456', name: '黄志强', role: 'school_general',
    roleLabel: '区二小 · 总务处主任', org: '江城区第二实验小学', schoolId: 'sch-syex' },
];

export const suppliers = [
  { id: 's-qm', name: '永康市启明教具制造厂', region: '浙江·永康', contact: '钱厂长', phone: '0579-87001122',
    rating: 4.6, certifications: ['ISO9001', '环保E1', '质检报告'] },
  { id: 's-zc', name: '浙江育才教育装备有限公司', region: '浙江·杭州', contact: '孙经理', phone: '0571-88203344',
    rating: 4.8, certifications: ['ISO9001', 'ISO14001', 'CQC', '质检报告'] },
  { id: 's-bt', name: '广东博泰家具制造有限公司', region: '广东·佛山', contact: '梁经理', phone: '0757-28667788',
    rating: 4.3, certifications: ['ISO9001', '环保E1', '质检报告'] },
  { id: 's-hd', name: '山东宏达教学设备有限公司', region: '山东·临沂', contact: '孔经理', phone: '0539-8332211',
    rating: 4.5, certifications: ['ISO9001', '安全生产标准化', '质检报告'] },
  { id: 's-jx', name: '江苏金石实验设备有限公司', region: '江苏·泰州', contact: '周工', phone: '0523-8665544',
    rating: 4.7, certifications: ['ISO9001', 'ISO14001', '实验室装备认证'] },
  { id: 's-sh', name: '上海申光仪器仪表有限公司', region: '上海', contact: '吴经理', phone: '021-64889900',
    rating: 4.4, certifications: ['ISO9001', '计量许可', '质检报告'] },
];

// 报价快捷构造：[供应商id, 单价, 交货天数, 评分]
function off(productId, i, supplierId, price, leadDays, rating, note) {
  return { id: `o-${productId}-${i + 1}`, supplierId, supplierName: suppliers.find((s) => s.id === supplierId).name,
    price, leadDays, rating, note: note || '' };
}

// 教具目录：同一规格品下挂多家供应商报价（比价核心数据）
export const catalog = [
  // ---------------- 课桌椅 ----------------
  { id: 'dc-01', category: 'desk-chair', name: '小学升降课桌椅（低年级）', unit: '套',
    spec: '桌面 600×450mm；桌高 520–760mm 手摇/旋钮无级可调；E1 级环保板材 + 1.2mm 钢制钢架；圆角封边；椅面 360×320mm，椅高 340–420mm 可调',
    subjects: ['general'], grades: ['g1', 'g2', 'g3'],
    footprint: { w: 600, d: 450, seats: 1 },
    offers: [
      off('dc-01', 0, 's-qm', 178, 15, 4.6, '厂家直供，含安装'),
      off('dc-01', 1, 's-zc', 189, 10, 4.8, '含五年质保'),
      off('dc-01', 2, 's-bt', 168, 22, 4.3, '量大可再议'),
    ] },
  { id: 'dc-02', category: 'desk-chair', name: '小学升降课桌椅（高年级）', unit: '套',
    spec: '桌面 650×450mm；桌高 580–780mm 可调；E1 板材 + 钢制钢架；带笔槽与挂钩；椅面 400×340mm',
    subjects: ['general'], grades: ['g4', 'g5', 'g6'],
    footprint: { w: 650, d: 450, seats: 1 },
    offers: [
      off('dc-02', 0, 's-qm', 192, 15, 4.6, ''),
      off('dc-02', 1, 's-zc', 205, 10, 4.8, '含五年质保'),
      off('dc-02', 2, 's-hd', 185, 18, 4.5, '钢木加厚'),
    ] },
  { id: 'dc-03', category: 'desk-chair', name: '中学升降课桌椅', unit: '套',
    spec: '桌面 600×450mm；桌高 620–780mm 可调；环保多层实木桌面 + 2.0mm 钢管；椅座 420×360mm，承重 ≥150kg',
    subjects: ['general'], grades: ['g7', 'g8', 'g9', 'g10', 'g11', 'g12'],
    footprint: { w: 600, d: 450, seats: 1 },
    offers: [
      off('dc-03', 0, 's-zc', 228, 10, 4.8, '国标 GB/T 3976'),
      off('dc-03', 1, 's-qm', 215, 14, 4.6, '性价比款'),
      off('dc-03', 2, 's-hd', 208, 20, 4.5, '批量交货'),
    ] },
  { id: 'dc-04', category: 'desk-chair', name: '塑钢固定课桌椅（经济型）', unit: '套',
    spec: '桌面 600×400mm；固定高 760mm；PP 塑钢一体成型桌斗/椅面；钢架喷塑；适合职专/培训教室',
    subjects: ['general'], grades: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10', 'g11', 'g12'],
    footprint: { w: 600, d: 400, seats: 1 },
    offers: [
      off('dc-04', 0, 's-hd', 128, 12, 4.5, ''),
      off('dc-04', 1, 's-bt', 119, 18, 4.3, '不含安装'),
      off('dc-04', 2, 's-qm', 135, 16, 4.6, '含安装'),
    ] },
  { id: 'dc-05', category: 'desk-chair', name: '阶梯教室连排椅（带写字板）', unit: '位',
    spec: '单座宽 520mm；冷轧钢支架 + 阻燃丝绒座椅；折叠写字板；排距 850mm；适用于阶梯教室/报告厅',
    subjects: ['general'], grades: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10', 'g11', 'g12'],
    footprint: { w: 520, d: 780, seats: 1 },
    offers: [
      off('dc-05', 0, 's-bt', 360, 25, 4.3, '按位计价'),
      off('dc-05', 1, 's-zc', 398, 15, 4.8, '阻燃面料'),
      off('dc-05', 2, 's-hd', 345, 20, 4.5, ''),
    ] },

  // ---------------- 实验台 ----------------
  { id: 'lt-01', category: 'lab-table', name: '物理学生实验台（钢木）', unit: '台',
    spec: '1200×600×780mm；12.7mm 实芯理化板台面；钢木框架；每台 4 座（两侧各 2）；带电源盒与走线槽',
    subjects: ['physics'], grades: ['g7', 'g8', 'g9', 'g10', 'g11', 'g12'],
    footprint: { w: 1200, d: 600, seats: 4 },
    offers: [
      off('lt-01', 0, 's-jx', 1580, 18, 4.7, '含电源模块'),
      off('lt-01', 1, 's-hd', 1450, 20, 4.5, '基础款'),
      off('lt-01', 2, 's-zc', 1680, 12, 4.8, '含安装调试'),
    ] },
  { id: 'lt-02', category: 'lab-table', name: '化学学生实验台（带水盆龙头）', unit: '台',
    spec: '1200×600×800mm；耐酸碱实芯理化板；PP 水槽 + 铜质三联龙头；台下试剂柜；每台 4 座',
    subjects: ['chemistry'], grades: ['g9', 'g10', 'g11', 'g12'],
    footprint: { w: 1200, d: 600, seats: 4 },
    offers: [
      off('lt-02', 0, 's-jx', 1980, 20, 4.7, '含水路安装'),
      off('lt-02', 1, 's-sh', 2150, 15, 4.4, '仪器配套'),
      off('lt-02', 2, 's-hd', 1850, 22, 4.5, ''),
    ] },
  { id: 'lt-03', category: 'lab-table', name: '生物学生实验台', unit: '台',
    spec: '1200×600×780mm；耐腐三聚氰胺台面 + 不锈钢包边；带显微镜位与电源；每台 4 座',
    subjects: ['biology'], grades: ['g7', 'g8', 'g9', 'g10', 'g11', 'g12'],
    footprint: { w: 1200, d: 600, seats: 4 },
    offers: [
      off('lt-03', 0, 's-jx', 1490, 18, 4.7, ''),
      off('lt-03', 1, 's-hd', 1380, 20, 4.5, ''),
      off('lt-03', 2, 's-zc', 1590, 12, 4.8, ''),
    ] },
  { id: 'lt-04', category: 'lab-table', name: '教师演示实验台', unit: '台',
    spec: '2400×700×850mm；理化板台面；中央电源控制屏（交流/直流/低压）；带水槽与试剂架；钢木结构',
    subjects: ['physics', 'chemistry', 'biology', 'science'], grades: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10', 'g11', 'g12'],
    footprint: { w: 2400, d: 700, seats: 0 },
    offers: [
      off('lt-04', 0, 's-jx', 3850, 22, 4.7, '含控制屏'),
      off('lt-04', 1, 's-sh', 4100, 16, 4.4, '含调试'),
      off('lt-04', 2, 's-hd', 3600, 25, 4.5, '标准配置'),
    ] },
  { id: 'lt-05', category: 'lab-table', name: '通用技术操作台（木工/金工）', unit: '台',
    spec: '1600×800×800mm；50mm 实木台面；钢制框架带工具柜与台虎钳安装位；每台 6 座',
    subjects: ['tech'], grades: ['g7', 'g8', 'g9', 'g10', 'g11', 'g12'],
    footprint: { w: 1600, d: 800, seats: 6 },
    offers: [
      off('lt-05', 0, 's-hd', 2680, 22, 4.5, '含台虎钳'),
      off('lt-05', 1, 's-jx', 2890, 18, 4.7, ''),
      off('lt-05', 2, 's-zc', 3100, 14, 4.8, '含工具柜'),
    ] },
  { id: 'lt-06', category: 'lab-table', name: '小学科学实验桌（圆角）', unit: '桌',
    spec: '1200×600×700mm；圆角防撞设计；防火板台面；钢架；每桌 4 人；配套可叠放实验凳',
    subjects: ['science'], grades: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'],
    footprint: { w: 1200, d: 600, seats: 4 },
    offers: [
      off('lt-06', 0, 's-qm', 980, 15, 4.6, '圆角款'),
      off('lt-06', 1, 's-zc', 1080, 10, 4.8, '含实验凳'),
      off('lt-06', 2, 's-bt', 920, 20, 4.3, ''),
    ] },

  // ---------------- 讲台 ----------------
  { id: 'pd-01', category: 'podium', name: '多媒体钢制讲台（中控）', unit: '张',
    spec: '1200×700×900mm；冷轧钢柜体；内置中控、实物展台位、走线槽；桌面翻盖显示器位；带锁',
    subjects: ['general'], grades: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10', 'g11', 'g12'],
    footprint: { w: 1200, d: 700, seats: 0 },
    offers: [
      off('pd-01', 0, 's-zc', 2580, 12, 4.8, '含中控布线'),
      off('pd-01', 1, 's-qm', 2380, 16, 4.6, ''),
      off('pd-01', 2, 's-bt', 2250, 20, 4.3, '基础中控'),
    ] },
  { id: 'pd-02', category: 'podium', name: '实木教师讲台', unit: '张',
    spec: '1000×600×800mm；E1 实木多层板；斜面台面 + 抽屉 + 柜门；胡桃色',
    subjects: ['general'], grades: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10', 'g11', 'g12'],
    footprint: { w: 1000, d: 600, seats: 0 },
    offers: [
      off('pd-02', 0, 's-bt', 960, 18, 4.3, ''),
      off('pd-02', 1, 's-qm', 860, 15, 4.6, '厂家直发'),
      off('pd-02', 2, 's-zc', 1080, 10, 4.8, '环保油漆'),
    ] },
  { id: 'pd-03', category: 'podium', name: '升降移动演讲台', unit: '张',
    spec: '650×550mm 台面；高度 900–1200mm 气动升降；带万向轮与刹车；可放笔记本与话筒',
    subjects: ['general'], grades: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10', 'g11', 'g12'],
    footprint: { w: 650, d: 550, seats: 0 },
    offers: [
      off('pd-03', 0, 's-zc', 1450, 12, 4.8, ''),
      off('pd-03', 1, 's-qm', 1280, 15, 4.6, ''),
    ] },

  // ---------------- 储物柜 ----------------
  { id: 'lk-01', category: 'locker', name: '学生书包柜（24门）', unit: '组',
    spec: '900×400×1800mm；0.6mm 冷轧钢；24 门独立带锁；透气孔；彩色门可选；靠墙固定',
    subjects: ['general'], grades: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'],
    footprint: { w: 900, d: 400, seats: 0 },
    offers: [
      off('lk-01', 0, 's-hd', 1680, 18, 4.5, '含锁具'),
      off('lk-01', 1, 's-qm', 1580, 16, 4.6, ''),
      off('lk-01', 2, 's-zc', 1820, 12, 4.8, '加厚 0.8mm'),
    ] },
  { id: 'lk-02', category: 'locker', name: '钢制储物柜（12门）', unit: '组',
    spec: '900×500×1850mm；0.7mm 冷轧钢；12 门带锁；分层隔板；适用于教室/办公室',
    subjects: ['general'], grades: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10', 'g11', 'g12'],
    footprint: { w: 900, d: 500, seats: 0 },
    offers: [
      off('lk-02', 0, 's-hd', 1180, 15, 4.5, ''),
      off('lk-02', 1, 's-bt', 1090, 20, 4.3, ''),
      off('lk-02', 2, 's-zc', 1280, 10, 4.8, ''),
    ] },
  { id: 'lk-03', category: 'locker', name: '实验仪器柜（玻璃门）', unit: '组',
    spec: '1000×500×2000mm；钢制框架 + 玻璃对开门；可调层板 5 层；带锁；防尘',
    subjects: ['physics', 'chemistry', 'biology', 'science'], grades: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10', 'g11', 'g12'],
    footprint: { w: 1000, d: 500, seats: 0 },
    offers: [
      off('lk-03', 0, 's-jx', 1720, 20, 4.7, ''),
      off('lk-03', 1, 's-hd', 1560, 22, 4.5, ''),
      off('lk-03', 2, 's-sh', 1880, 16, 4.4, ''),
    ] },
  { id: 'lk-04', category: 'locker', name: '教师储物柜（带锁）', unit: '组',
    spec: '1200×450×2000mm；0.7mm 钢板；上部文件柜 + 下部挂衣区；三门带锁',
    subjects: ['general'], grades: ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8', 'g9', 'g10', 'g11', 'g12'],
    footprint: { w: 1200, d: 450, seats: 0 },
    offers: [
      off('lk-04', 0, 's-zc', 1450, 12, 4.8, ''),
      off('lk-04', 1, 's-hd', 1320, 18, 4.5, ''),
    ] },
];

// 每所学校的教室平面（门位于下墙）
export const roomsBySchool = {
  'sch-syxx': [
    { id: 'r-101', name: '一(1)班教室', kind: '普通教室', widthMm: 8400, depthMm: 7200, capacity: 45,
      doors: [{ id: 'd1', x: 0, y: 6300, w: 900, wall: 'bottom' }] },
    { id: 'r-102', name: '三(2)班教室', kind: '普通教室', widthMm: 9000, depthMm: 7200, capacity: 48,
      doors: [{ id: 'd1', x: 8100, y: 6300, w: 900, wall: 'bottom' }] },
    { id: 'r-201', name: '科学实验室', kind: '实验室', widthMm: 9600, depthMm: 7800, capacity: 48,
      doors: [{ id: 'd1', x: 0, y: 6900, w: 1000, wall: 'bottom' }, { id: 'd2', x: 8600, y: 6900, w: 1000, wall: 'bottom' }] },
    { id: 'r-301', name: '阶梯教室', kind: '阶梯教室', widthMm: 12000, depthMm: 9000, capacity: 120,
      doors: [{ id: 'd1', x: 0, y: 8100, w: 1200, wall: 'bottom' }, { id: 'd2', x: 10800, y: 8100, w: 1200, wall: 'bottom' }] },
  ],
  'sch-syex': [
    { id: 'r-101', name: '二(3)班教室', kind: '普通教室', widthMm: 8400, depthMm: 7200, capacity: 45,
      doors: [{ id: 'd1', x: 0, y: 6300, w: 900, wall: 'bottom' }] },
    { id: 'r-202', name: '美术教室', kind: '功能室', widthMm: 9000, depthMm: 7500, capacity: 40,
      doors: [{ id: 'd1', x: 8100, y: 6600, w: 900, wall: 'bottom' }] },
  ],
  'sch-cz': [
    { id: 'r-101', name: '七(1)班教室', kind: '普通教室', widthMm: 9000, depthMm: 7200, capacity: 50,
      doors: [{ id: 'd1', x: 0, y: 6300, w: 900, wall: 'bottom' }] },
    { id: 'r-301', name: '化学实验室', kind: '实验室', widthMm: 9600, depthMm: 7800, capacity: 48,
      doors: [{ id: 'd1', x: 0, y: 6900, w: 1000, wall: 'bottom' }, { id: 'd2', x: 8600, y: 6900, w: 1000, wall: 'bottom' }] },
    { id: 'r-302', name: '物理实验室', kind: '实验室', widthMm: 9600, depthMm: 7800, capacity: 48,
      doors: [{ id: 'd1', x: 0, y: 6900, w: 1000, wall: 'bottom' }] },
  ],
  'sch-gz': [
    { id: 'r-101', name: '高一(1)班教室', kind: '普通教室', widthMm: 9000, depthMm: 7200, capacity: 50,
      doors: [{ id: 'd1', x: 0, y: 6300, w: 900, wall: 'bottom' }] },
    { id: 'r-401', name: '理化实验室', kind: '实验室', widthMm: 10200, depthMm: 8000, capacity: 56,
      doors: [{ id: 'd1', x: 0, y: 7100, w: 1000, wall: 'bottom' }, { id: 'd2', x: 9200, y: 7100, w: 1000, wall: 'bottom' }] },
  ],
  'sch-wz': [
    { id: 'r-101', name: '数控一班教室', kind: '普通教室', widthMm: 9000, depthMm: 7200, capacity: 45,
      doors: [{ id: 'd1', x: 8100, y: 6300, w: 900, wall: 'bottom' }] },
    { id: 'r-201', name: '通用技术工坊', kind: '工坊', widthMm: 12000, depthMm: 9000, capacity: 40,
      doors: [{ id: 'd1', x: 0, y: 8100, w: 1200, wall: 'bottom' }] },
  ],
};

function iso(base, day, hour, minute = 0) {
  return new Date(Date.UTC(2026, 8, day, hour - 8, minute)).toISOString(); // 北京时间 -> ISO
}

// 构造批次明细行
let itemSeq = 0;
function bi(batchId, productId, offerIdx, qty, user, day, hour) {
  const p = catalog.find((c) => c.id === productId);
  const o = p.offers[offerIdx];
  itemSeq += 1;
  return {
    id: `bi-${batchId.slice(-2)}-${String(itemSeq).padStart(3, '0')}`,
    batchId, productId, productName: p.name, category: p.category, unit: p.unit,
    spec: p.spec, footprint: p.footprint,
    offerId: o.id, supplierId: o.supplierId, supplierName: o.supplierName,
    unitPrice: o.price, qty, subtotal: o.price * qty,
    addedBy: user.name, addedById: user.id, addedAt: iso('2026-09', day, hour),
  };
}

function log(batchId, day, hour, user, action, detail, extra = {}) {
  return { id: `log-${batchId.slice(-2)}-${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`,
    batchId, time: iso('2026-09', day, hour), userId: user.id, userName: user.name,
    role: user.role, action, detail, ...extra };
}

const center = users[0];
const zwc1 = users[1];
const jwc1 = users[2];
const zwc2 = users[3];

export function buildSeed() {
  itemSeq = 0;
  const batches = [
    { id: 'bat-01', schoolId: 'sch-syxx', name: '2026年秋季学期教具集中采购（第一批）',
      status: 'draft', budgetTotal: 420000, current: true,
      createdAt: iso('2026-09', 1, 9), createdBy: zwc1.name, note: '' },
    { id: 'bat-02', schoolId: 'sch-syex', name: '2026年秋季学期教具集中采购（第一批）',
      status: 'submitted', budgetTotal: 260000, current: true,
      createdAt: iso('2026-09', 5, 10), createdBy: zwc2.name,
      submittedAt: iso('2026-09', 15, 14), submitNote: '新学期开学装备补充，含科学/化学实验室改造需求，请审核。' },
    { id: 'bat-03', schoolId: 'sch-cz', name: '2026年秋季学期实验台与课桌椅采购',
      status: 'rejected', budgetTotal: 350000, current: true,
      createdAt: iso('2026-09', 3, 11), createdBy: users[4]?.name || '吴启明',
      submittedAt: iso('2026-09', 12, 16), submitNote: '物理、化学实验室批量更新。',
      rejectedAt: iso('2026-09', 18, 10), rejectReason: '化学实验台报价缺少省级质检报告与水路安装方案，且 lt-02 所选供应商交期 22 天无法满足 10 月 10 日前到位要求，请补充资质并重新比价后提交。' },
    { id: 'bat-04', schoolId: 'sch-gz', name: '2026年高一年级教具配齐采购',
      status: 'approved', budgetTotal: 500000, current: true,
      createdAt: iso('2026-08', 20, 9), createdBy: '郑海燕',
      submittedAt: iso('2026-08', 28, 15), submitNote: '高一 12 个班 + 理化实验室配齐。',
      approvedAt: iso('2026-09', 2, 10), approveNote: '同意采购，按中标供应商合同执行。' },
    { id: 'bat-05', schoolId: 'sch-wz', name: '2026年通用技术工坊设备采购',
      status: 'draft', budgetTotal: 180000, current: true,
      createdAt: iso('2026-09', 20, 15), createdBy: '马建国', note: '' },
  ];

  const items = [
    // bat-01 区一小（演示主批次，草稿态，预算充裕）
    bi('bat-01', 'dc-01', 0, 90, jwc1, 2, 10),
    bi('bat-01', 'dc-02', 0, 90, jwc1, 2, 10),
    bi('bat-01', 'dc-03', 1, 40, zwc1, 3, 9),
    bi('bat-01', 'pd-02', 1, 4, zwc1, 3, 9),
    bi('bat-01', 'pd-01', 1, 2, zwc1, 4, 14),
    bi('bat-01', 'lk-01', 1, 6, zwc1, 4, 14),
    bi('bat-01', 'lt-06', 0, 12, jwc1, 5, 11),
    bi('bat-01', 'lt-04', 2, 2, jwc1, 5, 11),
    // bat-02 区二小（已提交待审）
    bi('bat-02', 'dc-03', 1, 100, zwc2, 6, 10),
    bi('bat-02', 'lt-02', 2, 10, zwc2, 7, 10),
    bi('bat-02', 'lk-02', 0, 8, zwc2, 8, 15),
    bi('bat-02', 'pd-01', 1, 3, zwc2, 8, 15),
    // bat-03 区实验初中（被退回）
    bi('bat-03', 'lt-01', 1, 16, '吴启明', 9, 10),
    bi('bat-03', 'lt-02', 2, 12, '吴启明', 9, 10),
    bi('bat-03', 'dc-03', 2, 120, '吴启明', 10, 14),
    bi('bat-03', 'lt-04', 2, 3, '吴启明', 10, 14),
    // bat-04 区高中（已审核通过）
    bi('bat-04', 'dc-03', 0, 200, '郑海燕', 21, 10),
    bi('bat-04', 'lt-01', 1, 20, '郑海燕', 22, 10),
    bi('bat-04', 'lt-02', 2, 20, '郑海燕', 22, 10),
    bi('bat-04', 'pd-01', 1, 6, '郑海燕', 23, 9),
    bi('bat-04', 'lk-02', 0, 20, '郑海燕', 23, 9),
    // bat-05 区职专（草稿）
    bi('bat-05', 'lt-05', 0, 8, '马建国', 21, 10),
    bi('bat-05', 'dc-04', 0, 60, '马建国', 21, 10),
    bi('bat-05', 'lk-04', 1, 6, '马建国', 22, 11),
  ];

  const logs = [
    log('bat-01', 1, 9, zwc1, 'batch_created', '创建采购批次，预算 420,000 元'),
    log('bat-01', 2, 10, jwc1, 'item_added', '教务处按年级筛选并加入 dc-01 小学升降课桌椅 90 套（启明教具，178 元/套）'),
    log('bat-01', 2, 10, jwc1, 'item_added', '加入 dc-02 小学高年级课桌椅 90 套（192 元/套）'),
    log('bat-01', 3, 9, zwc1, 'item_added', '加入 dc-03 中学升降课桌椅 40 套（育才装备，228 元/套）'),
    log('bat-01', 4, 14, zwc1, 'item_added', '加入讲台、书包柜等总务配套教具'),
    log('bat-01', 5, 11, jwc1, 'item_added', '加入科学实验桌 12 桌、教师演示台 2 台'),
    log('bat-02', 5, 10, zwc2, 'batch_created', '创建采购批次，预算 260,000 元'),
    log('bat-02', 6, 10, zwc2, 'item_added', '加入中学课桌椅 100 套'),
    log('bat-02', 15, 14, zwc2, 'submitted', '总务处提交采购单至区教育装备中心审核', { note: '新学期开学装备补充，含科学/化学实验室改造需求，请审核。' }),
    log('bat-03', 3, 11, { ...users[3], id: 'u-zwc-cz', name: '吴启明', role: 'school_general' }, 'batch_created', '创建采购批次，预算 350,000 元'),
    log('bat-03', 12, 16, { ...users[3], id: 'u-zwc-cz', name: '吴启明', role: 'school_general' }, 'submitted', '提交采购单审核', { note: '物理、化学实验室批量更新。' }),
    log('bat-03', 18, 10, center, 'rejected', '装备中心审核退回：资质与交期不满足要求', { reason: batches[2].rejectReason }),
    log('bat-04', 20, 9, { ...users[3], id: 'u-zwc-gz', name: '郑海燕', role: 'school_general' }, 'batch_created', '创建采购批次，预算 500,000 元'),
    log('bat-04', 28, 15, { ...users[3], id: 'u-zwc-gz', name: '郑海燕', role: 'school_general' }, 'submitted', '提交采购单审核', { note: '高一 12 个班 + 理化实验室配齐。' }),
    log('bat-04', 2, 10, center, 'approved', '装备中心审核通过', { note: '同意采购，按中标供应商合同执行。' }),
    log('bat-05', 20, 15, { ...users[3], id: 'u-zwc-wz', name: '马建国', role: 'school_general' }, 'batch_created', '创建采购批次，预算 180,000 元'),
    log('bat-05', 21, 10, { ...users[3], id: 'u-zwc-wz', name: '马建国', role: 'school_general' }, 'item_added', '加入通用技术操作台 8 台'),
  ];

  // ---- bat-01 / sch-syxx / r-101 的种子布局：刻意保留一处不合规（中央通道 420mm、前排距黑板 1900mm）----
  const F = { 'dc-01': catalog[0].footprint, 'pd-02': catalog[11].footprint, 'lk-01': catalog[14].footprint };
  const inst = (uid, batchItemId, productId, x, y, rotated = false) => ({
    uid, batchItemId, productId, x, y, rotated,
  });
  const r101 = {
    roomId: 'r-101',
    instances: [
      // 6 列 × 6 行课桌椅（dc-01，桌面 600×450）；中央通道额外留 300 -> 净宽 420（不合规）
      ...(() => {
        const arr = [];
        const xs = [1950, 2670, 3390, 4410, 5130, 5850];
        const ys = [1900, 2750, 3600, 4450, 5300, 6150];
        let n = 0;
        for (const y of ys) for (const x of xs) {
          n += 1;
          arr.push(inst(`li-seed-${n}`, 'bi-01-001', 'dc-01', x, y));
        }
        return arr;
      })(),
      inst('li-seed-podium', 'bi-01-004', 'pd-02', 3700, 200),   // 实木讲台，位于黑板前
      inst('li-seed-locker-1', 'bi-01-006', 'lk-01', 1200, 6760), // 书包柜靠后墙
      inst('li-seed-locker-2', 'bi-01-006', 'lk-01', 2200, 6760),
    ],
  };
  const r201 = {
    roomId: 'r-201',
    instances: [
      inst('li-seed-lab-1', 'bi-01-007', 'lt-06', 1200, 2600),
      inst('li-seed-lab-2', 'bi-01-007', 'lt-06', 3600, 2600),
      inst('li-seed-lab-3', 'bi-01-007', 'lt-06', 6000, 2600),
      inst('li-seed-demo', 'bi-01-008', 'lt-04', 3600, 300),
    ],
  };
  const layouts = [
    { batchId: 'bat-01', updatedAt: iso('2026-09', 6, 16), rooms: [r101, r201] },
  ];

  return {
    schemaVersion: SCHEMA_VERSION,
    schools, users, suppliers, catalog, roomsBySchool,
    batches, items, logs, layouts,
    clientLogs: [],
  };
}
