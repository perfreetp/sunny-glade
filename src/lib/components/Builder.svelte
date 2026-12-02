<script>
	import { onMount } from 'svelte';
	import TopBar from './TopBar.svelte';
	import Palette from './Palette.svelte';
	import Canvas from './Canvas.svelte';
	import PropertyPanel from './PropertyPanel.svelte';
	import Toasts from './Toasts.svelte';
	import PreviewModal from './PreviewModal.svelte';
	import VersionsModal from './VersionsModal.svelte';
	import CompareModal from './CompareModal.svelte';
	import ExportModal from './ExportModal.svelte';
	import { editor, initEditor, persistCurrent, deleteNodeById } from '../builder/editor.svelte.js';
	import { dnd } from '../builder/dnd.js';

	// 纯客户端页面（+page.js 已关闭 SSR），初始化本地持久化状态
	initEditor();

	let saveTimer = null;
	$effect(() => {
		// 读取整个 schema 以建立深度依赖；变更后防抖写入 localStorage
		const snapshot = JSON.stringify(editor.schema);
		void snapshot;
		if (!editor.initialized) return;
		clearTimeout(saveTimer);
		saveTimer = setTimeout(() => persistCurrent(), 400);
		return () => clearTimeout(saveTimer);
	});

	function anyModalOpen() {
		return editor.previewOpen || editor.versionsOpen || editor.compareOpen || editor.exportOpen;
	}

	onMount(() => {
		const onKeyDown = (e) => {
			const target = e.target;
			const tag = (target?.tagName || '').toLowerCase();
			const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable;

			if (e.key === 'Escape') {
				dnd.cancel();
				if (editor.exportOpen) editor.exportOpen = false;
				else if (editor.compareOpen) editor.compareOpen = false;
				else if (editor.versionsOpen) editor.versionsOpen = false;
				else if (editor.previewOpen) editor.previewOpen = false;
				else editor.selectedId = null;
				return;
			}

			if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && editor.selectedId && !anyModalOpen()) {
				e.preventDefault();
				deleteNodeById(editor.selectedId);
			}
		};
		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown);
	});
</script>

<div class="app-shell">
	<TopBar />
	<Palette />
	<Canvas />
	<PropertyPanel />

	<Toasts />

	{#if editor.previewOpen}
		<PreviewModal />
	{/if}
	{#if editor.versionsOpen}
		<VersionsModal />
	{/if}
	{#if editor.compareOpen}
		<CompareModal />
	{/if}
	{#if editor.exportOpen}
		<ExportModal />
	{/if}
</div>

<style>
	.app-shell {
		height: 100vh;
		width: 100vw;
		display: grid;
		grid-template-columns: var(--palette-w) minmax(0, 1fr) var(--props-w);
		grid-template-rows: var(--topbar-h) minmax(0, 1fr);
		grid-template-areas:
			'top top top'
			'palette canvas props';
		background: var(--bg);
		overflow: hidden;
	}
	@media (max-width: 1280px) {
		.app-shell {
			--palette-w: 224px;
			--props-w: 286px;
		}
	}
	@media (max-width: 1024px) {
		.app-shell {
			grid-template-columns: 200px minmax(0, 1fr) 260px;
		}
	}
</style>
