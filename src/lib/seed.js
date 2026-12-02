/**
 * seed.js —— 首次打开时的示例节目单。
 * 所有 id 固定，保证两个页签 / 刷新后种子结构一致；
 * 只在 meta.seeded 未置位时由 collab.ensureSeed() 调用一次。
 *
 * 注意 Yjs 类型必须在事务内、先挂到文档上再做嵌套变更：
 * 这里每个节目 Map 先 programs.set(id, p) 完成挂载，
 * 然后再 set 标量与 cast/props 子数组并 push 子项。
 */
import * as Y from 'yjs'
import { doc, meta, order, programs, annotations, LOCAL_ORIGIN } from './collab.js'

const T0 = Date.parse('2026-12-01T10:00:00Z') // 种子时间基准
const SM_NAME = '监督·沈台'
const SM_COLOR = '#e11d48'

/* ----------------------------- 节目规格 ----------------------------- */

const LIVE_SPECS = [
  {
    id: 'p-open',
    title: '开场致辞与主持人串场',
    duration: 6,
    entrance: '主持人 18:50 到侧台候场；无线话筒 ×2（主+备），提前 15 分钟试音。',
    exit: '致辞结束后主持人从上场门（右侧）退场，话筒交还音控台。',
    cast: [
      { id: 'c-open-1', name: '林晓', role: '主持人' },
      { id: 'c-open-2', name: '陈默', role: '主持人（备用）' }
    ],
    props: [
      { id: 'pr-open-1', name: '无线手持话筒', qty: 2, note: '主+备，含备用电池' },
      { id: 'pr-open-2', name: '主持人手卡', qty: 2, note: '印流程简表' }
    ],
    createdAt: T0 + 1000
  },
  {
    id: 'p-star-a',
    title: '《星尘回响》原创音乐演出',
    duration: 11,
    entrance: '「回声社」乐队 18:55 侧台集合；吉他、键盘先上台，调音 5 分钟。',
    exit: '演出结束从左场撤乐器，道具组 2 分钟内清场，衔接下一个节目。',
    cast: [
      { id: 'c-sa-1', name: '沈野', role: '主唱 / 吉他' },
      { id: 'c-sa-2', name: '苏岚', role: '键盘' },
      { id: 'c-sa-3', name: '阿 K', role: '鼓' },
      { id: 'c-sa-4', name: '小七', role: '贝斯' }
    ],
    props: [
      { id: 'pr-sa-1', name: '电吉他', qty: 1, note: '乐队自带' },
      { id: 'pr-sa-2', name: '合成器键盘', qty: 1, note: '需接电源与DI' },
      { id: 'pr-sa-3', name: '架子鼓', qty: 1, note: '含镲片' },
      { id: 'pr-sa-4', name: '谱架', qty: 2, note: '' },
      { id: 'pr-sa-5', name: '反听音箱', qty: 2, note: '' }
    ],
    createdAt: T0 + 2000
  },
  {
    id: 'p-read',
    title: '同人社团剧本朗读：《书架尽头》',
    duration: 12,
    entrance: '声优组 4 人持剧本在上场门后侧候场；需立式话筒 3 支，开演前对词一次。',
    exit: '朗读结束鞠躬后从右侧退场，剧本交道具组回收。',
    cast: [
      { id: 'c-rd-1', name: '周舟', role: '旁白' },
      { id: 'c-rd-2', name: '白屿', role: '角色 · 林' },
      { id: 'c-rd-3', name: '江离', role: '角色 · 馆长' },
      { id: 'c-rd-4', name: '麦冬', role: '角色 · 少女' }
    ],
    props: [
      { id: 'pr-rd-1', name: '立式话筒', qty: 3, note: '' },
      { id: 'pr-rd-2', name: '话筒架', qty: 3, note: '' },
      { id: 'pr-rd-3', name: '剧本夹', qty: 4, note: '' },
      { id: 'pr-rd-4', name: '小凳', qty: 2, note: '' }
    ],
    createdAt: T0 + 3000
  },
  {
    // 与 p-star-a 标题完全相同 —— 演示“重名允许但提示”
    id: 'p-star-b',
    title: '《星尘回响》原创音乐演出',
    duration: 10,
    entrance: '「星轨工坊」乐团接档；与上场乐队共用设备，务必先核对跳线与话筒编号。',
    exit: '结束后设备统一由音控组回收，为闭幕大合唱留出站位时间。',
    cast: [
      { id: 'c-sb-1', name: '陆遥', role: '主唱' },
      { id: 'c-sb-2', name: '何笙', role: '小提琴' },
      { id: 'c-sb-3', name: '唐塘', role: '键盘' },
      { id: 'c-sb-4', name: '赵北', role: '卡洪鼓' }
    ],
    props: [
      { id: 'pr-sb-1', name: '人声话筒', qty: 2, note: '' },
      { id: 'pr-sb-2', name: '小提琴', qty: 1, note: '社团自带' },
      { id: 'pr-sb-3', name: '便携键盘', qty: 1, note: '' },
      { id: 'pr-sb-4', name: '卡洪鼓', qty: 1, note: '' }
    ],
    createdAt: T0 + 4000
  },
  {
    id: 'p-dance',
    title: '东方 Project 同人舞蹈串烧',
    duration: 9,
    entrance: '舞蹈组 8 人 19:20 后台换装好，按出场队形在右场幕后排位；第 3 首换场仅 20 秒。',
    exit: '末段造型定格后随音乐从左场快速退场；舞蹈扇 8 把当场清点。',
    cast: [
      { id: 'c-dn-1', name: '萤', role: 'Center' },
      { id: 'c-dn-2', name: '灯里', role: '舞' },
      { id: 'c-dn-3', name: '千绪', role: '舞' },
      { id: 'c-dn-4', name: 'Momo', role: '舞' },
      { id: 'c-dn-5', name: '阿绫', role: '舞' },
      { id: 'c-dn-6', name: '小椿', role: '舞' },
      { id: 'c-dn-7', name: 'Rin', role: '舞' },
      { id: 'c-dn-8', name: '柚', role: '舞' }
    ],
    props: [
      { id: 'pr-dn-1', name: '舞蹈扇', qty: 8, note: '' },
      { id: 'pr-dn-2', name: '荧光棒', qty: 20, note: '台下互动分发' },
      { id: 'pr-dn-3', name: '站位地贴', qty: 1, note: '编号 1-8' }
    ],
    createdAt: T0 + 5000
  },
  {
    id: 'p-cos',
    title: 'Cosplay 社团走秀',
    duration: 14,
    entrance: '12 位 coser 按编号在后台通道排队；背景屏同步播放角色名条，注意与音控对节拍。',
    exit: '走秀结束在舞台中央合影 30 秒，按编号从右场有序退场。',
    cast: [
      { id: 'c-cos-1', name: '夜绯', role: '《苍蓝航路》舰长' },
      { id: 'c-cos-2', name: '白鹿', role: '《雾都侦探》' },
      { id: 'c-cos-3', name: 'Kuro', role: '《机关人偶》' },
      { id: 'c-cos-4', name: '南星', role: '《花与剑》' },
      { id: 'c-cos-5', name: '糖霜', role: '《甜点王国》' },
      { id: 'c-cos-6', name: '铁舟', role: '《机甲纪元》' }
    ],
    props: [
      { id: 'pr-cos-1', name: '走秀地贴编号', qty: 12, note: '' },
      { id: 'pr-cos-2', name: '背景屏素材', qty: 1, note: 'U盘 + 云端备份' },
      { id: 'pr-cos-3', name: '追光', qty: 2, note: '' }
    ],
    createdAt: T0 + 6000
  },
  {
    id: 'p-draw',
    title: '画师现场速绘 + 抽奖',
    duration: 13,
    entrance: '画师 2 名提前把画架、纸笔摆到舞台左侧；抽奖箱由志愿者在环节开始前递上台。',
    exit: '速绘作品当场赠送；抽奖奖品 3 份由主持人口播发放，注意留足颁奖时间。',
    cast: [
      { id: 'c-dr-1', name: '墨白', role: '驻场画师' },
      { id: 'c-dr-2', name: '青禾', role: '驻场画师' },
      { id: 'c-dr-3', name: '林晓', role: '主持人' }
    ],
    props: [
      { id: 'pr-dr-1', name: '画架', qty: 2, note: '' },
      { id: 'pr-dr-2', name: '速写板 + 马克笔套装', qty: 2, note: '' },
      { id: 'pr-dr-3', name: '抽奖箱', qty: 1, note: '' },
      { id: 'pr-dr-4', name: '抽奖奖品', qty: 3, note: '' },
      { id: 'pr-dr-5', name: '无线话筒', qty: 2, note: '' }
    ],
    conflict: true,
    conflictNote: '速绘需要安静，紧接其后的配音秀试音可能串音；请音控在本环节压低相邻通道音量。',
    conflictByName: SM_NAME,
    conflictByColor: SM_COLOR,
    createdAt: T0 + 7000
  },
  {
    id: 'p-voice',
    title: '声优互动配音秀',
    duration: 15,
    entrance: '配音组 5 人带 3 段备选片段上台；现场抽观众配音，需无线麦 4 支并提前配对。',
    exit: '互动结束把备用脚本交回音控台，感谢观众后集体退场。',
    cast: [
      { id: 'c-vo-1', name: '江离', role: '配音指导' },
      { id: 'c-vo-2', name: '白屿', role: '声优' },
      { id: 'c-vo-3', name: '麦冬', role: '声优' },
      { id: 'c-vo-4', name: '阿树', role: '声优' },
      { id: 'c-vo-5', name: '糖糖', role: '声优' }
    ],
    props: [
      { id: 'pr-vo-1', name: '无线话筒', qty: 4, note: '' },
      { id: 'pr-vo-2', name: '配音脚本卡', qty: 5, note: '' },
      { id: 'pr-vo-3', name: '投影片段', qty: 3, note: '按时长排序' },
      { id: 'pr-vo-4', name: '计时铃', qty: 1, note: '' }
    ],
    createdAt: T0 + 8000
  },
  {
    id: 'p-finale',
    title: '闭幕大合唱《谢谢来到这里》',
    duration: 12,
    entrance: '全体参演代表约 30 人分两排站位，合唱团 6 人领唱；追光起、伴奏进。',
    exit: '合唱结束全体谢幕，主持人致闭幕词；灯光渐亮后按区有序退场。',
    cast: [
      { id: 'c-fn-1', name: '林晓', role: '领唱 / 主持' },
      { id: 'c-fn-2', name: '苏岚', role: '领唱' },
      { id: 'c-fn-3', name: '沈野', role: '领唱' },
      { id: 'c-fn-4', name: '墨白', role: '领唱' },
      { id: 'c-fn-5', name: '江离', role: '领唱' },
      { id: 'c-fn-6', name: '萤', role: '领唱' }
    ],
    props: [
      { id: 'pr-fn-1', name: '立式话筒', qty: 6, note: '' },
      { id: 'pr-fn-2', name: '二层合唱台', qty: 1, note: '' },
      { id: 'pr-fn-3', name: '追光', qty: 4, note: '' },
      { id: 'pr-fn-4', name: '彩带礼炮', qty: 8, note: '需确认消防许可' }
    ],
    createdAt: T0 + 9000
  }
]

// 已删除节目（墓碑保留在 programs 中，但不在 order 里）——
// 它名下的批注因此成为“悬挂批注”，用于演示该状态。
const GONE_SPEC = {
  id: 'p-gone-midnight',
  title: '《午夜姬》群舞',
  duration: 8,
  entrance: '（节目已撤下）',
  exit: '（节目已撤下）',
  cast: [{ id: 'c-gone-1', name: '（原舞蹈组）', role: '群舞' }],
  props: [{ id: 'pr-gone-1', name: '干冰机 / 低雾机', qty: 1, note: '' }],
  deleted: true,
  deletedAt: T0 + 50000,
  createdAt: T0 + 9500
}

const ANNOTATION_SPECS = [
  {
    id: 'an-dance-1',
    programId: 'p-dance',
    text: '第 3 首换场只有 20 秒，舞蹈扇请提前放在上场门的道具箱里，别等音乐停了才取。',
    at: T0 + 12000
  },
  {
    id: 'an-draw-1',
    programId: 'p-draw',
    text: '画架位置我在台口贴了定位胶带，别让画架挡住追光；抽奖箱记得提前递台。',
    at: T0 + 13000
  },
  {
    id: 'an-voice-1',
    programId: 'p-voice',
    text: '观众上台互动时多备 1 支无线麦，电池在音控台左侧抽屉，型号和现在用的一致。',
    at: T0 + 14000
  },
  {
    id: 'an-finale-1',
    programId: 'p-finale',
    text: '彩带礼炮务必在谢幕最后一句唱完再放，提前触发会盖住主持人的闭幕词。',
    at: T0 + 15000
  },
  {
    id: 'an-orphan-gone',
    programId: 'p-gone-midnight',
    text: '这个节目撤下后，原定的干冰机和低雾机就不用进场了；请道具组把这笔预算挪给闭幕的礼炮。',
    at: T0 + 16000
  }
]

/* ----------------------------- 构建 ----------------------------- */

function buildProgram(spec) {
  const p = new Y.Map()
  programs.set(spec.id, p) // 先把类型挂进文档，后续变更才合法

  p.set('id', spec.id)
  p.set('title', spec.title)
  p.set('duration', spec.duration)
  p.set('entrance', spec.entrance || '')
  p.set('exit', spec.exit || '')
  p.set('conflict', !!spec.conflict)
  p.set('conflictNote', spec.conflictNote || '')
  p.set('conflictByName', spec.conflictByName || '')
  p.set('conflictByColor', spec.conflictByColor || '')
  p.set('deleted', !!spec.deleted)
  p.set('deletedAt', spec.deletedAt || null)
  p.set('createdAt', spec.createdAt || T0)

  const castArr = new Y.Array()
  p.set('cast', castArr)
  for (const c of spec.cast || []) {
    const cm = new Y.Map()
    cm.set('id', c.id)
    cm.set('name', c.name || '')
    cm.set('role', c.role || '')
    castArr.push([cm])
  }

  const propArr = new Y.Array()
  p.set('props', propArr)
  for (const pr of spec.props || []) {
    const pm = new Y.Map()
    pm.set('id', pr.id)
    pm.set('name', pr.name || '')
    pm.set('qty', pr.qty ?? 1)
    pm.set('note', pr.note || '')
    propArr.push([pm])
  }
  return p
}

function buildAnnotation(spec) {
  const a = new Y.Map()
  a.set('id', spec.id)
  a.set('programId', spec.programId)
  a.set('text', spec.text)
  a.set('authorUid', 'seed-sm-tab')
  a.set('authorName', SM_NAME)
  a.set('color', SM_COLOR)
  a.set('role', 'sm')
  a.set('createdAt', spec.at)
  a.set('resolved', false)
  annotations.push([a]) // annotations 已在文档中，push 即挂载该 Map
}

export function seedDocument() {
  doc.transact(() => {
    meta.set('eventTitle', '星雾同人展 · 主舞台节目单')
    meta.set('venue', '星雾会展中心 · 主舞台（观众 800）')
    meta.set('capacityMin', 120)
    meta.set('seeded', true)
    meta.set('seededAt', T0)

    for (const spec of LIVE_SPECS) buildProgram(spec)
    buildProgram(GONE_SPEC) // 墓碑：在 programs 中但不进 order

    order.push(LIVE_SPECS.map((s) => s.id))

    for (const spec of ANNOTATION_SPECS) buildAnnotation(spec)
  }, LOCAL_ORIGIN)
}
