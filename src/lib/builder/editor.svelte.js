/**
 * 编辑器全局状态（Svelte 5 rune 模块，.svelte.js）
 * 所有组件共享同一个 editor 单例；schema 为深度响应式 $state。
 */
import {
	createDefaultSchema,
	uid,
	validateSchema,
	buildSubmission
} from './schema.js';

const CURRENT_KEY = 'booth-builder:current-schema:v1';
const VERSIONS_KEY = 'booth-builder:versions:v1';
const PREVIEW_SUBMISSIONS_KEY = 'booth-builder:preview-submissions:v1';

export const cloneSchema = (s) => JSON.parse(JSON.stringify(s));

function nowLabel() {
	const d = new Date();
	const p = (n) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const editor = $state({
	/** 当前正在编辑的页面 schema */
	schema: createDefaultSchema(),
	selectedId: null,
	/** 弹窗开关 */
	previewOpen: false,
	versionsOpen: false,
	compareOpen: false,
	exportOpen: false,
	/** 版本列表 */
	versions: [],
	compareAId: null,
	compareBId: null,
	/** 预览填写值 / 校验错误 / 最近提交结果 */
	previewValues: {},
	previewErrors: {},
	previewResult: null,
	previewSubmitted: false,
	/** 导出结果信息 */
	exportResult: null,
	exportBusy: false,
	/** 拖拽会话（Canvas 驱动） */
	drag: null,
	/** Toast 列表 */
	toasts: [],
	/** 最近一次持久化时间（展示用字符串） */
	lastSavedAt: null,
	initialized: false
});

/* ---------------- Toast ---------------- */

let toastSeq = 0;
export function toast(message, type = 'info', timeout = 3400) {
	const id = ++toastSeq;
	editor.toasts.push({ id, message, type });
	if (timeout > 0) {
		setTimeout(() => {
			const i = editor.toasts.findIndex((t) => t.id === id);
			if (i >= 0) editor.toasts.splice(i, 1);
		}, timeout);
	}
	return id;
}
export function dismissToast(id) {
	const i = editor.toasts.findIndex((t) => t.id === id);
	if (i >= 0) editor.toasts.splice(i, 1);
}

/* ---------------- 选择 / 节点操作 ---------------- */

export function selectNode(id) {
	editor.selectedId = id || null;
}

export function selectedNode() {
	if (!editor.selectedId) return null;
	let found = null;
	const walk = (arr) => {
		for (const n of arr) {
			if (n.id === editor.selectedId) found = n;
			if (n.children) walk(n.children);
		}
	};
	walk(editor.schema.nodes);
	return found;
}

/** 修改选中节点的任意属性 */
export function patchSelected(patch) {
	const n = selectedNode();
	if (!n) return;
	Object.assign(n, patch);
	editor.schema.updatedAt = new Date().toISOString();
}

export function deleteNodeById(id) {
	const targetId = id ?? editor.selectedId;
	if (!targetId) return;
	const remove = (arr) => {
		const i = arr.findIndex((n) => n.id === targetId);
		if (i >= 0) {
			arr.splice(i, 1);
			return true;
		}
		return arr.some((n) => n.children && remove(n.children));
	};
	const ok = remove(editor.schema.nodes);
	if (ok) {
		if (editor.selectedId === targetId) editor.selectedId = null;
		editor.schema.updatedAt = new Date().toISOString();
		toast('控件已删除', 'info', 1800);
	}
}

export function duplicateSelected() {
	const n = selectedNode();
	if (!n) return;
	// 找到所在数组
	const locate = (arr) => {
		const i = arr.findIndex((x) => x.id === n.id);
		if (i >= 0) return { arr, i };
		for (const x of arr) {
			if (x.children) {
				const r = locate(x.children);
				if (r) return r;
			}
		}
		return null;
	};
	const loc = locate(editor.schema.nodes);
	if (!loc) return;
	const copy = cloneSchema(n);
	copy.id = uid(n.type === 'columns' ? 'col' : 'n');
	const reid = (node) => {
		node.id = uid(node.type === 'columns' ? 'col' : 'n');
		if (node.children) node.children.forEach(reid);
	};
	reid(copy);
	if (copy.type !== 'columns') {
		copy.x = (Number(copy.x) || 24) + 24;
		copy.y = (Number(copy.y) || 24) + 24;
	}
	loc.arr.splice(loc.i + 1, 0, copy);
	editor.selectedId = copy.id;
	editor.schema.updatedAt = new Date().toISOString();
	toast('已复制控件', 'success', 1600);
}

/* ---------------- 持久化与版本 ---------------- */

export function persistCurrent() {
	try {
		localStorage.setItem(CURRENT_KEY, JSON.stringify(editor.schema));
		editor.lastSavedAt = nowLabel().slice(11);
	} catch (e) {
		console.warn('持久化当前页面失败', e);
	}
}

export function loadPersistedCurrent() {
	try {
		const raw = localStorage.getItem(CURRENT_KEY);
		if (raw) {
			const parsed = JSON.parse(raw);
			if (parsed && Array.isArray(parsed.nodes)) {
				editor.schema = parsed;
				return true;
			}
		}
	} catch (e) {
		console.warn('读取当前页面失败', e);
	}
	return false;
}

export function persistVersions() {
	try {
		localStorage.setItem(VERSIONS_KEY, JSON.stringify(editor.versions));
	} catch (e) {
		console.warn('持久化版本失败', e);
	}
}

export function loadVersions() {
	try {
		const raw = localStorage.getItem(VERSIONS_KEY);
		if (raw) {
			const arr = JSON.parse(raw);
			if (Array.isArray(arr)) return arr;
		}
	} catch (e) {
		console.warn('读取版本失败', e);
	}
	return [];
}

/** 初始化：恢复当前稿 + 版本列表；首次使用播种一个示例版本 */
export function initEditor() {
	if (editor.initialized) return;
	editor.initialized = true;
	loadPersistedCurrent();
	editor.versions = loadVersions();
	if (editor.versions.length === 0) {
		// 种子版本直接快照“当前工作稿”（同一批节点 ID），保证首次对比是字段级差异而非全量增删
		const seed = {
			id: uid('ver'),
			name: 'v1 · 初始示例页面',
			createdAt: Date.now(),
			schema: cloneSchema(editor.schema)
		};
		editor.versions = [seed];
		persistVersions();
	}
	if (!editor.compareAId || !editor.compareBId) {
		editor.compareAId = editor.versions[0]?.id || null;
		editor.compareBId = editor.versions[editor.versions.length - 1]?.id || null;
	}
}

export function saveVersion(name) {
	const label = (name || '').trim() || `版本 ${editor.versions.length + 1} · ${nowLabel()}`;
	const v = {
		id: uid('ver'),
		name: label,
		createdAt: Date.now(),
		schema: cloneSchema(editor.schema)
	};
	editor.versions.push(v);
	persistVersions();
	editor.compareBId = v.id;
	if (!editor.compareAId) editor.compareAId = editor.versions[0]?.id || v.id;
	toast(`已保存版本「${label}」`, 'success');
	return v;
}

export function switchVersion(id) {
	const v = editor.versions.find((x) => x.id === id);
	if (!v) return;
	editor.schema = cloneSchema(v.schema);
	editor.selectedId = null;
	editor.previewValues = {};
	editor.previewErrors = {};
	editor.previewResult = null;
	persistCurrent();
	editor.versionsOpen = false;
	toast(`已切换到「${v.name}」`, 'success');
}

export function deleteVersion(id) {
	const i = editor.versions.findIndex((x) => x.id === id);
	if (i < 0) return;
	const [removed] = editor.versions.splice(i, 1);
	persistVersions();
	if (editor.compareAId === id) editor.compareAId = editor.versions[0]?.id || null;
	if (editor.compareBId === id) editor.compareBId = editor.versions[editor.versions.length - 1]?.id || null;
	toast(`已删除版本「${removed.name}」`, 'info', 2200);
}

export function openCompare(aId, bId) {
	if (aId) editor.compareAId = aId;
	if (bId) editor.compareBId = bId;
	editor.compareOpen = true;
	editor.versionsOpen = false;
}

/* ---------------- 预览提交 ---------------- */

export function setPreviewValue(nodeId, value) {
	editor.previewValues[nodeId] = value;
	if (editor.previewErrors[nodeId]) {
		delete editor.previewErrors[nodeId];
	}
	editor.previewSubmitted = false;
}

export function submitPreview() {
	const { ok, errors } = validateSchema(editor.schema, editor.previewValues);
	editor.previewErrors = errors;
	if (!ok) {
		editor.previewResult = null;
		editor.previewSubmitted = false;
		toast('还有必填项未填写，请检查标红字段', 'error');
		return null;
	}
	const payload = buildSubmission(editor.schema, editor.previewValues, {
		submittedAt: new Date().toISOString(),
		source: 'builder-preview'
	});
	editor.previewResult = payload;
	editor.previewSubmitted = true;
	try {
		const raw = localStorage.getItem(PREVIEW_SUBMISSIONS_KEY);
		const list = raw ? JSON.parse(raw) : [];
		list.push(payload);
		localStorage.setItem(PREVIEW_SUBMISSIONS_KEY, JSON.stringify(list.slice(-50)));
	} catch (e) {
		console.warn('预览提交本地记录失败', e);
	}
	toast('提交成功，绑定字段的值已进入提交结果', 'success');
	return payload;
}

export function resetPreview() {
	editor.previewValues = {};
	editor.previewErrors = {};
	editor.previewResult = null;
	editor.previewSubmitted = false;
}
