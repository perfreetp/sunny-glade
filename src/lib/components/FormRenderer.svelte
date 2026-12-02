<script>
	import FormFields from './FormFields.svelte';
	import Icon from './Icon.svelte';

	let { schema, values = {}, errors = {}, interactive = true, showHeader = true, onChange = () => {} } = $props();
</script>

<div class="form-page">
	{#if showHeader}
		<header class="form-page-head">
			<div class="form-page-badge"><Icon name="layers" size={15} /> 同人展摊位申请</div>
			<h1>{schema.name || '摊位申请页'}</h1>
			<p>请如实填写以下摊位信息，带 <em>*</em> 为必填项；提交后数据保存在主办方本地服务。</p>
		</header>
	{/if}
	<div class="form-page-body">
		<FormFields
			nodes={schema.nodes || []}
			{values}
			{errors}
			{interactive}
			{onChange}
		/>
	</div>
</div>

<style>
	.form-page {
		background: #fff;
		border: 1px solid var(--border);
		border-radius: 14px;
		overflow: hidden;
	}
	.form-page-head {
		padding: 26px 30px 22px;
		background: linear-gradient(135deg, #5b5bd6 0%, #7a6ff0 55%, #9a7bf0 100%);
		color: #fff;
	}
	.form-page-badge {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 12px;
		font-weight: 600;
		background: rgba(255, 255, 255, 0.16);
		border: 1px solid rgba(255, 255, 255, 0.28);
		padding: 4px 11px;
		border-radius: 999px;
		margin-bottom: 12px;
	}
	.form-page-head h1 {
		font-size: 24px;
		font-weight: 800;
		letter-spacing: 0.5px;
	}
	.form-page-head p {
		margin-top: 8px;
		font-size: 13px;
		line-height: 1.7;
		color: rgba(255, 255, 255, 0.88);
	}
	.form-page-head em {
		font-style: normal;
		color: #ffd9a8;
		font-weight: 700;
	}
	.form-page-body {
		padding: 26px 30px 8px;
	}
	@media (max-width: 640px) {
		.form-page-head {
			padding: 20px 18px 18px;
		}
		.form-page-head h1 {
			font-size: 20px;
		}
		.form-page-body {
			padding: 20px 18px 6px;
		}
	}
</style>
