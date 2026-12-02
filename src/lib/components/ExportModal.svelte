<script>
	import { onMount } from 'svelte';
	import Modal from './Modal.svelte';
	import Icon from './Icon.svelte';
	import { editor, toast } from '../builder/editor.svelte.js';
	import { generateExport } from '$lib/export/generate.js';
	import { createZip } from '$lib/export/zip.js';

	let busy = $state(false);
	let zipReady = $state(false);
	let files = $state([]);

	function close() {
		editor.exportOpen = false;
	}

	function downloadZip() {
		try {
			const map = generateExport(editor.schema);
			const zip = createZip(map);
			const blob = new Blob([zip], { type: 'application/zip' });
			const url = URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `booth-application-${Date.now()}.zip`;
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(url), 4000);
			zipReady = true;
			toast('ZIP 导出包已开始下载，解压后运行 node server.js', 'success', 4200);
		} catch (err) {
			console.error(err);
			toast('ZIP 生成失败：' + (err.message || err), 'error', 5000);
		}
	}

	async function writeToServer() {
		busy = true;
		editor.exportBusy = true;
		try {
			const res = await fetch('/api/export', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ schema: editor.schema })
			});
			const data = await res.json();
			if (!res.ok || !data.ok) throw new Error(data.error || '导出接口失败');
			editor.exportResult = data;
			files = data.files || [];
			toast(`已导出 ${data.fileCount} 个文件到 exports/booth-app/`, 'success', 4200);
		} catch (err) {
			console.error(err);
			toast('写入导出目录失败：' + (err.message || err) + '（仍可使用下载 ZIP）', 'error', 5200);
		} finally {
			busy = false;
			editor.exportBusy = false;
		}
	}

	onMount(() => {
		// 打开弹窗即把当前页面写入工作区 exports/booth-app，保证磁盘上始终有一份可运行产物
		writeToServer();
	});
</script>

<Modal title="导出可运行页面源码" icon="download" size="modal-lg" onClose={close}>
	{#snippet children()}
		<div class="export-intro">
			<span class="export-hero-ico"><Icon name="code" size={26} /></span>
			<div>
				<h3>一键导出完整、可独立运行的摊位申请页</h3>
				<p>导出包含页面 HTML / 原生 JS / 样式 / schema 与一个零依赖 Node 服务。导出页不依赖任何外部服务或 CDN，提交数据写入运行机器的 <code>data/submissions.json</code>。</p>
			</div>
		</div>

		<div class="export-actions">
			<button class="btn btn-primary" onclick={downloadZip} data-testid="download-zip">
				<Icon name="download" size={17} />下载 ZIP 源码包
			</button>
			<button class="btn" onclick={writeToServer} disabled={busy} data-testid="write-export-dir">
				<Icon name="server" size={17} />{busy ? '正在写入…' : '重新写入工作区 exports/booth-app'}
			</button>
			{#if zipReady}<span class="badge green"><Icon name="check" size={12} />ZIP 已下载</span>{/if}
		</div>

		{#if editor.exportResult}
			<div class="export-result" data-testid="export-result">
				<div class="export-result-head">
					<Icon name="success" size={18} />
					<b>已生成到工作区</b>
					<span class="badge green">{editor.exportResult.fileCount} 个文件</span>
				</div>
				<div class="export-path">
					<Icon name="folder" size={15} />
					<code>{editor.exportResult.dir}</code>
				</div>
				<div class="export-files">
					{#each editor.exportResult.files || files as f}
						<span class="file-chip"><Icon name="code" size={12} />{f}</span>
					{/each}
				</div>

				<h4 class="run-title"><Icon name="server" size={15} /> 单独起服务并提交（3 步）</h4>
				<ol class="run-steps">
					<li>
						进入导出目录：
						<div class="cmd-line"><code>cd {editor.exportResult.dir}</code></div>
					</li>
					<li>
						启动本地服务（需 Node.js 16+，无需 npm install）：
						<div class="cmd-line"><code>node server.js</code></div>
						也可直接双击目录里的 <code>start.bat</code>（Windows）或运行 <code>./start.sh</code>。
					</li>
					<li>
						浏览器打开 <a href="http://127.0.0.1:8080/" target="_blank" rel="noreferrer">http://127.0.0.1:8080/</a>
						，填写并提交；数据保存在：
						<div class="cmd-line"><code>{editor.exportResult.dir}\data\submissions.json</code></div>
					</li>
				</ol>
			</div>
		{:else}
			<div class="export-pending">
				<Icon name="refresh" size={18} class="spin" />
				正在把当前页面写入 <code>exports/booth-app/</code> …
			</div>
		{/if}

		<div class="export-notes">
			<div class="note-row"><Icon name="check" size={15} /><span>导出页完整保留标题、占位、必填、宽度、分栏比例与字段绑定（摊位名 / 社团名 / 分区 / 期望尺寸等）。</span></div>
			<div class="note-row"><Icon name="check" size={15} /><span>图片上传在导出页中以本地 Data URL 随提交保存；服务端限制 20MB 请求体。</span></div>
			<div class="note-row"><Icon name="check" size={15} /><span>若直接双击 index.html（file://）打开，提交会兜底存入浏览器 localStorage；使用 node server.js 时写入本地 JSON 文件。</span></div>
		</div>
	{/snippet}
</Modal>

<style>
	.export-intro {
		display: flex;
		gap: 16px;
		align-items: flex-start;
		background: linear-gradient(135deg, var(--accent-soft), #f6f5ff);
		border: 1px solid var(--accent-line);
		border-radius: 14px;
		padding: 18px;
		margin-bottom: 16px;
	}
	.export-hero-ico {
		width: 52px;
		height: 52px;
		border-radius: 14px;
		background: linear-gradient(135deg, var(--accent), #8a7bf2);
		color: #fff;
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
		box-shadow: 0 6px 18px rgba(91, 91, 214, 0.35);
	}
	.export-intro h3 {
		font-size: 16px;
		font-weight: 800;
		margin-bottom: 6px;
	}
	.export-intro p {
		font-size: 13px;
		line-height: 1.7;
		color: var(--text-2);
	}
	.export-intro code {
		font-family: var(--mono);
		font-size: 12px;
		background: #fff;
		border: 1px solid var(--border);
		padding: 1px 6px;
		border-radius: 5px;
		color: var(--accent-strong);
	}
	.export-actions {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
		margin-bottom: 18px;
	}
	.export-actions .btn {
		height: 40px;
	}
	.export-result {
		border: 1px solid var(--border);
		border-radius: 12px;
		padding: 16px 18px;
		background: var(--surface-2);
		margin-bottom: 16px;
	}
	.export-result-head {
		display: flex;
		align-items: center;
		gap: 8px;
		color: var(--success);
		font-size: 14px;
		margin-bottom: 10px;
	}
	.export-result-head .badge {
		margin-left: auto;
	}
	.export-path {
		display: flex;
		align-items: center;
		gap: 8px;
		background: #232842;
		color: #d7daf2;
		border-radius: 9px;
		padding: 10px 14px;
		margin-bottom: 12px;
		overflow-x: auto;
	}
	.export-path code {
		font-family: var(--mono);
		font-size: 12.5px;
		white-space: nowrap;
	}
	.export-files {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 16px;
	}
	.file-chip {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		font-size: 11.5px;
		font-family: var(--mono);
		color: var(--text-2);
		background: #fff;
		border: 1px solid var(--border);
		border-radius: 999px;
		padding: 4px 10px;
	}
	.run-title {
		display: flex;
		align-items: center;
		gap: 7px;
		font-size: 14px;
		font-weight: 800;
		margin-bottom: 10px;
	}
	.run-steps {
		margin: 0;
		padding-left: 20px;
		display: flex;
		flex-direction: column;
		gap: 10px;
		font-size: 13px;
		color: var(--text-2);
		line-height: 1.7;
	}
	.run-steps code {
		font-family: var(--mono);
		font-size: 12px;
	}
	.cmd-line {
		margin-top: 5px;
		background: #232842;
		border-radius: 8px;
		padding: 8px 12px;
		overflow-x: auto;
	}
	.cmd-line code {
		color: #9fe8c4;
		font-size: 12.5px;
		white-space: nowrap;
	}
	.run-steps a {
		color: var(--accent-strong);
		font-weight: 700;
	}
	.export-pending {
		display: flex;
		align-items: center;
		gap: 9px;
		padding: 22px;
		justify-content: center;
		color: var(--text-2);
		font-size: 13.5px;
		border: 1px dashed var(--border-strong);
		border-radius: 12px;
	}
	.export-pending code {
		font-family: var(--mono);
	}
	.spin {
		animation: spin 1s linear infinite;
	}
	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
	.export-notes {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.note-row {
		display: flex;
		gap: 9px;
		align-items: flex-start;
		font-size: 12.5px;
		line-height: 1.6;
		color: var(--text-2);
	}
	.note-row .ico {
		color: var(--success);
		flex: none;
		margin-top: 2px;
	}
</style>
