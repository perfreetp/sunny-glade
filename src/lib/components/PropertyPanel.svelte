<script>
	import Icon from './Icon.svelte';
	import { editor, selectedNode, deleteNodeById, duplicateSelected } from '../builder/editor.svelte.js';
	import { BOOTH_FIELDS, FIELD_MAP, TYPE_META, findNodeLocation, walkNodes } from '../builder/schema.js';

	const node = $derived(selectedNode());
	const loc = $derived(node ? findNodeLocation(editor.schema, node.id) : null);
	const isChild = $derived(!!(loc && loc.parent && loc.parent.type === 'columns'));

	const siblings = $derived(isChild ? loc.parent.children || [] : []);
	const weightSum = $derived(siblings.reduce((a, c) => a + (Number(c.width) || 100), 0) || 1);
	const sharePct = $derived(node && isChild ? Math.round(((Number(node.width) || 100) / weightSum) * 100) : 0);

	const widthMin = 20;
	const widthMax = 100;
	const widthPct = $derived(node ? ((Number(node.width) || 100) - widthMin) / (widthMax - widthMin) * 100 : 0);

	function onTitle(e) {
		node.title = e.currentTarget.value;
	}
	function onPlaceholder(e) {
		node.placeholder = e.currentTarget.value;
	}
	function onRequired(e) {
		node.required = e.currentTarget.checked;
	}
	function onWidth(e) {
		node.width = Number(e.currentTarget.value);
	}
	function setWidth(v) {
		node.width = v;
	}
	function onBind(e) {
		const key = e.currentTarget.value;
		node.bind = key;
		const field = FIELD_MAP[key];
		if (field && field.options && (node.type === 'select' || node.type === 'radio')) {
			node.options = [...field.options];
		}
		if (field && field.placeholder && node.type === 'text' && (!node.placeholder || node.placeholder === TYPE_META.text.label)) {
			node.placeholder = field.placeholder;
		}
	}
	function onOptions(e) {
		node.options = e.currentTarget.value.split('\n').map((s) => s.trim()).filter(Boolean);
	}
	function onNote(e) {
		node.note = e.currentTarget.value;
	}

	const typeCounts = $derived(() => {
		const counts = {};
		const walk = (arr) => arr.forEach((n) => {
			counts[n.type] = (counts[n.type] || 0) + 1;
			if (n.children) walk(n.children);
		});
		walk(editor.schema.nodes);
		return counts;
	});

	/** 每个摊位单字段当前被哪些控件绑定（树遍历，响应式） */
	const bindingUsage = $derived((() => {
		const map = Object.fromEntries(BOOTH_FIELDS.map((f) => [f.key, []]));
		walkNodes(editor.schema, (n) => {
			if (n.bind && Array.isArray(map[n.bind])) {
				map[n.bind].push(n.title || TYPE_META[n.type]?.label || n.bind);
			}
		});
		return map;
	})());
</script>

<aside class="props">
	{#if node}
		<div class="props-head">
			<span class="props-ico"><Icon name={TYPE_META[node.type].icon} size={18} /></span>
			<div class="props-head-text">
				<h2>{TYPE_META[node.type].label}</h2>
				<p>ID: {node.id.slice(-6)}{isChild ? ' · 分栏内子控件' : ' · 画布顶层'}</p>
			</div>
			<button class="icon-btn" title="取消选中" onclick={() => (editor.selectedId = null)}>
				<Icon name="close" size={16} />
			</button>
		</div>

		<div class="props-body">
			<div class="field">
				<label class="field-label">控件标题</label>
				<input class="input" value={node.title || ''} oninput={onTitle} placeholder="请输入标题" />
			</div>

			{#if TYPE_META[node.type].hasPlaceholder}
				<div class="field">
					<label class="field-label">占位提示（placeholder）</label>
					<input class="input" value={node.placeholder || ''} oninput={onPlaceholder} placeholder="例如：请输入摊位名称" />
				</div>
			{/if}

			{#if node.type !== 'note'}
				<div class="field">
					<label class="switch">
						<input type="checkbox" checked={!!node.required} onchange={onRequired} />
						<span class="track"></span>
						<span class="switch-label">必填项{node.required ? '（预览/导出提交时校验）' : ''}</span>
					</label>
				</div>
			{/if}

			<div class="field">
				<label class="field-label">
					{#if isChild}宽度比例（分栏内按比例分配）{:else}宽度（占画布内容宽度）{/if}
					<span class="width-value">{node.width}{isChild ? ' 权重' : '%'}</span>
				</label>
				<input
					class="range"
					type="range"
					min={isChild ? 10 : widthMin}
					max={widthMax}
					step={1}
					value={node.width || 100}
					style={`--pct:${isChild ? ((node.width - 10) / 90) * 100 : widthPct}%`}
					oninput={onWidth}
					data-testid="width-slider"
				/>
				{#if isChild}
					<div class="width-presets">
						{#each [25, 50, 100] as w}
							<button type="button" class="btn btn-sm {node.width === w ? 'btn-primary' : ''}" onclick={() => setWidth(w)}>{w}</button>
						{/each}
						<span class="hint-inline">当前约占本行 {sharePct}%</span>
					</div>
				{:else}
					<div class="width-presets">
						{#each [25, 50, 75, 100] as w}
							<button type="button" class="btn btn-sm {node.width === w ? 'btn-primary' : ''}" onclick={() => setWidth(w)}>{w}%</button>
						{/each}
					</div>
				{/if}
				<p class="hint">
					{#if isChild}同一分栏内的子控件以宽度值为权重横向排列；调整分栏容器整体宽度时，子控件按比例缩放。
					{:else}宽度作用于画布矩形与预览/导出表单中的字段宽度。{/if}
				</p>
			</div>

			{#if node.type === 'select' || node.type === 'radio'}
				<div class="field">
					<label class="field-label">选项（每行一个）</label>
					<textarea
						class="textarea"
						rows={4}
						value={(node.options || []).join('\n')}
						oninput={onOptions}
						placeholder={'选项一\n选项二\n选项三'}
					></textarea>
				</div>
			{/if}

			{#if node.type === 'note'}
				<div class="field">
					<label class="field-label">说明内容</label>
					<textarea class="textarea" rows={6} value={node.note || ''} oninput={onNote}></textarea>
					<p class="hint">支持换行；说明文字不参与提交字段。</p>
				</div>
			{/if}

			{#if node.type !== 'note' && node.type !== 'columns'}
				<div class="field bind-field">
					<label class="field-label">
						<Icon name="link" size={13} /> 绑定摊位单字段
					</label>
					<select class="select" value={node.bind || ''} onchange={onBind} data-testid="bind-select">
						<option value="">不绑定（使用控件 ID 作为键）</option>
						{#each BOOTH_FIELDS as f (f.key)}
							<option value={f.key}>{f.label} · {f.key}</option>
						{/each}
					</select>
					<p class="hint">
						绑定后，预览与导出页面中填写的值会以
						<code>{node.bind || node.id}</code> 为键进入提交结果。
						{#if node.bind && FIELD_MAP[node.bind]?.options}
							<br />该字段自带选项，绑定下拉/单选时已自动同步。
						{/if}
					</p>
				</div>
			{:else if node.type === 'columns'}
				<div class="field">
					<div class="bind-info">
						<Icon name="columns" size={16} />
						<div>
							<b>分栏容器</b>
							<p>内部 {node.children.length} 个子控件按宽度比例横向排列。选中容器后可在上方调整整体宽度；点击内部控件可单独设置比例。</p>
						</div>
					</div>
				</div>
			{/if}
		</div>

		<div class="props-foot">
			<button class="btn" onclick={duplicateSelected}><Icon name="copy" size={15} />复制控件</button>
			<button class="btn btn-danger" onclick={() => deleteNodeById()}><Icon name="trash" size={15} />删除</button>
		</div>
	{:else}
		<div class="props-head">
			<span class="props-ico"><Icon name="grid" size={18} /></span>
			<div class="props-head-text">
				<h2>页面设置</h2>
				<p>未选中控件时显示</p>
			</div>
		</div>
		<div class="props-body">
			<div class="field">
				<label class="field-label">页面名称</label>
				<input class="input" value={editor.schema.name} oninput={(e) => (editor.schema.name = e.currentTarget.value)} placeholder="例如：2026 冬季同人展摊位申请" />
			</div>

			<div class="field">
				<label class="field-label">页面构成</label>
				<div class="stats-grid">
					{#each Object.entries(typeCounts()) as [t, c]}
						<div class="stat-chip">
							<Icon name={TYPE_META[t]?.icon || 'text'} size={14} />
							<span>{TYPE_META[t]?.label || t}</span>
							<b>{c}</b>
						</div>
					{/each}
				</div>
			</div>

			<div class="field">
				<label class="field-label">摊位单字段绑定概览</label>
				<div class="bind-list">
					{#each BOOTH_FIELDS as f (f.key)}
						<div class="bind-row {bindingUsage[f.key].length ? 'used' : ''}">
							<span class="bind-key">{f.label}</span>
							<code>{f.key}</code>
							<span class="bind-state">{bindingUsage[f.key].length ? bindingUsage[f.key].join('、') : '未绑定'}</span>
						</div>
					{/each}
				</div>
			</div>

			<div class="props-tip-card">
				<Icon name="info" size={16} />
				<p>点击画布中的任意控件即可编辑标题、占位、必填、宽度与字段绑定；按 <kbd>Delete</kbd> 删除选中控件，<kbd>Esc</kbd> 取消选择 / 关闭弹窗。</p>
			</div>
		</div>
	{/if}
</aside>

<style>
	.props {
		grid-area: props;
		background: var(--surface);
		border-left: 1px solid var(--border);
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.props-head {
		display: flex;
		align-items: center;
		gap: 11px;
		padding: 15px 16px;
		border-bottom: 1px solid var(--border);
		flex: none;
	}
	.props-ico {
		width: 38px;
		height: 38px;
		border-radius: 10px;
		background: var(--accent-soft);
		color: var(--accent-strong);
		display: flex;
		align-items: center;
		justify-content: center;
		flex: none;
	}
	.props-head-text {
		flex: 1;
		min-width: 0;
	}
	.props-head-text h2 {
		font-size: 15px;
		font-weight: 700;
	}
	.props-head-text p {
		font-size: 11.5px;
		color: var(--text-3);
		margin-top: 2px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.props-body {
		padding: 16px;
		overflow-y: auto;
		flex: 1;
		min-height: 0;
	}
	.width-value {
		float: right;
		font-size: 12px;
		font-weight: 700;
		color: var(--accent-strong);
		background: var(--accent-soft);
		padding: 2px 8px;
		border-radius: 999px;
	}
	.width-presets {
		display: flex;
		align-items: center;
		gap: 6px;
		margin-top: 9px;
		flex-wrap: wrap;
	}
	.width-presets .btn {
		min-width: 44px;
	}
	.hint-inline {
		font-size: 11.5px;
		color: var(--text-3);
		margin-left: 4px;
	}
	.bind-field .field-label {
		display: flex;
		align-items: center;
		gap: 5px;
	}
	.bind-field code,
	.hint code {
		font-family: var(--mono);
		font-size: 11.5px;
		background: var(--accent-soft);
		color: var(--accent-strong);
		padding: 1px 5px;
		border-radius: 4px;
	}
	.bind-info {
		display: flex;
		gap: 10px;
		background: var(--accent-soft);
		border: 1px solid var(--accent-line);
		border-radius: 10px;
		padding: 12px;
		color: var(--accent-strong);
	}
	.bind-info .ico {
		flex: none;
		margin-top: 2px;
	}
	.bind-info b {
		font-size: 13px;
	}
	.bind-info p {
		font-size: 12px;
		line-height: 1.6;
		color: var(--text-2);
		margin-top: 4px;
	}
	.props-foot {
		flex: none;
		display: flex;
		gap: 10px;
		padding: 13px 16px;
		border-top: 1px solid var(--border);
		background: var(--surface-2);
	}
	.props-foot .btn {
		flex: 1;
	}
	.stats-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 7px;
	}
	.stat-chip {
		display: flex;
		align-items: center;
		gap: 7px;
		border: 1px solid var(--border);
		border-radius: 8px;
		padding: 8px 10px;
		font-size: 12.5px;
		color: var(--text-2);
		background: var(--surface);
	}
	.stat-chip .ico {
		color: var(--accent);
	}
	.stat-chip b {
		margin-left: auto;
		color: var(--text);
	}
	.bind-list {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.bind-row {
		display: grid;
		grid-template-columns: 64px 92px 1fr;
		align-items: center;
		gap: 8px;
		padding: 7px 10px;
		border: 1px solid var(--border);
		border-radius: 8px;
		font-size: 12px;
		background: var(--surface);
	}
	.bind-row.used {
		border-color: var(--accent-line);
		background: #faf9ff;
	}
	.bind-key {
		font-weight: 600;
		color: var(--text);
	}
	.bind-row code {
		font-family: var(--mono);
		font-size: 11px;
		color: var(--text-3);
	}
	.bind-state {
		color: var(--text-3);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.bind-row.used .bind-state {
		color: var(--accent-strong);
		font-weight: 600;
	}
	.props-tip-card {
		display: flex;
		gap: 9px;
		background: var(--info-soft);
		border-radius: 10px;
		padding: 12px;
		color: var(--info);
	}
	.props-tip-card .ico {
		flex: none;
		margin-top: 1px;
	}
	.props-tip-card p {
		font-size: 12px;
		line-height: 1.7;
		color: var(--text-2);
	}
	kbd {
		font-family: var(--mono);
		font-size: 10.5px;
		border: 1px solid var(--border-strong);
		border-bottom-width: 2px;
		border-radius: 5px;
		padding: 1px 5px;
		background: #fff;
	}
</style>
