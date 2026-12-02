<script>
	import FieldControl from './FieldControl.svelte';
	import FormFields from './FormFields.svelte';

	let { node, values = {}, errors = {}, interactive = true, onChange = () => {} } = $props();
</script>

{#if node.type === 'columns'}
	<div class="form-cols" data-columns-id={node.id}>
		{#each node.children || [] as child (child.id)}
			<div
				class="form-col-item"
				style={`flex-grow:${Math.max(1, Number(child.width) || 100)};flex-basis:0;min-width:0;`}
				data-col-child={child.id}
			>
				<FormFields
					nodes={[child]}
					{values}
					{errors}
					{interactive}
					{onChange}
				/>
			</div>
		{/each}
	</div>
{:else}
	<div class="form-item" style={`width:${node.width || 100}%;`} data-form-node={node.id} data-bind={node.bind || ''}>
		<FieldControl
			{node}
			mode={interactive ? 'fill' : 'design'}
			value={values[node.id]}
			error={errors[node.id] || ''}
			onValue={(v) => onChange(node.id, v)}
		/>
	</div>
{/if}

<style>
	.form-cols {
		display: flex;
		flex-direction: row;
		gap: 16px;
		align-items: flex-start;
		width: 100%;
		margin-bottom: 18px;
	}
	.form-col-item {
		min-width: 0;
	}
	.form-item {
		min-width: 0;
		margin-bottom: 18px;
	}
	/* 窄屏时分栏自动堆叠（导出页同样有此响应式规则） */
	@media (max-width: 640px) {
		.form-cols {
			flex-direction: column;
			gap: 0;
		}
		.form-col-item {
			width: 100% !important;
			flex: none !important;
		}
		.form-item {
			width: 100% !important;
		}
	}
</style>
