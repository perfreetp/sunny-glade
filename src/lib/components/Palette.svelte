<script>
	import Icon from './Icon.svelte';
	import { editor, toast } from '../builder/editor.svelte.js';
	import { dnd } from '../builder/dnd.js';
	import { PALETTE_ORDER, TYPE_META, createNode, PAD, snap } from '../builder/schema.js';

	function onItemPointerDown(type, e) {
		dnd.beginNew(type, e);
	}

	/** 点击（非拖拽）也可添加：放到画布中前部的级联位置 */
	function onClickAdd(type, e) {
		if (dnd.lastDragMoved()) {
			dnd.resetDragFlag();
			return;
		}
		const count = editor.schema.nodes.length;
		const pct = type === 'text' || type === 'select' || type === 'radio' || type === 'date' ? 50 : 100;
		const x = snap(PAD + 32 + (count % 4) * 26);
		const y = snap(PAD + 32 + (count % 6) * 26);
		const node = createNode(type, { width: pct, x, y });
		editor.schema.nodes.push(node);
		editor.selectedId = node.id;
		editor.schema.updatedAt = new Date().toISOString();
		toast(`已添加「${TYPE_META[type].label}」，可拖动调整位置`, 'success', 2000);
	}
</script>

<aside class="palette">
	<div class="panel-head">
		<div>
			<h2>组件栏</h2>
			<p>拖入画布，或点击直接添加</p>
		</div>
		<span class="head-icon"><Icon name="layers" size={18} /></span>
	</div>

	<div class="palette-list">
		{#each PALETTE_ORDER as type (type)}
			<button
				type="button"
				class="palette-item"
				data-palette-type={type}
				onpointerdown={(e) => onItemPointerDown(type, e)}
				onclick={(e) => onClickAdd(type, e)}
				title={`拖动或点击添加「${TYPE_META[type].label}」`}
			>
				<span class="palette-ico ico-{type}">
					<Icon name={TYPE_META[type].icon} size={19} />
				</span>
				<span class="palette-text">
					<b>{TYPE_META[type].label}</b>
					<small>{TYPE_META[type].desc}</small>
				</span>
				<Icon name="grip" size={16} class="palette-grip" />
			</button>
		{/each}
	</div>

	<div class="palette-tips">
		<div class="tip-row">
			<Icon name="grid" size={15} />
			<span>拖动时显示落点线，自动吸附网格与相邻控件边缘</span>
		</div>
		<div class="tip-row">
			<Icon name="columns" size={15} />
			<span>拖进「分栏容器」即可嵌套，子控件按比例排列</span>
		</div>
		<div class="tip-row warn">
			<Icon name="warn" size={15} />
			<span>控件重叠会被拦住并弹出提示</span>
		</div>
	</div>
</aside>

<style>
	.palette {
		grid-area: palette;
		background: var(--surface);
		border-right: 1px solid var(--border);
		display: flex;
		flex-direction: column;
		min-height: 0;
		overflow: hidden;
	}
	.panel-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16px 16px 12px;
		border-bottom: 1px solid var(--border);
		flex: none;
	}
	.panel-head h2 {
		font-size: 15px;
		font-weight: 700;
	}
	.panel-head p {
		font-size: 11.5px;
		color: var(--text-3);
		margin-top: 3px;
	}
	.head-icon {
		width: 34px;
		height: 34px;
		border-radius: 9px;
		background: var(--accent-soft);
		color: var(--accent);
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.palette-list {
		padding: 14px 12px;
		display: flex;
		flex-direction: column;
		gap: 9px;
		overflow-y: auto;
		flex: 1;
		min-height: 0;
	}
	.palette-item {
		display: flex;
		align-items: center;
		gap: 11px;
		width: 100%;
		padding: 10px 11px;
		border: 1px solid var(--border);
		border-radius: 11px;
		background: var(--surface);
		text-align: left;
		cursor: grab;
		transition: all 0.15s ease;
		touch-action: none;
		user-select: none;
	}
	.palette-item:hover {
		border-color: var(--accent-line);
		background: linear-gradient(135deg, #fbfbff, var(--accent-soft));
		transform: translateY(-1px);
		box-shadow: 0 5px 14px rgba(91, 91, 214, 0.12);
	}
	.palette-item:active {
		cursor: grabbing;
		transform: scale(0.985);
	}
	.palette-ico {
		width: 38px;
		height: 38px;
		border-radius: 10px;
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
		background: var(--accent-soft);
		color: var(--accent-strong);
	}
	.ico-select {
		background: #e8f2fc;
		color: #2f7fd1;
	}
	.ico-radio {
		background: #e6f7ef;
		color: #1f9d63;
	}
	.ico-date {
		background: #fdf3e3;
		color: #d9831f;
	}
	.ico-image {
		background: #f3efff;
		color: #7a4fd6;
	}
	.ico-note {
		background: #eef0f8;
		color: #555c78;
	}
	.ico-columns {
		background: #fdecea;
		color: #d4524a;
	}
	.palette-text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.palette-text b {
		font-size: 13.5px;
		font-weight: 600;
		color: var(--text);
	}
	.palette-text small {
		font-size: 11.5px;
		color: var(--text-3);
	}
	.palette-grip {
		color: #c3c8e0;
		flex: none;
	}
	.palette-item:hover .palette-grip {
		color: var(--accent-line);
	}
	.palette-tips {
		flex: none;
		padding: 12px 16px 16px;
		border-top: 1px solid var(--border);
		background: var(--surface-2);
		display: flex;
		flex-direction: column;
		gap: 9px;
	}
	.tip-row {
		display: flex;
		gap: 8px;
		align-items: flex-start;
		font-size: 11.5px;
		line-height: 1.5;
		color: var(--text-2);
	}
	.tip-row .ico {
		color: var(--accent);
		margin-top: 1px;
		flex: none;
	}
	.tip-row.warn .ico {
		color: var(--warning);
	}
</style>
