/**
 * 统一指针拖拽控制器（框架无关）：
 * - 左侧组件 → 新建控件到画布 / 嵌套进分栏容器
 * - 画布控件 → 自由移动（吸附 + 重叠拦截）/ 移入移出分栏 / 容器间移动与排序
 * 高频状态写入 editor.drag（Svelte $state 代理），Canvas 据此渲染提示线与落点框。
 */
import { editor, selectNode, toast } from './editor.svelte.js';
import {
	DESIGN_W,
	PAD,
	CONTENT_W,
	TYPE_META,
	createNode,
	getRect,
	nodeHeight,
	snap,
	rectsOverlap,
	snapCandidateRect,
	findContainerAtPoint,
	insertionIndexAt,
	layoutColumnChildren,
	findNode,
	findNodeLocation,
	removeNodeById,
	insertIntoContainer
} from './schema.js';

function createDndController() {
	/** @type {{toDesign:(x:number,y:number)=>{x:number,y:number}, isOverSurface:(x:number,y:number)=>boolean, rootRects:(excludeId?:string)=>any[]}|null} */
	let api = null;
	let endMoved = false;

	function setApi(a) {
		api = a;
	}

	function lastDragMoved() {
		return endMoved;
	}
	function resetDragFlag() {
		endMoved = false;
	}

	function defaultPctFor(type) {
		return type === 'text' || type === 'select' || type === 'radio' || type === 'date' ? 50 : 100;
	}

	function beginNew(type, e) {
		if (!api) return;
		if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
		e.preventDefault();
		const p = api.toDesign(e.clientX, e.clientY);
		const pct = defaultPctFor(type);
		const w = snap((pct / 100) * CONTENT_W);
		const probe = createNode(type, { width: pct });
		const h = nodeHeight(probe, w);
		editor.drag = {
			kind: 'new',
			type,
			nodeId: null,
			startClientX: e.clientX,
			startClientY: e.clientY,
			clientX: e.clientX,
			clientY: e.clientY,
			pointer: p,
			moved: false,
			cand: { x: snap(p.x - w / 2), y: snap(p.y - 24), w, h },
			guides: [],
			valid: true,
			reason: '',
			nest: false,
			containerId: null,
			insertIndex: 0,
			grabDX: 0,
			grabDY: 0,
			wasChild: false,
			sourceContainerId: null,
			sourceIndex: -1
		};
		document.body.classList.add('dragging-active');
		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', onUp);
		window.addEventListener('pointercancel', onCancel);
	}

	function beginMove(node, e, opts = {}) {
		if (!api) return;
		if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
		e.preventDefault();
		e.stopPropagation();
		selectNode(node.id);

		const p = api.toDesign(e.clientX, e.clientY);
		const loc = findNodeLocation(editor.schema, node.id);
		let rect;
		let wasChild = false;
		let sourceContainerId = null;
		let sourceIndex = -1;
		if (loc && loc.parent && loc.parent.type === 'columns') {
			wasChild = true;
			sourceContainerId = loc.parent.id;
			sourceIndex = loc.index;
			const rs = layoutColumnChildren(loc.parent);
			rect = rs.find((r) => r.id === node.id) || getRect(node);
		} else {
			rect = getRect(node);
		}
		editor.drag = {
			kind: 'move',
			type: node.type,
			nodeId: node.id,
			startClientX: e.clientX,
			startClientY: e.clientY,
			clientX: e.clientX,
			clientY: e.clientY,
			pointer: p,
			moved: false,
			cand: { x: rect.x, y: rect.y, w: rect.w, h: rect.h },
			guides: [],
			valid: true,
			reason: '',
			nest: false,
			containerId: null,
			insertIndex: 0,
			grabDX: p.x - rect.x,
			grabDY: p.y - rect.y,
			wasChild,
			sourceContainerId,
			sourceIndex
		};
		document.body.classList.add('dragging-active');
		window.addEventListener('pointermove', onMove);
		window.addEventListener('pointerup', onUp);
		window.addEventListener('pointercancel', onCancel);
	}

	function onMove(e) {
		const s = editor.drag;
		if (!s || !api) return;
		s.clientX = e.clientX;
		s.clientY = e.clientY;
		const p = api.toDesign(e.clientX, e.clientY);
		s.pointer = p;
		if (Math.hypot(e.clientX - s.startClientX, e.clientY - s.startClientY) > 4) s.moved = true;

		// 1) 是否悬停在分栏容器投放区（拖动容器自身时排除自己）
		const hit = findContainerAtPoint(editor.schema, p.x, p.y);
		const selfContainer = s.kind === 'move' && s.type === 'columns' ? s.nodeId : null;
		const containerHit = hit && hit.node.id !== selfContainer ? hit : null;

		if (containerHit) {
			s.nest = true;
			s.containerId = containerHit.node.id;
			s.insertIndex = insertionIndexAt(containerHit.node, p.x);
			s.guides = [];
			s.valid = true;
			s.reason = '';
			return;
		}

		// 2) 画布自由落点：吸附 + 重叠检测
		s.nest = false;
		s.containerId = null;
		const base =
			s.kind === 'new'
				? { x: snap(p.x - s.cand.w / 2), y: snap(p.y - 20), w: s.cand.w, h: s.cand.h }
				: { x: snap(p.x - s.grabDX), y: snap(p.y - s.grabDY), w: s.cand.w, h: s.cand.h };

		const others = api.rootRects(s.kind === 'move' ? s.nodeId : null);
		const res = snapCandidateRect(base, others);
		// 底部钳制到画布高度内
		const maxH = api.designH ? api.designH() : 4000;
		res.y = Math.min(res.y, Math.max(PAD, maxH - base.h));
		s.cand = { x: res.x, y: snap(res.y), w: base.w, h: base.h };
		s.guides = res.guides;

		const overlap = others.find((r) => rectsOverlap(s.cand, r));
		if (overlap) {
			s.valid = false;
			s.reason = `与「${overlap.title || TYPE_META[overlap.type]?.label || '相邻控件'}」位置重叠`;
		} else {
			s.valid = true;
			s.reason = '';
		}
	}

	function commitRoot(s) {
		if (s.kind === 'new') {
			const widthPct = Math.round((s.cand.w / CONTENT_W) * 100);
			const node = createNode(s.type, { width: widthPct, x: s.cand.x, y: s.cand.y });
			editor.schema.nodes.push(node);
			selectNode(node.id);
			editor.schema.updatedAt = new Date().toISOString();
			return node;
		}
		const node = findNode(editor.schema, s.nodeId);
		if (!node) return null;
		if (s.wasChild) {
			// 从分栏中拖出到画布：先从原容器移除，再作为根节点放入
			removeNodeById(editor.schema, node.id);
			node.width = Math.round((s.cand.w / CONTENT_W) * 100);
			node.x = s.cand.x;
			node.y = s.cand.y;
			editor.schema.nodes.push(node);
		} else {
			node.x = s.cand.x;
			node.y = s.cand.y;
		}
		selectNode(node.id);
		editor.schema.updatedAt = new Date().toISOString();
		return node;
	}

	function commitNest(s) {
		const col = findNode(editor.schema, s.containerId);
		if (!col || col.type !== 'columns') return null;
		let index = s.insertIndex;
		if (s.kind === 'new') {
			const node = createNode(s.type, { width: 100 });
			insertIntoContainer(editor.schema, node, col.id, index);
			selectNode(node.id);
			editor.schema.updatedAt = new Date().toISOString();
			return node;
		}
		const node = findNode(editor.schema, s.nodeId);
		if (!node) return null;
		removeNodeById(editor.schema, node.id);
		// 同一容器内移动时，移除会改变插入下标
		if (s.sourceContainerId === col.id && s.sourceIndex >= 0 && s.sourceIndex < index) index -= 1;
		if (s.wasChild && s.sourceContainerId && s.sourceContainerId !== col.id) {
			// 跨容器：宽度权重保留
		}
		node.width = Number(node.width) > 0 ? node.width : 100;
		insertIntoContainer(editor.schema, node, col.id, index);
		selectNode(node.id);
		editor.schema.updatedAt = new Date().toISOString();
		return node;
	}

	function onUp(e) {
		const s = editor.drag;
		detach();
		document.body.classList.remove('dragging-active');
		endMoved = s ? s.moved : false;
		if (!s) return;

		if (!s.moved) {
			editor.drag = null;
			return; // 视为点击（选择已在 pointerdown 处理）
		}

		const overSurface = api && api.isOverSurface(e.clientX, e.clientY);
		if (s.nest && s.containerId) {
			commitNest(s);
		} else if (!overSurface) {
			toast('请把控件拖到画布区域内再松开', 'warning', 3000);
		} else if (s.valid) {
			commitRoot(s);
		} else {
			toast(`放置被拦住：${s.reason || '控件之间不能重叠'}，请拖动到空白位置`, 'error', 4400);
		}
		editor.drag = null;
	}

	function onCancel() {
		detach();
		document.body.classList.remove('dragging-active');
		endMoved = false;
		editor.drag = null;
	}

	function cancel() {
		if (editor.drag) onCancel();
	}

	function detach() {
		window.removeEventListener('pointermove', onMove);
		window.removeEventListener('pointerup', onUp);
		window.removeEventListener('pointercancel', onCancel);
	}

	return { setApi, beginNew, beginMove, cancel, lastDragMoved, resetDragFlag };
}

export const dnd = createDndController();
