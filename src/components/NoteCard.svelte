<script>
  import { createEventDispatcher } from 'svelte'
  import { meStore } from '../lib/collab.js'
  import { setAnnotationResolved, deleteAnnotation } from '../lib/model.js'
  import { fmtDateTime } from '../lib/format.js'

  /**
   * 批注卡片。挂在节目块上时展示操作；在右侧面板中可点击回跳节目。
   * note: annotationView
   */
  export let note
  export let clickable = false
  export let programTitle = ''

  const dispatch = createEventDispatcher()
  let askingDelete = false

  function onCardClick() {
    if (clickable) dispatch('focus', note.programId)
  }
  function toggleResolved(e) {
    e.stopPropagation()
    setAnnotationResolved(note.id, !note.resolved)
  }
  function askDelete(e) {
    e.stopPropagation()
    askingDelete = true
  }
  function cancelDelete(e) {
    e.stopPropagation()
    askingDelete = false
  }
  function confirmDelete(e) {
    e.stopPropagation()
    deleteAnnotation(note.id)
    askingDelete = false
  }
</script>

<!-- svelte-ignore a11y-no-noninteractive-element-interactions a11y-no-noninteractive-tabindex -->
<div
  class="note-card"
  class:resolved={note.resolved}
  class:clickable
  style={`--note-color:${note.color || '#e11d48'}`}
  on:click={onCardClick}
  role={clickable ? 'button' : undefined}
  tabindex={clickable ? 0 : undefined}
  on:keydown={(e) => {
    if (clickable && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      onCardClick()
    }
  }}
>
  <div class="note-top">
    <span class="note-avatar" style={`background:${note.color || '#e11d48'}`}>
      {String(note.authorName || '?').slice(0, 1)}
    </span>
    <span class="note-author">{note.authorName}</span>
    {#if note.role === 'sm'}
      <span class="note-role-tag">舞台监督</span>
    {/if}
    <span class="note-time">{fmtDateTime(note.createdAt)}</span>
  </div>

  {#if programTitle}
    <div class="note-top" style="margin-bottom:3px">
      <span class="program-chip">{programTitle}</span>
    </div>
  {/if}

  <p class="note-text">{note.text}</p>

  {#if $meStore.role === 'sm'}
    <div class="note-actions">
      <button class="note-action-btn" on:click={toggleResolved}>
        {note.resolved ? '↩ 标记为未解决' : '✓ 标记已解决'}
      </button>
      {#if askingDelete}
        <button class="note-action-btn danger" on:click={confirmDelete}>确认删除</button>
        <button class="note-action-btn" on:click={cancelDelete}>取消</button>
      {:else}
        <button class="note-action-btn danger" on:click={askDelete}>删除批注</button>
      {/if}
    </div>
  {/if}
</div>
