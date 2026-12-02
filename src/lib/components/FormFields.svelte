<script>
	import FormNode from './FormNode.svelte';

	let { nodes = [], values = {}, errors = {}, interactive = true, onChange = () => {} } = $props();
</script>

{#each nodes as node (node.id)}
	<FormNode {node} {values} {errors} {interactive} {onChange} />
{/each}
