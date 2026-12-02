/**
 * 摊位申请页低代码搭建器 —— 核心数据模型（纯 JS，同构，可被 Svelte 组件 / API 路由 / 导出运行时复用）
 *
 * 坐标系统：画布设计宽度 DESIGN_W=960 的“设计像素”，网格 GRID=8。
 * 根节点（含分栏容器）为自由定位矩形 {x,y}，宽度由 width（百分比）推导；
 * 分栏容器内部的子节点为横向弹性排列，width 作为比例权重（flex-grow）。
 */

export const DESIGN_W = 960;
export const PAD = 24;
export const GRID = 8;
export const CONTENT_W = DESIGN_W - PAD * 2; // 912

export const LAYOUT = {
	LABEL_H: 20,
	LABEL_GAP: 8,
	CONTROL_H: 42,
	OPTION_H: 34,
	OPTION_GAP: 8,
	IMAGE_H: 104,
	NOTE_PAD_Y: 14,
	NOTE_LINE_H: 22,
	COL_PAD: 14,
	COL_HEAD_H: 40, // 与 CanvasNode .col-head 的 CSS 高度一致
	COL_GAP: 12,
	ROW_GAP: 12,
	SNAP_DIST: 8, // 吸附阈值（设计像素）
	// 画布卡片 chrome（与 CanvasNode 的 padding/border 对应，box-sizing: border-box）
	ROOT_CARD_PAD_X: 16,
	ROOT_CARD_PAD_Y: 14,
	CARD_BORDER: 1.5,
	EMBED_CARD_PAD_X: 12,
	EMBED_CARD_PAD_Y: 10
};

/** 根卡片横向 chrome 总占用（左右 border + padding） */
export const ROOT_CHROME_X = LAYOUT.CARD_BORDER * 2 + LAYOUT.ROOT_CARD_PAD_X * 2;
/** 根卡片纵向 chrome 总占用 */
export const ROOT_CHROME_Y = LAYOUT.CARD_BORDER * 2 + LAYOUT.ROOT_CARD_PAD_Y * 2;
/** 分栏内嵌卡片横向 chrome */
export const EMBED_CHROME_X = LAYOUT.CARD_BORDER * 2 + LAYOUT.EMBED_CARD_PAD_X * 2;
/** 分栏内嵌卡片纵向 chrome */
export const EMBED_CHROME_Y = LAYOUT.CARD_BORDER * 2 + LAYOUT.EMBED_CARD_PAD_Y * 2;
/** 分栏容器内可用内容宽度需扣除的横向 chrome（外边框 + body padding） */
export const COL_INNER_CHROME_X = LAYOUT.CARD_BORDER * 2 + LAYOUT.COL_PAD * 2;

export const TYPE_META = {
	text: { label: '输入框', desc: '单行文本', icon: 'text', hasPlaceholder: true, hasOptions: false },
	select: { label: '下拉选择', desc: '下拉选项', icon: 'select', hasPlaceholder: true, hasOptions: true },
	radio: { label: '单选组', desc: '单选按钮组', icon: 'radio', hasPlaceholder: false, hasOptions: true },
	date: { label: '日期', desc: '日期选择', icon: 'date', hasPlaceholder: false, hasOptions: false },
	image: { label: '图片上传', desc: '图片/效果图', icon: 'image', hasPlaceholder: false, hasOptions: false },
	note: { label: '说明文字', desc: '标题与段落', icon: 'note', hasPlaceholder: false, hasOptions: false },
	columns: { label: '分栏容器', desc: '横向分栏', icon: 'columns', hasPlaceholder: false, hasOptions: false }
};

export const PALETTE_ORDER = ['text', 'select', 'radio', 'date', 'image', 'note', 'columns'];

/** 摊位单可绑定字段（运营组业务字段） */
export const BOOTH_FIELDS = [
	{ key: 'boothName', label: '摊位名', kind: 'text', placeholder: '请输入摊位名称，如：星屑工坊' },
	{ key: 'clubName', label: '社团名', kind: 'text', placeholder: '请输入社团 / 同人组织名称' },
	{
		key: 'zone',
		label: '分区',
		kind: 'select',
		options: ['A区 · 原创同人', 'B区 · 周边杂货', 'C区 · 游戏互动', 'D区 · 餐饮手作']
	},
	{
		key: 'expectedSize',
		label: '期望尺寸',
		kind: 'radio',
		options: ['1×1 标准位', '2×1 双连位', '2×2 转角位', '3×3 特装位']
	},
	{ key: 'contactName', label: '联系人', kind: 'text', placeholder: '请输入联系人姓名' },
	{ key: 'contactPhone', label: '联系电话', kind: 'text', placeholder: '请输入手机号' },
	{ key: 'contactEmail', label: '电子邮箱', kind: 'text', placeholder: '请输入邮箱地址' },
	{ key: 'buildDate', label: '布展日期', kind: 'date' },
	{ key: 'boothImage', label: '摊位效果图', kind: 'image' },
	{ key: 'remark', label: '备注说明', kind: 'text', placeholder: '其他需要说明的事项' }
];

export const FIELD_MAP = Object.fromEntries(BOOTH_FIELDS.map((f) => [f.key, f]));

let idSeq = 0;
export function uid(prefix = 'n') {
	idSeq += 1;
	return `${prefix}_${Date.now().toString(36)}_${idSeq}_${Math.random().toString(36).slice(2, 7)}`;
}

export function snap(v, g = GRID) {
	return Math.round(v / g) * g;
}

/** 根节点宽度（设计像素）：width 为占画布内容宽度的百分比，结果对齐网格 */
export function nodeWidth(n) {
	const pct = Math.min(100, Math.max(12, Number(n.width) || 100));
	return snap((pct / 100) * CONTENT_W);
}

/** 字段控件本体高度（FieldControl 渲染内容，不含画布卡片 chrome）；contentW 为控件可用宽度 */
export function fieldContentHeight(n, contentW) {
	const width = Math.max(64, contentW || 320);
	switch (n.type) {
		case 'note': {
			const text = n.note || '';
			// .fc-note 自身左右内边距 16
			const innerW = Math.max(80, width - 32);
			const cpl = Math.max(8, Math.floor(innerW / 15));
			const chars = Array.from(text).length;
			const explicitLines = (text.match(/\n/g) || []).length + 1;
			const wrapLines = text ? Math.max(explicitLines, Math.ceil(chars / cpl)) : 1;
			let h = LAYOUT.NOTE_PAD_Y * 2 + wrapLines * LAYOUT.NOTE_LINE_H;
			if (n.title) h += 26; // .fc-note-title 行高 + margin
			return h;
		}
		case 'image':
			return LAYOUT.LABEL_H + LAYOUT.LABEL_GAP + LAYOUT.IMAGE_H;
		case 'radio': {
			const opts = n.options && n.options.length ? n.options : ['选项一', '选项二'];
			let rows = 1;
			let used = 0;
			for (const o of opts) {
				const chipW = Array.from(String(o)).length * 15 + 54;
				if (used > 0 && used + chipW > width) {
					rows += 1;
					used = chipW + LAYOUT.OPTION_GAP;
				} else {
					used += chipW + LAYOUT.OPTION_GAP;
				}
			}
			return LAYOUT.LABEL_H + LAYOUT.LABEL_GAP + rows * LAYOUT.OPTION_H + (rows - 1) * LAYOUT.OPTION_GAP;
		}
		default: // text / select / date
			return LAYOUT.LABEL_H + LAYOUT.LABEL_GAP + LAYOUT.CONTROL_H;
	}
}

/**
 * 节点在画布上的完整卡片高度（与 CanvasNode 实际盒模型一致）。
 * chrome: 'root'（顶层 .cnode 卡片）| 'embedded'（分栏内 .cnode.embedded）
 */
export function nodeHeight(n, w, chrome = 'root') {
	const width = w ?? nodeWidth(n);
	if (n.type === 'columns') {
		const kids = n.children || [];
		const rowH = kids.length
			? Math.max(
					72,
					...kids.map((c) => nodeHeight(c, childAllocatedWidth(c, n, width), 'embedded'))
				)
			: 96;
		// 外边框 + col-head(40) + col-body 上下 padding(14*2) + 行高
		return LAYOUT.CARD_BORDER * 2 + LAYOUT.COL_HEAD_H + LAYOUT.COL_PAD * 2 + rowH;
	}
	if (chrome === 'embedded') {
		return fieldContentHeight(n, width - EMBED_CHROME_X) + EMBED_CHROME_Y;
	}
	return fieldContentHeight(n, width - ROOT_CHROME_X) + ROOT_CHROME_Y;
}

/** 分栏子节点按比例分到的宽度（返回 border-box 宽度，即 flex 项宽度） */
export function childAllocatedWidth(child, col, colW) {
	const kids = (col && col.children) || [];
	const weights = kids.map((c) => Math.max(1, Number(c.width) || 100));
	const sum = weights.reduce((a, b) => a + b, 0) || 1;
	const inner = colW - COL_INNER_CHROME_X;
	const avail = inner - LAYOUT.ROW_GAP * Math.max(0, kids.length - 1);
	const idx = kids.findIndex((c) => c.id === child.id);
	const weight = idx >= 0 ? weights[idx] : Number(child.width) || 100;
	return Math.max(64, (avail * weight) / sum);
}

/** 根节点矩形（设计坐标，相对画布原点；含卡片 chrome 的 border-box） */
export function getRect(n) {
	return { id: n.id, x: Number(n.x) || PAD, y: Number(n.y) || PAD, w: nodeWidth(n), h: nodeHeight(n) };
}

export function rectsOverlap(a, b) {
	return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function pointInRect(px, py, r) {
	return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
}

/** 分栏容器 .col-body 的 border-box 矩形（投放命中区） */
export function containerBodyRect(col, rect = getRect(col)) {
	return {
		x: rect.x + LAYOUT.CARD_BORDER,
		y: rect.y + LAYOUT.CARD_BORDER + LAYOUT.COL_HEAD_H,
		w: rect.w - LAYOUT.CARD_BORDER * 2,
		h: rect.h - LAYOUT.CARD_BORDER * 2 - LAYOUT.COL_HEAD_H
	};
}

/** 计算分栏内各子节点矩形（用于落点索引与指示线；坐标为设计坐标） */
export function layoutColumnChildren(col) {
	const rect = getRect(col);
	const body = containerBodyRect(col, rect);
	// body 内内容区（去掉 col-body 的 padding）
	const contentX = body.x + LAYOUT.COL_PAD;
	const contentW = body.w - LAYOUT.COL_PAD * 2;
	const kids = col.children || [];
	const weights = kids.map((c) => Math.max(1, Number(c.width) || 100));
	const sum = weights.reduce((a, b) => a + b, 0) || 1;
	const avail = contentW - LAYOUT.ROW_GAP * Math.max(0, kids.length - 1);
	let cx = contentX;
	return kids.map((c, i) => {
		const w = Math.max(64, (avail * weights[i]) / sum);
		const h = nodeHeight(c, w, 'embedded');
		const r = { id: c.id, x: snap(cx), y: body.y + LAYOUT.COL_PAD, w: snap(w), h };
		cx += w + LAYOUT.ROW_GAP;
		return r;
	});
}

/**
 * 落点吸附：把候选矩形向相邻控件的边/中线与画布边界/网格吸附。
 * 返回 { x, y, guides:[{axis:'v'|'h', pos, label}] }
 */
export function snapCandidateRect(cand, otherRects) {
	const TH = LAYOUT.SNAP_DIST;
	let x = cand.x;
	let y = cand.y;
	const guides = [];

	const vTargets = [];
	const hTargets = [];
	vTargets.push({ pos: PAD, label: '画布左边' }, { pos: DESIGN_W - PAD, label: '画布右边' });
	hTargets.push({ pos: PAD, label: '画布上边界' });
	for (const r of otherRects) {
		vTargets.push({ pos: r.x, label: '控件左边' }, { pos: r.x + r.w, label: '控件右边' }, { pos: r.x + r.w / 2, label: '控件中线' });
		hTargets.push({ pos: r.y, label: '控件顶边' }, { pos: r.y + r.h, label: '控件底边' }, { pos: r.y + r.h / 2, label: '控件中线' });
	}

	// X
	const xEdges = [
		{ at: () => x, align: (tp) => (x = tp) },
		{ at: () => x + cand.w / 2, align: (tp) => (x = tp - cand.w / 2) },
		{ at: () => x + cand.w, align: (tp) => (x = tp - cand.w) }
	];
	let bx = null;
	for (const e of xEdges) {
		const ep = e.at();
		for (const t of vTargets) {
			const d = t.pos - ep;
			if (Math.abs(d) <= TH && (!bx || Math.abs(d) < Math.abs(bx.d))) bx = { d, t, e };
		}
	}
	if (bx) {
		bx.e.align(bx.t.pos);
		guides.push({ axis: 'v', pos: Math.round(bx.t.pos * 10) / 10, label: bx.t.label });
	} else {
		x = snap(x);
	}

	// Y
	const yEdges = [
		{ at: () => y, align: (tp) => (y = tp) },
		{ at: () => y + cand.h / 2, align: (tp) => (y = tp - cand.h / 2) },
		{ at: () => y + cand.h, align: (tp) => (y = tp - cand.h) }
	];
	let by = null;
	for (const e of yEdges) {
		const ep = e.at();
		for (const t of hTargets) {
			const d = t.pos - ep;
			if (Math.abs(d) <= TH && (!by || Math.abs(d) < Math.abs(by.d))) by = { d, t, e };
		}
	}
	if (by) {
		by.e.align(by.t.pos);
		guides.push({ axis: 'h', pos: Math.round(by.t.pos * 10) / 10, label: by.t.label });
	} else {
		y = snap(y);
	}

	// 边界钳制（命中边吸附时坐标以对齐目标为准，不再二次网格取整）
	x = Math.min(Math.max(x, PAD), DESIGN_W - PAD - cand.w);
	y = Math.max(PAD, y);
	return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, guides };
}

/** 在画布坐标处查找最上层的分栏容器投放区 */
export function findContainerAtPoint(schema, px, py) {
	const roots = schema.nodes || [];
	for (let i = roots.length - 1; i >= 0; i--) {
		const n = roots[i];
		if (n.type !== 'columns') continue;
		const rect = getRect(n);
		const body = containerBodyRect(n, rect);
		if (pointInRect(px, py, body)) return { node: n, rect, body };
		// 容器头部也算投放区（落到容器任意位置都视为放入）
		const head = { x: rect.x, y: rect.y, w: rect.w, h: LAYOUT.CARD_BORDER * 2 + LAYOUT.COL_HEAD_H };
		if (pointInRect(px, py, head)) return { node: n, rect, body };
	}
	return null;
}

/** 计算分栏中的插入索引 */
export function insertionIndexAt(col, px) {
	const rects = layoutColumnChildren(col);
	for (let i = 0; i < rects.length; i++) {
		const r = rects[i];
		if (px < r.x + r.w / 2) return i;
	}
	return col.children.length;
}

/* ---------------- 树操作 ---------------- */

export function createNode(type, overrides = {}) {
	const meta = TYPE_META[type];
	const base = {
		id: uid('n'),
		type,
		title: meta.label,
		placeholder: '',
		required: false,
		width: 100,
		bind: '',
		...overrides
	};
	if (type === 'select' || type === 'radio') {
		base.options = overrides.options || (type === 'select' ? ['选项一', '选项二', '选项三'] : ['选项一', '选项二']);
	}
	if (type === 'note') {
		base.title = overrides.title ?? '说明文字';
		base.note = overrides.note ?? '在这里填写说明内容，例如报名须知、材料要求、展位规则等。';
	}
	if (type === 'columns') {
		base.children = overrides.children || [];
		base.x = overrides.x ?? PAD;
		base.y = overrides.y ?? PAD;
	}
	if (type !== 'columns') {
		base.x = overrides.x ?? PAD;
		base.y = overrides.y ?? PAD;
	}
	if (type === 'text') base.placeholder = overrides.placeholder ?? '请输入内容';
	if (type === 'select') base.placeholder = overrides.placeholder ?? '请选择';
	return base;
}

export function createDefaultSchema() {
	const nBooth = createNode('text', {
		title: '摊位名',
		placeholder: '例如：星屑工坊',
		required: true,
		bind: 'boothName',
		width: 50,
		x: PAD,
		y: PAD
	});
	const nClub = createNode('text', {
		title: '社团名',
		placeholder: '例如：幻创同人社',
		required: true,
		bind: 'clubName',
		width: 50,
		x: PAD + 456,
		y: PAD
	});
	const nZone = createNode('select', {
		title: '意向分区',
		placeholder: '请选择分区',
		required: true,
		bind: 'zone',
		options: FIELD_MAP.zone.options,
		width: 50,
		x: PAD,
		y: 144
	});
	const nSize = createNode('radio', {
		title: '期望尺寸',
		required: true,
		bind: 'expectedSize',
		options: FIELD_MAP.expectedSize.options,
		width: 50,
		x: PAD + 456,
		y: 144
	});
	const nImage = createNode('image', {
		title: '摊位效果图',
		required: false,
		bind: 'boothImage',
		width: 100
	});
	const nNotice = createNode('note', {
		title: '参展须知',
		note: '1. 请确保摊位信息真实有效，审核通过后将通过邮件通知；\n2. 图片支持 JPG / PNG，建议尺寸 1200×900 以内；\n3. 分栏内的控件按宽度比例自动排列，可在右侧属性面板调整比例。',
		width: 100
	});
	const nCol = createNode('columns', {
		title: '图片与须知分栏',
		width: 100,
		x: PAD,
		y: 296,
		children: [nImage, nNotice]
	});
	const nDate = createNode('date', {
		title: '布展日期',
		required: true,
		bind: 'buildDate',
		width: 50,
		x: PAD,
		y: 544
	});
	const nContact = createNode('text', {
		title: '联系人电话',
		placeholder: '用于审核与现场联络',
		required: true,
		bind: 'contactPhone',
		width: 50,
		x: PAD + 456,
		y: 544
	});
	const nFoot = createNode('note', {
		title: '提交说明',
		note: '提交后数据保存在主办方本地服务中，运营组可在导出的页面服务 data/submissions.json 查看全部报名记录。',
		width: 100,
		x: PAD,
		y: 664
	});
	return {
		version: 1,
		name: '同人展摊位申请页',
		updatedAt: new Date().toISOString(),
		nodes: [nBooth, nClub, nZone, nSize, nCol, nDate, nContact, nFoot]
	};
}

/** 深度遍历，返回 [{node, parent, array, index, depth}] */
export function walkNodes(schema, cb) {
	const walk = (arr, parent, depth) => {
		arr.forEach((node, index) => {
			cb(node, { parent, array: arr, index, depth });
			if (node.type === 'columns' && Array.isArray(node.children)) walk(node.children, node, depth + 1);
		});
	};
	walk(schema.nodes || [], null, 0);
}

export function findNode(schema, id) {
	let found = null;
	walkNodes(schema, (n) => {
		if (n.id === id) found = n;
	});
	return found;
}

export function findNodeLocation(schema, id) {
	let loc = null;
	walkNodes(schema, (n, ctx) => {
		if (n.id === id) loc = { node: n, ...ctx };
	});
	return loc;
}

export function removeNodeById(schema, id) {
	const loc = findNodeLocation(schema, id);
	if (!loc) return null;
	loc.array.splice(loc.index, 1);
	return loc.node;
}

export function insertIntoContainer(schema, node, containerId, index) {
	if (!containerId || containerId === 'root') {
		schema.nodes.push(node);
		return;
	}
	const col = findNode(schema, containerId);
	if (!col || col.type !== 'columns') {
		schema.nodes.push(node);
		return;
	}
	const kids = col.children || (col.children = []);
	const i = Math.max(0, Math.min(index ?? kids.length, kids.length));
	kids.splice(i, 0, node);
}

export function duplicateNode(schema, id) {
	const loc = findNodeLocation(schema, id);
	if (!loc) return null;
	const copy = structuredClone(loc.node);
	regenerateIds(copy);
	if (copy.type !== 'columns') {
		copy.x = snap((Number(copy.x) || PAD) + 24);
		copy.y = snap((Number(copy.y) || PAD) + 24);
	}
	loc.array.splice(loc.index + 1, 0, copy);
	return copy;
}

export function regenerateIds(node) {
	node.id = uid(node.type === 'columns' ? 'col' : 'n');
	if (node.type === 'columns' && Array.isArray(node.children)) node.children.forEach(regenerateIds);
}

/** 画布所需高度 */
export function canvasHeight(schema) {
	let maxBottom = DESIGN_W ? 520 : 520;
	for (const n of schema.nodes || []) {
		const r = getRect(n);
		maxBottom = Math.max(maxBottom, r.y + r.h);
	}
	return snap(maxBottom + 48);
}

/** 收集提交字段（树顺序），返回 {node, key}；分栏容器与说明文字不是输入字段 */
export function collectFields(schema) {
	const out = [];
	walkNodes(schema, (n) => {
		if (n.type === 'note' || n.type === 'columns') return;
		out.push({ node: n, key: n.bind && n.bind.trim() ? n.bind.trim() : n.id });
	});
	return out;
}

/** 依据预览填写值构造提交结果 */
export function buildSubmission(schema, values, extra = {}) {
	const data = {};
	for (const { node, key } of collectFields(schema)) {
		const v = values[node.id];
		data[key] = v === undefined ? (node.type === 'radio' || node.type === 'select' ? '' : '') : v;
	}
	return {
		...extra,
		data,
		fields: collectFields(schema).map(({ node, key }) => ({
			key,
			label: node.title || TYPE_META[node.type].label,
			type: node.type,
			bound: !!node.bind
		}))
	};
}

/** 校验必填，返回 {ok, errors: {nodeId: message}} */
export function validateSchema(schema, values) {
	const errors = {};
	for (const { node } of collectFields(schema)) {
		if (!node.required) continue;
		const v = values[node.id];
		const empty =
			v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);
		if (empty) errors[node.id] = `「${node.title || TYPE_META[node.type].label}」为必填项`;
	}
	return { ok: Object.keys(errors).length === 0, errors };
}

/* ---------------- 版本对比 ---------------- */

const COMPARE_LABELS = {
	type: '控件类型',
	title: '标题',
	placeholder: '占位提示',
	required: '必填',
	width: '宽度/比例',
	bind: '绑定字段',
	options: '选项',
	note: '说明内容'
};

export function flattenMap(schema) {
	const map = new Map();
	walkNodes(schema, (n, ctx) => {
		map.set(n.id, { node: n, parentId: ctx.parent ? ctx.parent.id : 'root', depth: ctx.depth, index: ctx.index });
	});
	return map;
}

export function diffSchemas(aSchema, bSchema) {
	const A = flattenMap(aSchema);
	const B = flattenMap(bSchema);
	const entries = [];
	for (const id of new Set([...A.keys(), ...B.keys()])) {
		const a = A.get(id);
		const b = B.get(id);
		if (!a) {
			entries.push({ kind: 'added', id, node: b.node, parentId: b.parentId });
			continue;
		}
		if (!b) {
			entries.push({ kind: 'removed', id, node: a.node, parentId: a.parentId });
			continue;
		}
		const changes = [];
		for (const field of ['type', 'title', 'placeholder', 'required', 'width', 'bind', 'options', 'note']) {
			const va = JSON.stringify(a.node[field] ?? null);
			const vb = JSON.stringify(b.node[field] ?? null);
			if (va !== vb) {
				changes.push({ field, label: COMPARE_LABELS[field] || field, from: a.node[field], to: b.node[field] });
			}
		}
		if (a.parentId !== b.parentId) {
			changes.push({ field: 'parent', label: '所在容器', from: a.parentId, to: b.parentId });
		}
		if (changes.length) entries.push({ kind: 'changed', id, node: b.node, changes });
	}
	return entries;
}

export function summarizeDiff(entries) {
	return {
		added: entries.filter((e) => e.kind === 'added').length,
		removed: entries.filter((e) => e.kind === 'removed').length,
		changed: entries.filter((e) => e.kind === 'changed').length
	};
}
