<script>
	import Icon from './Icon.svelte';
	import { editor } from '../builder/editor.svelte.js';

	function openPreview() {
		editor.previewResult = null;
		editor.previewSubmitted = false;
		editor.previewOpen = true;
	}
	function openVersions() {
		editor.versionsOpen = true;
	}
	function openCompare() {
		if (!editor.compareAId && editor.versions[0]) editor.compareAId = editor.versions[0].id;
		if (!editor.compareBId && editor.versions.length) editor.compareBId = editor.versions[editor.versions.length - 1].id;
		editor.compareOpen = true;
	}
	function openExport() {
		editor.exportResult = null;
		editor.exportOpen = true;
	}
</script>

<header class="topbar">
	<div class="brand">
		<span class="brand-mark"><Icon name="layers" size={20} /></span>
		<div class="brand-text">
			<h1>同人展摊位申请页搭建器</h1>
			<p>运营组拖拽拼页面 · 绑定摊位单字段 · 多版本对比 · 一键导出</p>
		</div>
	</div>

	<div class="top-actions">
		<span class="save-state" title="当前稿自动保存在浏览器本地">
			<span class="save-dot"></span>
			{editor.lastSavedAt ? `已自动保存 ${editor.lastSavedAt}` : '自动保存已开启'}
		</span>
		<button class="btn" onclick={openVersions} data-testid="open-versions">
			<Icon name="history" size={16} />
			版本管理
			<span class="count-badge">{editor.versions.length}</span>
		</button>
		<button class="btn" onclick={openCompare} data-testid="open-compare">
			<Icon name="compare" size={16} />
			版本对比
		</button>
		<button class="btn" onclick={openPreview} data-testid="open-preview">
			<Icon name="eye" size={16} />
			预览 / 提交
		</button>
		<button class="btn btn-primary" onclick={openExport} data-testid="open-export">
			<Icon name="download" size={16} />
			导出源码
		</button>
	</div>
</header>

<style>
	.topbar {
		grid-area: top;
		height: var(--topbar-h);
		background: rgba(255, 255, 255, 0.92);
		backdrop-filter: blur(8px);
		border-bottom: 1px solid var(--border);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 0 18px;
		z-index: 50;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 12px;
		min-width: 0;
	}
	.brand-mark {
		width: 38px;
		height: 38px;
		border-radius: 11px;
		background: linear-gradient(135deg, var(--accent), #8a7bf2);
		color: #fff;
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow: 0 4px 12px rgba(91, 91, 214, 0.4);
		flex: none;
	}
	.brand-text {
		min-width: 0;
	}
	.brand-text h1 {
		font-size: 16.5px;
		font-weight: 800;
		letter-spacing: 0.3px;
		white-space: nowrap;
	}
	.brand-text p {
		font-size: 11.5px;
		color: var(--text-3);
		margin-top: 2px;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.top-actions {
		display: flex;
		align-items: center;
		gap: 9px;
		flex: none;
	}
	.save-state {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 12px;
		color: var(--text-3);
		margin-right: 4px;
		white-space: nowrap;
	}
	.save-dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--success);
		box-shadow: 0 0 0 3px var(--success-soft);
	}
	.count-badge {
		min-width: 19px;
		height: 19px;
		padding: 0 5px;
		border-radius: 999px;
		background: var(--accent-soft);
		color: var(--accent-strong);
		font-size: 11px;
		font-weight: 700;
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}
	@media (max-width: 1280px) {
		.save-state {
			display: none;
		}
		.brand-text p {
			display: none;
		}
	}
	@media (max-width: 1024px) {
		.topbar {
			flex-wrap: wrap;
			height: auto;
			padding: 8px 14px;
		}
	}
</style>
