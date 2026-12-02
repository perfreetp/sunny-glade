<script>
	import Icon from './Icon.svelte';
	import { editor, dismissToast } from '../builder/editor.svelte.js';

	const iconFor = (type) => (type === 'success' ? 'success' : type === 'error' ? 'warn' : type === 'warning' ? 'warn' : 'info');
</script>

<div class="toast-stack" aria-live="polite">
	{#each editor.toasts as t (t.id)}
		<div class="toast {t.type}" role={t.type === 'error' ? 'alert' : 'status'} data-toast-type={t.type}>
			<Icon name={iconFor(t.type)} size={17} />
			<span>{t.message}</span>
			<button class="toast-close" onclick={() => dismissToast(t.id)} aria-label="关闭提示">
				<Icon name="close" size={13} />
			</button>
		</div>
	{/each}
</div>

<style>
	.toast-close {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		color: rgba(255, 255, 255, 0.7);
		margin-left: 2px;
	}
	.toast-close:hover {
		background: rgba(255, 255, 255, 0.18);
		color: #fff;
	}
</style>
