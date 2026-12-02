<script>
	import { onMount, onDestroy } from 'svelte';
	import CanvasNode from './CanvasNode.svelte';
	import Icon from './Icon.svelte';
	import { editor } from '../builder/editor.svelte.js';
	import { dnd } from '../builder/dnd.js';
	import { DESIGN_W, GRID, TYPE_META, canvasHeight, getRect } from '../builder/schema.js';

	let scrollEl;
	let surfaceEl;
	let scale = $state(0.8);
	let ro = null;

	const designH = $derived(canvasHeight(editor.schema));
	const drag = $derived(editor.drag);

	function updateScale() {
		if (!scrollEl) return;
		const avail = scrollEl.clientWidth - 48;
		scale = Math.min(1, Math.max(0.42, avail / DESIGN_W));
	}

	function toDesign(clientX, clientY) {
		const r = surfaceEl.getBoundingClientRect();
		return {
			x: ((clientX - r.left) / r.width) * DESIGN_W,
			y: ((clientY - r.top) / r.height) * designH
		};
	}

	function isOverSurface(clientX, clientY) {
		const r = surfaceEl.getBoundingClientRect();
		return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
	}

	function rootRects(excludeId) {
		return editor.schema.nodes
			.filter((n) => n.id !== excludeId)
			.map((n) => ({ ...getRect(n), title: n.title || TYPE_META[n.type]?.label || '控件', type: n.type }));
	}

	onMount(() => {
		updateScale();
		ro = new ResizeObserver(updateScale);
		ro.observe(scrollEl);
		dnd.setApi({ toDesign, isOverSurface, rootRects, designH: () => designH });
		return () => {
			ro?.disconnect();
			dnd.setApi(null);
		};
	});

	const gridMinor = `linear-gradient(to right, rgba(91,91,214,0.055) 1px, transparent 1px), linear-gradient(to bottom, rgba(91,91,214,0.055) 1px, transparent 1px)`;
	const gridMajor = `linear-gradient(to right, rgba(91,91,214,0.13) 1px, transparent 1px), linear-gradient(to bottom, rgba(91,91,214,0.13) 1px, transparent 1px)`;
</script>

<div class="canvas-scroll" bind:this={scrollEl}>
	<div class="canvas-sizer" style="width:{DESIGN_W * scale}px;height:{designH * scale}px;">
		<div
			class="canvas-surface"
			bind:this={surfaceEl}
			style="width:{DESIGN_W}px;height:{designH}px;transform:scale({scale});"
		>
			<div
				class="grid-layer"
				style="background-image:{gridMinor};background-size:{GRID}px {GRID}px;"
			></div>
			<div
				class="grid-layer grid-major"
				style="background-image:{gridMajor};background-size:{GRID * 6}px {GRID * 6}px;"
			></div>

			<!-- 画布上的控件 -->
			{#each editor.schema.nodes as node (node.id)}
				<CanvasNode {node} embedded={false} />
			{/each}

			<!-- 空画布提示 -->
			{#if editor.schema.nodes.length === 0}
				<div class="canvas-empty">
					<Icon name="layers" size={40} />
					<h3>空白画布</h3>
					<p>从左侧组件栏拖拽控件到这里开始搭建</p>
				</div>
			{/if}

			<!-- 吸附参考线 -->
			{#if drag && !drag.nest}
				<div class="guide-layer">
					{#each drag.guides || [] as g, i (i + '-' + g.axis + '-' + g.pos)}
						{#if g.axis === 'v'}
							<div class="guide guide-v" style="left:{g.pos}px;height:{designH}px;">
								<span class="guide-tag">{g.label} · {g.pos}</span>
							</div>
						{:else}
							<div class="guide guide-h" style="top:{g.pos}px;width:{DESIGN_W}px;">
								<span class="guide-tag">{g.label} · {g.pos}</span>
							</div>
						{/if}
					{/each}

					<!-- 落点候选框 -->
					{#if drag.cand}
						<div
							class="drop-cand {drag.valid ? 'ok' : 'bad'}"
							style="left:{drag.cand.x}px;top:{drag.cand.y}px;width:{drag.cand.w}px;height:{drag.cand.h}px;"
						>
							<span class="drop-cand-label">
								<Icon name={TYPE_META[drag.type]?.icon || 'text'} size={13} />
								{drag.kind === 'new' ? `放置「${TYPE_META[drag.type]?.label}」` : `移动「${editor.schema.nodes.find((n) => n.id === drag.nodeId)?.title || '控件'}」`}
								{#if !drag.valid}<em class="cand-reason">{drag.reason}</em>{/if}
							</span>
						</div>
					{/if}
				</div>
			{/if}
		</div>
	</div>

	<!-- 画布状态条 -->
	<div class="canvas-status">
		<span class="cs-item"><Icon name="grid" size={13} /> 网格 {GRID}px</span>
		<span class="cs-item">缩放 {Math.round(scale * 100)}%</span>
		<span class="cs-item">{editor.schema.nodes.length} 个顶层控件</span>
		<span class="cs-spacer"></span>
		<span class="cs-tip">拖动控件时显示落点线并吸附网格 / 相邻边 · 重叠会被拦截</span>
	</div>
</div>

<style>
	.canvas-scroll {
		grid-area: canvas;
		flex: 1;
		min-width: 0;
		min-height: 0;
		overflow: auto;
		position: relative;
		background: var(--bg-canvas);
		padding: 28px 24px 64px;
	}
	.canvas-sizer {
		position: relative;
		margin: 0 auto;
	}
	.canvas-surface {
		position: absolute;
		top: 0;
		left: 0;
		transform-origin: top left;
		background: #fbfcff;
		border: 1px solid var(--border);
		border-radius: 14px;
		box-shadow: 0 10px 40px rgba(31, 36, 55, 0.1);
		overflow: visible;
	}
	.grid-layer {
		position: absolute;
		inset: 0;
		border-radius: 14px;
		pointer-events: none;
	}
	.grid-major {
		opacity: 0.9;
	}
	.canvas-empty {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 10px;
		color: var(--text-3);
		pointer-events: none;
	}
	.canvas-empty h3 {
		font-size: 18px;
		color: var(--text-2);
	}
	.canvas-empty p {
		font-size: 13.5px;
	}

	/* 参考线与落点 */
	.guide-layer {
		position: absolute;
		inset: 0;
		pointer-events: none;
		z-index: 40;
	}
	.guide {
		position: absolute;
		pointer-events: none;
	}
	.guide-v {
		top: 0;
		width: 0;
		border-left: 1.5px dashed var(--danger);
		filter: drop-shadow(0 0 3px rgba(224, 72, 62, 0.55));
	}
	.guide-h {
		left: 0;
		height: 0;
		border-top: 1.5px dashed var(--danger);
		filter: drop-shadow(0 0 3px rgba(224, 72, 62, 0.55));
	}
	.guide-tag {
		position: absolute;
		top: 6px;
		left: 6px;
		background: var(--danger);
		color: #fff;
		font-size: 10.5px;
		font-weight: 600;
		padding: 2px 7px;
		border-radius: 999px;
		white-space: nowrap;
		box-shadow: var(--shadow-sm);
	}
	.guide-h .guide-tag {
		top: auto;
		bottom: 6px;
	}
	.drop-cand {
		position: absolute;
		border-radius: 12px;
		display: flex;
		align-items: flex-start;
		justify-content: center;
		padding-top: 8px;
		pointer-events: none;
		z-index: 41;
		transition: background 0.1s, border-color 0.1s;
	}
	.drop-cand.ok {
		border: 2px solid var(--success);
		background: rgba(31, 157, 99, 0.08);
		box-shadow: 0 0 0 3px rgba(31, 157, 99, 0.12);
	}
	.drop-cand.bad {
		border: 2px solid var(--danger);
		background: rgba(224, 72, 62, 0.1);
		box-shadow: 0 0 0 3px rgba(224, 72, 62, 0.14);
		animation: cand-shake 0.3s ease;
	}
	.drop-cand-label {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 12px;
		font-weight: 700;
		color: var(--success);
		background: #fff;
		border-radius: 999px;
		padding: 4px 12px;
		box-shadow: var(--shadow-md);
		max-width: 92%;
	}
	.drop-cand.bad .drop-cand-label {
		color: var(--danger-strong);
	}
	.cand-reason {
		font-style: normal;
		font-weight: 600;
		color: var(--danger);
		border-left: 1px solid #f0c4c0;
		padding-left: 8px;
		margin-left: 2px;
	}
	@keyframes cand-shake {
		0%,
		100% {
			transform: translateX(0);
		}
		25% {
			transform: translateX(-4px);
		}
		75% {
			transform: translateX(4px);
		}
	}

	/* 状态条 */
	.canvas-status {
		position: sticky;
		bottom: 14px;
		margin: 18px auto 0;
		width: fit-content;
		max-width: calc(100% - 48px);
		display: flex;
		align-items: center;
		gap: 14px;
		background: rgba(42, 47, 74, 0.92);
		color: #d6d9f2;
		font-size: 12px;
		padding: 8px 16px;
		border-radius: 999px;
		box-shadow: var(--shadow-md);
		backdrop-filter: blur(6px);
		z-index: 30;
	}
	.cs-item {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		white-space: nowrap;
	}
	.cs-spacer {
		flex: 1;
	}
	.cs-tip {
		color: #aab0d8;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	@media (max-width: 1100px) {
		.cs-tip {
			display: none;
		}
	}
</style>
