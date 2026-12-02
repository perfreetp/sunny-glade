<script>
  import { onMount, onDestroy } from 'svelte'
  import Header from './components/Header.svelte'
  import ProgramOutline from './components/ProgramOutline.svelte'
  import SidePanel from './components/SidePanel.svelte'
  import ToastHost from './components/ToastHost.svelte'
  import { initCollab, docTick, meStore, presenceStore, selectProgram } from './lib/collab.js'
  import * as M from './lib/model.js'
  import { pushToast } from './lib/ui.js'

  $: me = $meStore
  $: canEdit = me.role === 'editor'

  // 顶部超时警报所需的总时长（与大纲面板同源 Y 数据）
  $: tick = $docTick
  $: outline = M.selectOutline(tick)
  $: total = M.totalDuration(outline)
  $: capacity = M.capacityMin()
  $: over = total > capacity
  $: excess = total - capacity

  /* 远端页签上线提示（按 tabId 去重） */
  const knownPeers = new Set()
  const unsubPresence = presenceStore.subscribe((peers) => {
    for (const p of peers) {
      if (!knownPeers.has(p.tab)) {
        knownPeers.add(p.tab)
        pushToast(
          `「${p.name}」以${p.role === 'sm' ? '舞台监督' : '编排组'}身份进入了协同`,
          'info',
          2800
        )
      }
    }
  })

  onMount(() => {
    initCollab()
  })

  onDestroy(() => {
    unsubPresence()
  })

  function jumpToLongest() {
    const list = M.selectOutline()
    if (list.length === 0) return
    const longest = list.reduce((a, b) => (b.duration > a.duration ? b : a))
    selectProgram(longest.id)
    requestAnimationFrame(() => {
      document.getElementById(`block-${longest.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
    pushToast(`已定位到时长最长的节目《${longest.title}》（${longest.duration} 分钟）`, 'info', 2600)
  }
</script>

<main class="app-shell">
  <Header />

  {#if over}
    <div class="overtime-banner" role="alert">
      <span class="alert-ico" aria-hidden="true">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
          <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
          <path d="M12 9v4M12 17h.01" />
        </svg>
      </span>
      <div>
        总时长 <span class="ot-nums">{total}</span> 分钟，已超过舞台可用的
        <span class="ot-nums">{capacity}</span> 分钟上限
        <span class="ot-nums">（超出 {excess} 分钟）</span>
        —— 请压缩节目时长或调整编排。
      </div>
      <span class="ot-spacer"></span>
      <button on:click={jumpToLongest}>定位最长节目</button>
    </div>
  {/if}

  <div class="workspace">
    <ProgramOutline {canEdit} />
    <SidePanel />
  </div>

  <ToastHost />
</main>
