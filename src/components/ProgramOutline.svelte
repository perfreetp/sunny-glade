<script>
  import { onMount, onDestroy } from 'svelte'
  import { docTick, presenceStore, selectedStore, selectProgram } from '../lib/collab.js'
  import { dropHint } from '../lib/ui.js'
  import * as M from '../lib/model.js'
  import ProgramBlock from './ProgramBlock.svelte'
  import PresenceLayer from './PresenceLayer.svelte'

  export let canEdit = true

  $: rev = $docTick
  $: outline = M.selectOutline(rev)
  $: dupMap = M.duplicateTitleMap(outline)
  $: total = M.totalDuration(outline)
  $: capacity = M.capacityMin()
  $: over = total > capacity
  $: pct = Math.min(100, Math.round((total / capacity) * 100))
  $: peers = $presenceStore
  $: selectedId = $selectedStore

  function addProgram() {
    const id = M.addProgram({ title: '新节目', duration: 8 })
    selectProgram(id)
    requestAnimationFrame(() => {
      document.getElementById(`block-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  function clearDropHint() {
    dropHint.set(null)
  }

  onMount(() => {
    window.addEventListener('dragend', clearDropHint)
  })
  onDestroy(() => {
    window.removeEventListener('dragend', clearDropHint)
  })
</script>

<section class="panel outline-panel" aria-label="节目大纲">
  <div class="outline-toolbar">
    <div class="tb-text">
      <h2>
        节目大纲
        <span class="count-pill">{outline.length} 个节目</span>
        {#if dupMap.size > 0}
          <span class="count-pill" style="background:var(--warn-soft);color:var(--warn)" title="重名节目允许保留，此处为提示">
            ⚠ {dupMap.size} 组重名
          </span>
        {/if}
      </h2>
      <p class="tb-sub">
        拖动左侧手柄或用 ↑↓ 调整顺序；顺序通过 Yjs CRDT 合并，两个页签同时拖动也不会互相覆盖。
      </p>
    </div>
    <button class="btn-primary" on:click={addProgram} disabled={!canEdit} title={canEdit ? '新增一个节目' : '仅编排组可新增节目'}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
      添加节目
    </button>
  </div>

  <div class="duration-meter" aria-live="polite">
    <div class="dm-nums">
      <span class="dm-total" style={over ? 'color:var(--danger)' : ''}>{total}</span>
      <span class="dm-cap">/ {capacity} 分钟</span>
    </div>
    <div class="dm-bar-wrap">
      <div class="dm-bar" class:over={over} style={`width:${pct}%`}></div>
    </div>
    <div class="dm-status" class:ok={!over} class:over={over}>
      {#if over}
        超出 {total - capacity} 分钟
      {:else}
        剩余 {capacity - total} 分钟
      {/if}
    </div>
  </div>

  <div class="outline-scroll">
    <div class="outline-content">
      {#each outline as p, i (p.id)}
        <ProgramBlock
          {p}
          index={i}
          count={outline.length}
          {peers}
          canEdit={canEdit}
          selected={selectedId === p.id}
          dupCount={dupMap.get((p.title || '').trim()) || 0}
          overTotal={over}
          nextId={outline[i + 1] ? outline[i + 1].id : null}
        />
      {:else}
        <div class="empty-state">
          <div class="es-ico">🎭</div>
          <h3>节目单还是空的</h3>
          <p>编排组点击右上角「添加节目」开始搭建大纲；<br />每个节目下可以挂演员表和道具需求。</p>
          {#if canEdit}
            <button class="btn-primary" on:click={addProgram}>＋ 添加第一个节目</button>
          {/if}
        </div>
      {/each}

      <PresenceLayer />
    </div>
  </div>
</section>
