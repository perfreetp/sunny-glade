<script>
	import Icon from './Icon.svelte';
	import { FIELD_MAP, TYPE_META } from '../builder/schema.js';

	/**
	 * 同一个字段渲染器，被画布（design，静态展示）与预览/对比（fill，可填写）共用，
	 * 保证“画布与预览同步变化”。
	 */
	let { node, mode = 'design', value = undefined, error = '', onValue = null } = $props();

	const interactive = $derived(mode === 'fill');
	let imgPreview = $state('');
	let imgError = $state('');
	let fileInputEl = $state(null);

	// 外部值变化（如重置表单 / 父级回填）时同步缩略图
	$effect(() => {
		const v = value;
		if (typeof v === 'string' && v.startsWith('data:')) imgPreview = v;
		else if (v === '' || v === undefined || v === null) imgPreview = '';
	});

	const inputType = $derived(
		node.bind === 'contactEmail' ? 'email' : node.bind === 'contactPhone' ? 'tel' : 'text'
	);

	function emit(v) {
		if (onValue) onValue(v);
	}

	function openPicker() {
		imgError = '';
		fileInputEl?.click();
	}

	function onFileChange(e) {
		const file = e.currentTarget.files?.[0];
		if (!file) return;
		if (!file.type.startsWith('image/')) {
			imgError = '请选择图片文件（JPG / PNG / GIF / WebP）';
			return;
		}
		if (file.size > 8 * 1024 * 1024) {
			imgError = '图片过大，请压缩到 8MB 以内';
			return;
		}
		const reader = new FileReader();
		reader.onload = () => {
			imgPreview = String(reader.result);
			imgError = '';
			emit(imgPreview);
		};
		reader.onerror = () => {
			imgError = '图片读取失败，请重试';
		};
		reader.readAsDataURL(file);
	}

	function removeImage() {
		imgPreview = '';
		if (fileInputEl) fileInputEl.value = '';
		emit('');
	}
</script>

<div class="fc fc-root" data-fc-type={node.type}>
	{#if node.type !== 'note'}
		<label class="fc-label" for={interactive ? `fc-${node.id}` : undefined}>
			<span class="fc-title">
				{node.title || TYPE_META[node.type].label}
				{#if node.required}<span class="fc-req" aria-hidden="true">*</span>{/if}
			</span>
			{#if !interactive && node.bind}
				<span class="fc-bind" title="已绑定摊位单字段">
					<Icon name="link" size={11} />
					{FIELD_MAP[node.bind]?.label || node.bind}
				</span>
			{/if}
		</label>
	{/if}

	<div class="fc-body {error ? 'has-error' : ''}">
		{#if node.type === 'text'}
			<input
				id={interactive ? `fc-${node.id}` : undefined}
				class="fc-input"
				type={inputType}
				placeholder={node.placeholder || '请输入'}
				value={value === undefined || value === null ? '' : value}
				disabled={!interactive}
				tabindex={interactive ? 0 : -1}
				oninput={(e) => emit(e.currentTarget.value)}
			/>
		{:else if node.type === 'date'}
			<input
				id={interactive ? `fc-${node.id}` : undefined}
				class="fc-input fc-date"
				type="date"
				value={value === undefined || value === null ? '' : value}
				disabled={!interactive}
				tabindex={interactive ? 0 : -1}
				oninput={(e) => emit(e.currentTarget.value)}
			/>
		{:else if node.type === 'select'}
			<select
				id={interactive ? `fc-${node.id}` : undefined}
				class="fc-input fc-select"
				value={value === undefined || value === null ? '' : value}
				disabled={!interactive}
				tabindex={interactive ? 0 : -1}
				onchange={(e) => emit(e.currentTarget.value)}
			>
				<option value="">{node.placeholder || '请选择'}</option>
				{#each node.options || [] as opt}
					<option value={opt}>{opt}</option>
				{/each}
			</select>
			{#if !interactive}<Icon name="chevronDown" size={15} class="fc-select-caret" />{/if}
		{:else if node.type === 'radio'}
			<div class="fc-radios" role={interactive ? 'radiogroup' : 'presentation'}>
				{#each node.options || [] as opt, i}
					<label class="fc-radio {value === opt ? 'checked' : ''}">
						<input
							type="radio"
							name={`fc-radio-${node.id}`}
							value={opt}
							checked={value === opt}
							disabled={!interactive}
							tabindex={interactive ? 0 : -1}
							onchange={() => emit(opt)}
						/>
						<span class="fc-radio-dot"></span>
						<span class="fc-radio-text">{opt}</span>
					</label>
				{/each}
			</div>
		{:else if node.type === 'image'}
			<input
				bind:this={fileInputEl}
				type="file"
				accept="image/*"
				class="fc-file-input"
				onchange={onFileChange}
				hidden
			/>
			{#if interactive && imgPreview}
				<div class="fc-img-preview">
					<img src={imgPreview} alt="已上传的图片预览" />
					<div class="fc-img-actions">
						<button type="button" class="btn btn-sm" onclick={openPicker}>重新上传</button>
						<button type="button" class="btn btn-sm btn-danger" onclick={removeImage}>移除</button>
					</div>
				</div>
			{:else}
				<button
					type="button"
					class="fc-upload"
					disabled={!interactive}
					tabindex={interactive ? 0 : -1}
					onclick={openPicker}
				>
					<Icon name="image" size={26} />
					<span class="fc-upload-main">{interactive ? '点击上传图片' : '图片上传'}</span>
					<span class="fc-upload-sub">支持 JPG / PNG / GIF / WebP，≤ 8MB</span>
				</button>
			{/if}
			{#if interactive && imgError}<div class="fc-error">{imgError}</div>{/if}
		{:else if node.type === 'note'}
			<div class="fc-note">
				{#if node.title}<h4 class="fc-note-title">{node.title}</h4>{/if}
				<p class="fc-note-body">{node.note || ''}</p>
			</div>
		{/if}

		{#if interactive && error}<div class="fc-error"><Icon name="warn" size={13} />{error}</div>{/if}
	</div>
</div>

<style>
	.fc {
		width: 100%;
		min-width: 0;
	}
	.fc-label {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		height: 20px;
		line-height: 20px;
		margin-bottom: 8px;
		font-size: 13.5px;
		font-weight: 600;
		color: var(--text);
		cursor: default;
	}
	.fc-title {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.fc-req {
		color: var(--danger);
		margin-left: 3px;
		font-weight: 700;
	}
	.fc-bind {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		flex: none;
		font-size: 10.5px;
		font-weight: 600;
		color: var(--accent-strong);
		background: var(--accent-soft);
		border: 1px solid var(--accent-line);
		border-radius: 999px;
		padding: 2px 7px;
		max-width: 46%;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.fc-body {
		position: relative;
		min-width: 0;
	}
	.fc-input {
		width: 100%;
		height: 42px;
		border: 1px solid var(--border-strong);
		border-radius: 8px;
		background: #fff;
		padding: 0 12px;
		font-size: 13.5px;
		color: var(--text);
		outline: none;
		transition: border-color 0.15s, box-shadow 0.15s;
	}
	.fc-input::placeholder {
		color: #a6abc4;
	}
	.fc-input:focus {
		border-color: var(--accent);
		box-shadow: 0 0 0 3px rgba(91, 91, 214, 0.16);
	}
	.fc-input:disabled {
		opacity: 1;
		-webkit-text-fill-color: var(--text);
		cursor: default;
		background: #fff;
	}
	.fc-select {
		appearance: none;
		-webkit-appearance: none;
		padding-right: 34px;
		cursor: pointer;
	}
	.fc-select:disabled {
		cursor: default;
	}
	.fc-select-caret {
		position: absolute;
		right: 12px;
		top: 50%;
		transform: translateY(-50%);
		color: var(--text-3);
		pointer-events: none;
	}
	.fc-body.has-error .fc-input {
		border-color: var(--danger);
		box-shadow: 0 0 0 3px rgba(224, 72, 62, 0.12);
	}
	.fc-error {
		display: flex;
		align-items: center;
		gap: 4px;
		color: var(--danger-strong);
		font-size: 12px;
		line-height: 1.4;
		margin-top: 6px;
	}

	/* 单选 */
	.fc-radios {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.fc-radio {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		height: 34px;
		padding: 0 14px 0 10px;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		background: #fff;
		font-size: 13px;
		color: var(--text-2);
		cursor: pointer;
		transition: all 0.14s;
	}
	.fc-radio:hover {
		border-color: var(--accent-line);
		color: var(--accent-strong);
	}
	.fc-radio input {
		position: absolute;
		opacity: 0;
		width: 0;
		height: 0;
	}
	.fc-radio-dot {
		width: 15px;
		height: 15px;
		border-radius: 50%;
		border: 1.8px solid var(--border-strong);
		position: relative;
		flex: none;
		transition: all 0.14s;
	}
	.fc-radio.checked {
		border-color: var(--accent);
		background: var(--accent-soft);
		color: var(--accent-strong);
		font-weight: 600;
	}
	.fc-radio.checked .fc-radio-dot {
		border-color: var(--accent);
	}
	.fc-radio.checked .fc-radio-dot::after {
		content: '';
		position: absolute;
		inset: 3px;
		border-radius: 50%;
		background: var(--accent);
	}
	.fc-radio input:disabled + .fc-radio-dot {
		/* 设计态保持正常外观 */
	}
	.fc-radio:has(input:disabled) {
		cursor: default;
	}

	/* 图片 */
	.fc-file-input {
		display: none;
	}
	.fc-upload {
		width: 100%;
		height: 104px;
		border: 1.6px dashed var(--border-strong);
		border-radius: 10px;
		background: var(--surface-2);
		color: var(--text-3);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 4px;
		cursor: pointer;
		transition: all 0.15s;
	}
	.fc-upload:hover:not(:disabled) {
		border-color: var(--accent);
		background: var(--accent-soft);
		color: var(--accent-strong);
	}
	.fc-upload:disabled {
		cursor: default;
	}
	.fc-upload-main {
		font-size: 13.5px;
		font-weight: 600;
		color: var(--text-2);
	}
	.fc-upload-sub {
		font-size: 11.5px;
		color: var(--text-3);
	}
	.fc-img-preview {
		display: flex;
		align-items: center;
		gap: 12px;
		border: 1px solid var(--border);
		border-radius: 10px;
		padding: 10px;
		background: var(--surface-2);
	}
	.fc-img-preview img {
		width: 88px;
		height: 64px;
		object-fit: cover;
		border-radius: 7px;
		border: 1px solid var(--border);
		background: #fff;
	}
	.fc-img-actions {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	/* 说明文字 */
	.fc-note {
		background: linear-gradient(180deg, #f8f9ff, #f3f4fc);
		border: 1px solid var(--border);
		border-left: 3px solid var(--accent);
		border-radius: 9px;
		padding: 14px 16px;
	}
	.fc-note-title {
		font-size: 14px;
		font-weight: 700;
		color: var(--text);
		margin-bottom: 6px;
	}
	.fc-note-body {
		font-size: 13px;
		line-height: 1.75;
		color: var(--text-2);
		white-space: pre-line;
		word-break: break-word;
	}
</style>
