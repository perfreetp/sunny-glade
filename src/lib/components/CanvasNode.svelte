<script>
	import Icon from './Icon.svelte';
	import FieldControl from './FieldControl.svelte';
	import CanvasNode from './CanvasNode.svelte';
	import { editor, selectNode, deleteNodeById, duplicateSelected } from '../builder/editor.svelte.js';
	import { dnd } from '../builder/dnd.js';
	import { getRect, nodeWidth, TYPE_META, FIELD_MAP } from '../builder/schema.js';

	let { node, embedded = false } = $props();

	const selected = $derived(editor.selectedId === node.id);
	const isDragSource = $derived(editor.drag?.kind === 'move' && editor.drag.nodeId === node.id);
	const dragTargetHere = $derived(editor.drag?.nest && editor.drag.containerId === node.id);
	const insertIndex = $derived(dragTargetHere ? editor.drag.insertIndex : -1);

	const rect = $derived(getRect(node));
	const rootStyle = $derived(
		embedded
			? `flex-grow:${Math.max(1, Number(node.width) || 100)};flex-basis:0;min-width:0;`
			: `left:${rect.x}px;top:${rect.y}px;width:${nodeWidth(node)}px;`
	);

	function onCardPointerDown(e) {
		if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
		if (e.target.closest('.cnode-actions')) return;
		selectNode(node.id);
		dnd.beginMove(node, e, { embedded });
	}

	function onHeadPointerDown(e) {
		if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
		if (e.target.closest('.cnode-actions')) return;
		e.stopPropagation();
		selectNode(node.id);
		dnd.beginMove(node, e, { embedded: false });
	}

	function onClickCard(e) {
		e.stopPropagation();
		selectNode(node.id);
	}

	function stop(e) {
		e.stopPropagation();
	}

	function onDelete(e) {
		stop(e);
		deleteNodeById(node.id);
	}
	function onDuplicate(e) {
		stop(e);
		selectNode(node.id);
		duplicateSelected();
	}
</script>

{#if node.type === 'columns'}
	<div
		class="cnode cnode-col {selected ? 'selected' : ''} {isDragSource ? 'drag-source' : ''} {dragTargetHere ? 'drop-target' : ''} {embedded ? 'embedded' : ''}"
		style={rootStyle}
		onclick={onClickCard}
	>
		<div class="col-head" onpointerdown={onHeadPointerDown} title="拖动我移动整个分栏容器">
			<Icon name="grip" size={15} class="grip" />
			<Icon name="columns" size={16} class="col-head-ico" />
			<span class="col-title">{node.title || '分栏容器'}</span>
			<span class="badge gray">{(node.children || []).length} 个子控件</span>
			<div class="cnode-actions" onpointerdown={stop}>
				<button class="icon-btn" title="复制容器" onclick={onDuplicate}><Icon name="copy" size={15} /></button>
				<button class="icon-btn danger" title="删除容器（含子控件）" onclick={onDelete}><Icon name="trash" size={15} /></button>
			</div>
		</div>
		<div class="col-body">
			{#each node.children || [] as child, i (child.id)}
				{#if insertIndex === i}
					<div class="insert-line" data-insert-index={i}><span class="insert-flag">放到这里</span></div>
				{/if}
				<CanvasNode node={child} embedded={true} />
			{/each}
			{#if insertIndex === (node.children || []).length}
				<div class="insert-line" data-insert-index={(node.children || []).length}><span class="insert-flag">放到这里</span></div>
			{/if}
			{#if (node.children || []).length === 0 && !dragTargetHere}
				<div class="col-empty">
					<Icon name="columns" size={20} />
					<span>把左侧控件拖到这里，子控件按宽度比例横向排列</span>
				</div>
			{/if}
			{#if dragTargetHere && (node.children || []).length === 0}
				<div class="col-empty active">
					<Icon name="plus" size={18} />
					<span>松开即可放入分栏</span>
				</div>
			{/if}
		</div>
	</div>
{:else}
	<div
		class="cnode cnode-field type-{node.type} {selected ? 'selected' : ''} {isDragSource ? 'drag-source' : ''} {embedded ? 'embedded' : ''}"
		style={rootStyle}
		onpointerdown={onCardPointerDown}
		onclick={onClickCard}
		title="拖动移动 · 点击选中"
		data-node-id={node.id}
		data-node-type={node.type}
	>
		<div class="cnode-bar" class:show={selected}>
			<span class="cnode-type">
				<Icon name={TYPE_META[node.type].icon} size={13} />
				{TYPE_META[node.type].label}
			</span>
			{#if node.bind}
				<span class="badge"><Icon name="link" size={11} />{FIELD_MAP[node.bind]?.label || node.bind}</span>
			{/if}
			<div class="cnode-actions" onpointerdown={stop}>
				<button class="icon-btn" title="复制控件" onclick={onDuplicate}><Icon name="copy" size={14} /></button>
				<button class="icon-btn danger" title="删除控件" onclick={onDelete}><Icon name="trash" size={14} /></button>
			</div>
		</div>
		<FieldControl {node} mode="design" />
	</div>
{/if}

<style>
	.cnode {
		position: absolute;
		background: var(--surface);
		border: 1.5px solid var(--border);
		border-radius: 12px;
		padding: 14px 16px;
		box-shadow: var(--shadow-sm);
		transition: border-color 0.14s, box-shadow 0.14s, opacity 0.14s;
		contain: layout;
	}
	.cnode-field {
		cursor: grab;
		touch-action: none;
	}
	.cnode-field:active {
		cursor: grabbing;
	}
	.cnode:hover {
		border-color: var(--accent-line);
		box-shadow: 0 4px 16px rgba(91, 91, 214, 0.12);
		z-index: 5;
	}
	.cnode.selected {
		border-color: var(--accent);
		box-shadow: 0 0 0 3px rgba(91, 91, 214, 0.16), 0 8px 22px rgba(91, 91, 214, 0.16);
		z-index: 8;
	}
	.cnode.drag-source {
		opacity: 0.32;
	}
	.cnode.embedded {
		position: relative;
		padding: 10px 12px;
		border-radius: 10px;
		align-self: flex-start;
	}
	.cnode.embedded .cnode-bar {
		top: -11px;
	}

	/* 悬浮工具条 */
	.cnode-bar {
		position: absolute;
		top: -13px;
		right: 12px;
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 3px 5px 3px 8px;
		background: #2a2f4a;
		border-radius: 999px;
		box-shadow: var(--shadow-md);
		opacity: 0;
		transform: translateY(4px);
		pointer-events: none;
		transition: opacity 0.14s, transform 0.14s;
		z-index: 20;
		white-space: nowrap;
	}
	.cnode:hover .cnode-bar,
	.cnode.selected .cnode-bar,
	.cnode-bar.show {
		opacity: 1;
		transform: translateY(0);
		pointer-events: auto;
	}
	.cnode-type {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 11px;
		font-weight: 600;
		color: #cfd3f5;
	}
	.cnode-bar .badge {
		background: rgba(255, 255, 255, 0.14);
		color: #e6e8ff;
	}
	.cnode-actions {
		display: flex;
		align-items: center;
		gap: 2px;
	}
	.cnode-bar .icon-btn {
		width: 24px;
		height: 24px;
		color: #b9bde4;
	}
	.cnode-bar .icon-btn:hover {
		background: rgba(255, 255, 255, 0.16);
		color: #fff;
	}
	.cnode-bar .icon-btn.danger:hover {
		background: rgba(224, 72, 62, 0.85);
		color: #fff;
	}

	/* 分栏容器 */
	.cnode-col {
		padding: 0;
		overflow: visible;
		background: linear-gradient(180deg, #fbfbff, #f6f7fd);
		border-style: dashed;
		border-color: var(--accent-line);
		touch-action: none;
	}
	.cnode-col.selected {
		border-style: solid;
	}
	.cnode-col.drop-target {
		border-color: var(--accent);
		border-style: solid;
		box-shadow: 0 0 0 4px rgba(91, 91, 214, 0.14);
	}
	.col-head {
		display: flex;
		align-items: center;
		gap: 7px;
		height: 40px;
		padding: 0 12px;
		border-bottom: 1px dashed var(--border);
		cursor: grab;
		border-radius: 12px 12px 0 0;
	}
	.col-head:active {
		cursor: grabbing;
	}
	.col-head .grip {
		color: var(--text-3);
		cursor: grab;
	}
	.col-head-ico {
		color: var(--accent);
	}
	.col-title {
		font-size: 13px;
		font-weight: 700;
		color: var(--text);
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.col-head .badge {
		flex: none;
	}
	.col-head .cnode-actions {
		margin-left: auto;
	}
	.col-body {
		display: flex;
		flex-direction: row;
		align-items: stretch;
		gap: 12px;
		padding: 14px;
		min-height: 96px;
		position: relative;
	}
	.col-empty {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: 80px;
		border: 1.5px dashed var(--border-strong);
		border-radius: 10px;
		color: var(--text-3);
		font-size: 12.5px;
		text-align: center;
		padding: 12px;
		background: rgba(255, 255, 255, 0.6);
	}
	.col-empty.active {
		border-color: var(--accent);
		color: var(--accent-strong);
		background: var(--accent-soft);
	}

	/* 插入指示线 */
	.insert-line {
		position: relative;
		width: 4px;
		flex: none;
		align-self: stretch;
		border-radius: 4px;
		background: var(--accent);
		box-shadow: 0 0 0 2px rgba(91, 91, 214, 0.18), 0 0 12px rgba(91, 91, 214, 0.7);
		z-index: 15;
		animation: insert-pulse 0.9s ease-in-out infinite;
	}
	.insert-flag {
		position: absolute;
		top: -26px;
		left: 50%;
		transform: translateX(-50%);
		background: var(--accent);
		color: #fff;
		font-size: 11px;
		font-weight: 600;
		padding: 3px 8px;
		border-radius: 999px;
		white-space: nowrap;
		box-shadow: var(--shadow-sm);
	}
	@keyframes insert-pulse {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.55;
		}
	}
</style>
