<script>
	import Modal from './Modal.svelte';
	import Icon from './Icon.svelte';
	import FormRenderer from './FormRenderer.svelte';
	import { editor, setPreviewValue, submitPreview, resetPreview } from '../builder/editor.svelte.js';

	function close() {
		editor.previewOpen = false;
	}

	function onSubmit() {
		submitPreview();
	}

	async function copyResult() {
		if (!editor.previewResult) return;
		const text = JSON.stringify(editor.previewResult.data, null, 2);
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			const ta = document.createElement('textarea');
			ta.value = text;
			document.body.appendChild(ta);
			ta.select();
			document.execCommand('copy');
			ta.remove();
		}
	}
</script>

<Modal title="预览与提交测试" icon="eye" size="modal-xl" onClose={close}>
	{#snippet children()}
		<div class="preview-grid">
			<div class="preview-form-col">
				<FormRenderer
					schema={editor.schema}
					values={editor.previewValues}
					errors={editor.previewErrors}
					interactive={true}
					onChange={setPreviewValue}
				/>
				<div class="preview-actions">
					<button class="btn" onclick={resetPreview}>
						<Icon name="refresh" size={15} />清空重填
					</button>
					<button class="btn btn-primary" onclick={onSubmit} data-testid="preview-submit">
						<Icon name="check" size={16} />提交申请（校验必填）
					</button>
				</div>
				<p class="preview-note">
					预览中的填写与导出页面完全一致；点击提交后，绑定字段的值会按摊位单字段键名进入右侧提交结果。
				</p>
			</div>

			<aside class="result-col">
				<div class="result-card">
					<div class="result-card-head">
						<Icon name="clipboard" size={16} />
						<h3>提交结果</h3>
						{#if editor.previewResult}
							<span class="badge green"><Icon name="success" size={12} />已生成</span>
						{/if}
					</div>

					{#if editor.previewResult}
						<div class="result-ok-line">
							<Icon name="success" size={18} />
							<span>提交成功，共 {Object.keys(editor.previewResult.data).length} 个字段</span>
						</div>
						<div class="json-wrap">
							<pre class="code-block" data-testid="preview-result-json">{JSON.stringify(editor.previewResult.data, null, 2)}</pre>
						</div>
						<div class="result-meta">
							<p><b>提交时间：</b>{new Date(editor.previewResult.submittedAt).toLocaleString('zh-CN')}</p>
							<p><b>来源：</b>搭建器预览（同时记录在浏览器本地）</p>
						</div>
						<button class="btn btn-sm btn-block" onclick={copyResult}>
							<Icon name="clipboard" size={14} />复制结果 JSON
						</button>
					{:else}
						<div class="result-empty">
							<Icon name="code" size={34} />
							<p>在左侧填写表单并点击「提交申请」</p>
							<p class="muted">绑定到摊位单的控件（摊位名 / 社团名 / 分区 / 期望尺寸等）的值将以字段 key 出现在这里。</p>
						</div>
						{#if Object.keys(editor.previewErrors).length > 0}
							<div class="error-summary">
								<Icon name="warn" size={15} />
								<span>有 {Object.keys(editor.previewErrors).length} 个必填项未通过校验</span>
							</div>
						{/if}
					{/if}
				</div>

				<div class="bind-legend">
					<h4><Icon name="link" size={14} /> 当前绑定映射</h4>
					<ul>
						{#each editor.previewResult?.fields || [] as f}
							<li class={f.bound ? 'bound' : ''}>
								<span class="f-label-text">{f.label}</span>
								<code>{f.key}</code>
								{#if f.bound}<Icon name="check" size={12} />{/if}
							</li>
						{/each}
						{#if !editor.previewResult}
							<li class="muted">提交后展示完整字段映射</li>
						{/if}
					</ul>
				</div>
			</aside>
		</div>
	{/snippet}
</Modal>

<style>
	.preview-grid {
		display: grid;
		grid-template-columns: minmax(0, 1.65fr) minmax(280px, 1fr);
		gap: 20px;
		align-items: start;
	}
	.preview-form-col {
		min-width: 0;
	}
	.preview-actions {
		display: flex;
		gap: 10px;
		margin-top: 16px;
	}
	.preview-actions .btn-primary {
		flex: 1;
		height: 42px;
		font-size: 14.5px;
	}
	.preview-note {
		margin-top: 10px;
		font-size: 12px;
		color: var(--text-3);
		line-height: 1.6;
	}
	.result-col {
		display: flex;
		flex-direction: column;
		gap: 14px;
		position: sticky;
		top: 0;
	}
	.result-card {
		border: 1px solid var(--border);
		border-radius: 12px;
		background: var(--surface-2);
		padding: 16px;
	}
	.result-card-head {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 12px;
		color: var(--text);
	}
	.result-card-head h3 {
		font-size: 15px;
		font-weight: 700;
		flex: 1;
	}
	.result-ok-line {
		display: flex;
		align-items: center;
		gap: 8px;
		color: var(--success);
		font-weight: 700;
		font-size: 13.5px;
		margin-bottom: 12px;
	}
	.json-wrap {
		border-radius: 9px;
		overflow: hidden;
	}
	.code-block {
		max-height: 300px;
		margin: 0;
		border-radius: 9px;
	}
	.result-meta {
		margin: 12px 0;
		font-size: 12px;
		color: var(--text-2);
		line-height: 1.8;
	}
	.result-meta b {
		color: var(--text);
	}
	.result-empty {
		text-align: center;
		padding: 30px 12px;
		color: var(--text-3);
	}
	.result-empty .ico {
		color: var(--accent-line);
		margin-bottom: 10px;
	}
	.result-empty p {
		font-size: 13px;
		margin-top: 6px;
		line-height: 1.7;
	}
	.result-empty .muted {
		font-size: 12px;
	}
	.error-summary {
		display: flex;
		align-items: center;
		gap: 7px;
		margin-top: 12px;
		padding: 10px 12px;
		border-radius: 8px;
		background: var(--danger-soft);
		color: var(--danger-strong);
		font-size: 12.5px;
		font-weight: 600;
	}
	.bind-legend {
		border: 1px solid var(--border);
		border-radius: 12px;
		background: var(--surface);
		padding: 14px 16px;
	}
	.bind-legend h4 {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 13px;
		margin-bottom: 10px;
		color: var(--text);
	}
	.bind-legend ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 5px;
		max-height: 220px;
		overflow: auto;
	}
	.bind-legend li {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 12px;
		padding: 5px 8px;
		border-radius: 7px;
		background: var(--surface-2);
	}
	.bind-legend li.bound {
		background: var(--accent-soft);
		color: var(--accent-strong);
	}
	.f-label-text {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.bind-legend code {
		font-family: var(--mono);
		font-size: 11px;
		color: var(--text-3);
	}
	.bind-legend li.bound code {
		color: var(--accent-strong);
	}
	.muted {
		color: var(--text-3);
	}
	@media (max-width: 980px) {
		.preview-grid {
			grid-template-columns: 1fr;
		}
		.result-col {
			position: static;
		}
	}
</style>
