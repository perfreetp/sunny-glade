<script>
	import Modal from './Modal.svelte';
	import Icon from './Icon.svelte';
	import { editor, saveVersion, switchVersion, deleteVersion, openCompare, toast } from '../builder/editor.svelte.js';

	let newName = $state('');

	function close() {
		editor.versionsOpen = false;
	}

	function doSave() {
		const v = saveVersion(newName);
		newName = '';
		return v;
	}

	function fmtTime(ts) {
		const d = new Date(ts);
		const p = (n) => String(n).padStart(2, '0');
		return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
	}

	function countNodes(schema) {
		let n = 0;
		const walk = (arr) => arr.forEach((x) => {
			n += 1;
			if (x.children) walk(x.children);
		});
		walk(schema.nodes || []);
		return n;
	}

	function compareWith(v) {
		// 以当前选中版本为 B，最近另一个版本为 A
		const others = editor.versions.filter((x) => x.id !== v.id);
		openCompare(others[others.length - 1]?.id || v.id, v.id);
		toast(`正在对比「${others[others.length - 1]?.name || v.name}」与「${v.name}」`, 'info', 2200);
	}
</script>

<Modal title="页面版本管理" icon="history" size="" onClose={close}>
	{#snippet children()}
		<div class="version-save">
			<input
				class="input"
				type="text"
				placeholder="为当前页面起个版本名，例如：二审修改版 / 加了图片上传"
				bind:value={newName}
				onkeydown={(e) => e.key === 'Enter' && doSave()}
				data-testid="version-name-input"
			/>
			<button class="btn btn-primary" onclick={doSave} data-testid="save-version">
				<Icon name="plus" size={16} />保存当前为新版本
			</button>
		</div>
		<p class="hint" style="margin:-4px 0 16px">
			每个版本都是完整页面快照（控件、属性、绑定、嵌套结构），保存在浏览器本地；切换版本会把画布恢复为该快照，当前稿会自动留存。
		</p>

		<div class="version-list">
			{#each [...editor.versions].reverse() as v (v.id)}
				<div class="version-card" data-version-id={v.id}>
					<span class="version-ico"><Icon name="layers" size={20} /></span>
					<div class="version-info">
						<div class="version-name">{v.name}</div>
						<div class="version-meta">
							<Icon name="date" size={12} />{fmtTime(v.createdAt)}
							<span>·</span>
							<Icon name="grid" size={12} />{countNodes(v.schema)} 个控件
						</div>
					</div>
					<div class="version-actions">
						<button class="btn btn-sm btn-primary" onclick={() => switchVersion(v.id)} data-testid="switch-version">
							<Icon name="refresh" size={13} />切换到此版本
						</button>
						<button class="btn btn-sm" onclick={() => compareWith(v)}>
							<Icon name="compare" size={13} />对比
						</button>
						<button
							class="icon-btn danger"
							title="删除版本"
							onclick={() => {
								if (confirm(`确定删除版本「${v.name}」吗？`)) deleteVersion(v.id);
							}}
						><Icon name="trash" size={16} /></button>
					</div>
				</div>
			{/each}
			{#if editor.versions.length === 0}
				<div class="version-empty">还没有版本，点击上方按钮保存第一个版本。</div>
			{/if}
		</div>
	{/snippet}
</Modal>

<style>
	.version-save {
		display: flex;
		gap: 10px;
		margin-bottom: 10px;
	}
	.version-save .input {
		flex: 1;
		height: 38px;
	}
	.version-save .btn {
		height: 38px;
	}
	.version-list {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.version-card {
		display: flex;
		align-items: center;
		gap: 13px;
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 13px 15px;
		background: var(--surface);
		transition: border-color 0.15s, box-shadow 0.15s;
	}
	.version-card:hover {
		border-color: var(--accent-line);
		box-shadow: 0 4px 14px rgba(91, 91, 214, 0.1);
	}
	.version-ico {
		width: 42px;
		height: 42px;
		border-radius: 11px;
		background: var(--accent-soft);
		color: var(--accent-strong);
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
	}
	.version-info {
		flex: 1;
		min-width: 0;
	}
	.version-name {
		font-size: 14.5px;
		font-weight: 700;
		color: var(--text);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.version-meta {
		display: flex;
		align-items: center;
		gap: 5px;
		font-size: 12px;
		color: var(--text-3);
		margin-top: 4px;
		flex-wrap: wrap;
	}
	.version-actions {
		display: flex;
		align-items: center;
		gap: 7px;
		flex: none;
	}
	.version-empty {
		text-align: center;
		color: var(--text-3);
		padding: 40px 0;
		font-size: 13.5px;
	}
	@media (max-width: 720px) {
		.version-card {
			flex-wrap: wrap;
		}
		.version-actions {
			width: 100%;
			justify-content: flex-end;
		}
	}
</style>
