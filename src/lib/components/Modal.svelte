<script>
	import Icon from './Icon.svelte';

	let { title = '', icon = 'info', size = '', onClose = null, children, footer } = $props();
</script>

<div
	class="modal-mask"
	onmousedown={(e) => {
		if (e.target === e.currentTarget && onClose) onClose();
	}}
>
	<div class="modal {size}" role="dialog" aria-modal="true" aria-label={title}>
		<div class="modal-head">
			<div class="modal-title">
				<Icon name={icon} size={19} />
				<span>{title}</span>
			</div>
			<button type="button" class="icon-btn" onclick={onClose} aria-label="关闭弹窗">
				<Icon name="close" size={18} />
			</button>
		</div>
		<div class="modal-body">
			{@render children?.()}
		</div>
		{#if footer}
			<div class="modal-foot">
				{@render footer()}
			</div>
		{/if}
	</div>
</div>
