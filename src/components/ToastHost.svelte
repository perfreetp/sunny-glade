<script>
  import { toasts, dismissToast } from '../lib/ui.js'

  const ICON = { info: 'i', success: '✓', warn: '!', error: '×' }
</script>

<div class="toast-host" aria-live="polite">
  {#each $toasts as t (t.id)}
    <div class="toast {t.kind}" role="status">
      <span class="t-ico">{ICON[t.kind] || 'i'}</span>
      <span>{t.message}</span>
      <button class="t-close" aria-label="关闭通知" on:click={() => dismissToast(t.id)}>×</button>
    </div>
  {/each}
</div>
