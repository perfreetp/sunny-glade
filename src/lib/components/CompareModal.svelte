<script>
	import Modal from './Modal.svelte';
	import Icon from './Icon.svelte';
	import FormRenderer from './FormRenderer.svelte';
	import { editor } from '../builder/editor.svelte.js';
	import { diffSchemas, summarizeDiff, TYPE_META } from '../builder/schema.js';

	function close() {
		editor.compareOpen = false;
	}

	const versionA = $derived(editor.versions.find((v) => v.id === editor.compareAId) || editor.versions[0] || null);
	const versionB = $derived(editor.versions.find((v) => v.id === editor.compareBId) || editor.versions[editor.versions.length - 1] || null);
	const entries = $derived(versionA && versionB ? diffSchemas(versionA.schema, versionB.schema) : []);
	const summary = $derived(summarizeDiff(entries));

	function fmtVal(v) {
		if (v === null || v === undefined || v === '') return '（空）';
		if (typeof v === 'boolean') return v ? '必填' : '非必填';
		if (Array.isArray(v)) return v.length ? v.join(' / ') : '（空）';
		if (typeof v === 'object') return JSON.stringify(v);
		return String(v);
	}

	function nodeTitle(e) {
		return e.node?.title || TYPE_META[e.node?.type]?.label || e.node?.type || '控件';
	}
</script>

<Modal title="版本对比" icon="compare" size="modal-xl" onClose={close}>
	{#snippet children()}
		<div class="compare-toolbar">
			<label class="ver-select">
				<span>版本 A（旧）</span>
				<select class="select" bind:value={editor.compareAId} data-testid="compare-a">
					{#each editor.versions as v (v.id)}
						<option value={v.id}>{v.name}</option>
					{/each}
				</select>
			</label>
			<Icon name="arrowRight" size={20} class="compare-arrow" />
			<label class="ver-select">
				<span>版本 B（新）</span>
				<select class="select" bind:value={editor.compareBId} data-testid="compare-b">
					{#each editor.versions as v (v.id)}
						<option value={v.id}>{v.name}</option>
					{/each}
				</select>
			</label>
			<div class="diff-summary">
				<span class="badge green">+ {summary.added} 新增</span>
				<span class="badge red">- {summary.removed} 删除</span>
				<span class="badge amber">~ {summary.changed} 修改</span>
			</div>
		</div>

		{#if versionA && versionB && versionA.id === versionB.id}
			<div class="same-hint">
				<Icon name="info" size={15} />
				当前选择的是同一个版本，请在两侧选择不同版本进行对比。
			</div>
		{/if}

		<!-- 字段级差异 -->
		<section class="diff-section">
			<h3 class="section-title">字段差异明细</h3>
			{#if entries.length === 0}
				<div class="diff-empty">
					<Icon name="success" size={26} />
					<p>两个版本的页面结构与属性完全一致，没有差异。</p>
				</div>
			{:else}
				<div class="diff-list">
					{#each entries as e (e.id + e.kind)}
						<div class="diff-card diff-{e.kind}" data-diff-kind={e.kind}>
							<div class="diff-card-head">
								<span class="diff-kind-tag">
									{#if e.kind === 'added'}<Icon name="plus" size={13} />新增控件
									{:else if e.kind === 'removed'}<Icon name="trash" size={13} />删除控件
									{:else}<Icon name="compare" size={13} />属性修改{/if}
								</span>
								<span class="diff-node-name">
									<Icon name={TYPE_META[e.node?.type]?.icon || 'text'} size={14} />
									{nodeTitle(e)}
									<small class="diff-type">{TYPE_META[e.node?.type]?.label}</small>
								</span>
							</div>
							{#if e.kind === 'changed'}
								<table class="diff-table">
									<thead>
										<tr><th>属性</th><th>版本 A</th><th></th><th>版本 B</th></tr>
									</thead>
									<tbody>
										{#each e.changes as c (c.field + c.label)}
											<tr>
												<td class="diff-field">{c.label}</td>
												<td class="diff-from">{fmtVal(c.from)}</td>
												<td class="diff-arrow"><Icon name="arrowRight" size={13} /></td>
												<td class="diff-to">{fmtVal(c.to)}</td>
											</tr>
										{/each}
									</tbody>
								</table>
							{:else}
								<p class="diff-note">
									{e.kind === 'added' ? '该控件存在于版本 B，版本 A 中没有。' : '该控件存在于版本 A，版本 B 中已删除。'}
									{#if e.node?.bind}<span class="badge">绑定 {e.node.bind}</span>{/if}
								</p>
							{/if}
						</div>
					{/each}
				</div>
			{/if}
		</section>

		<!-- 并排预览 -->
		<section class="preview-compare">
			<h3 class="section-title">并排页面预览</h3>
			<div class="compare-preview-grid">
				<div class="compare-pane">
					<div class="compare-pane-head"><span class="tag-a">A</span>{versionA?.name}</div>
					<div class="compare-pane-body">
						{#if versionA}
							<FormRenderer schema={versionA.schema} values={{}} errors={{}} interactive={false} showHeader={true} />
						{/if}
					</div>
				</div>
				<div class="compare-pane">
					<div class="compare-pane-head"><span class="tag-b">B</span>{versionB?.name}</div>
					<div class="compare-pane-body">
						{#if versionB}
							<FormRenderer schema={versionB.schema} values={{}} errors={{}} interactive={false} showHeader={true} />
						{/if}
					</div>
				</div>
			</div>
		</section>
	{/snippet}
</Modal>

<style>
	.compare-toolbar {
		display: flex;
		align-items: flex-end;
		gap: 12px;
		flex-wrap: wrap;
		margin-bottom: 16px;
	}
	.ver-select {
		display: flex;
		flex-direction: column;
		gap: 6px;
		flex: 1;
		min-width: 200px;
	}
	.ver-select span {
		font-size: 12px;
		font-weight: 700;
		color: var(--text-2);
	}
	.compare-arrow {
		color: var(--accent);
		margin-bottom: 9px;
		flex: none;
	}
	.diff-summary {
		display: flex;
		gap: 7px;
		margin-bottom: 2px;
		flex-wrap: wrap;
	}
	.same-hint {
		display: flex;
		align-items: center;
		gap: 8px;
		background: var(--warning-soft);
		color: var(--warning);
		font-size: 12.5px;
		font-weight: 600;
		padding: 10px 14px;
		border-radius: 9px;
		margin-bottom: 14px;
	}
	.section-title {
		font-size: 14.5px;
		font-weight: 800;
		margin: 22px 0 12px;
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.section-title:first-child {
		margin-top: 0;
	}
	.diff-empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		padding: 34px;
		color: var(--success);
		background: var(--success-soft);
		border-radius: 12px;
	}
	.diff-empty p {
		color: var(--text-2);
		font-size: 13.5px;
	}
	.diff-list {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.diff-card {
		border: 1px solid var(--border);
		border-left-width: 4px;
		border-radius: 11px;
		padding: 12px 14px;
		background: var(--surface);
	}
	.diff-added {
		border-left-color: var(--success);
		background: linear-gradient(90deg, var(--success-soft), #fff 30%);
	}
	.diff-removed {
		border-left-color: var(--danger);
		background: linear-gradient(90deg, var(--danger-soft), #fff 30%);
	}
	.diff-changed {
		border-left-color: var(--warning);
		background: linear-gradient(90deg, var(--warning-soft), #fff 26%);
	}
	.diff-card-head {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
		margin-bottom: 8px;
	}
	.diff-kind-tag {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 11.5px;
		font-weight: 700;
		padding: 3px 9px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.8);
		border: 1px solid var(--border);
		color: var(--text-2);
	}
	.diff-added .diff-kind-tag {
		color: var(--success);
	}
	.diff-removed .diff-kind-tag {
		color: var(--danger-strong);
	}
	.diff-changed .diff-kind-tag {
		color: var(--warning);
	}
	.diff-node-name {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 14px;
		font-weight: 700;
	}
	.diff-node-name .ico {
		color: var(--accent);
	}
	.diff-type {
		font-size: 11px;
		font-weight: 500;
		color: var(--text-3);
	}
	.diff-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12.5px;
		background: #fff;
		border-radius: 8px;
		overflow: hidden;
		border: 1px solid var(--border);
	}
	.diff-table th {
		text-align: left;
		font-size: 11.5px;
		color: var(--text-3);
		font-weight: 600;
		padding: 7px 10px;
		background: var(--surface-2);
	}
	.diff-table td {
		padding: 8px 10px;
		border-top: 1px solid var(--border);
		vertical-align: top;
	}
	.diff-field {
		width: 110px;
		font-weight: 600;
		color: var(--text-2);
		white-space: nowrap;
	}
	.diff-from {
		color: var(--danger-strong);
		width: 38%;
		word-break: break-word;
	}
	.diff-to {
		color: var(--success);
		width: 38%;
		word-break: break-word;
		font-weight: 600;
	}
	.diff-arrow {
		width: 24px;
		color: var(--text-3);
		text-align: center;
	}
	.diff-note {
		font-size: 12.5px;
		color: var(--text-2);
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}
	.compare-preview-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 14px;
		align-items: start;
	}
	.compare-pane {
		border: 1px solid var(--border);
		border-radius: 12px;
		overflow: hidden;
		background: var(--bg);
	}
	.compare-pane-head {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 14px;
		font-size: 13px;
		font-weight: 700;
		background: var(--surface);
		border-bottom: 1px solid var(--border);
	}
	.tag-a,
	.tag-b {
		width: 22px;
		height: 22px;
		border-radius: 7px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		font-size: 12px;
		font-weight: 800;
		color: #fff;
		flex: none;
	}
	.tag-a {
		background: #2f7fd1;
	}
	.tag-b {
		background: var(--accent);
	}
	.compare-pane-body {
		padding: 12px;
		max-height: 560px;
		overflow: auto;
	}
	.compare-pane-body :global(.form-page-head) {
		padding: 18px 20px;
	}
	.compare-pane-body :global(.form-page-head h1) {
		font-size: 18px;
	}
	.compare-pane-body :global(.form-page-body) {
		padding: 18px 20px 6px;
	}
	@media (max-width: 900px) {
		.compare-preview-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
