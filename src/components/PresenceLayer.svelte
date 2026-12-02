<script>
  import { onMount, onDestroy } from 'svelte'
  import { presenceStore, setPointer } from '../lib/collab.js'

  /**
   * 远端光标层：渲染所有其他页签的鼠标位置 + 名字/角色颜色标签。
   * 坐标使用大纲内容坐标系（相对 .outline-content，含滚动偏移），
   * 因此光标会随大纲一起滚动，且在两个页签布局一致时位置对齐。
   * 本组件同时负责采集本页签指针位置并节流广播（在 collab 内节流）。
   */
  let layerEl
  let scrollEl = null

  function onPointerMove(e) {
    if (!layerEl) return
    const content = layerEl.parentElement
    if (!content) return
    const r = content.getBoundingClientRect()
    setPointer(e.clientX - r.left, e.clientY - r.top, true)
  }
  function onPointerLeave() {
    setPointer(0, 0, false)
  }

  onMount(() => {
    scrollEl = layerEl.closest('.outline-scroll')
    scrollEl?.addEventListener('pointermove', onPointerMove, { passive: true })
    scrollEl?.addEventListener('pointerleave', onPointerLeave)
  })

  onDestroy(() => {
    scrollEl?.removeEventListener('pointermove', onPointerMove)
    scrollEl?.removeEventListener('pointerleave', onPointerLeave)
  })
</script>

<div class="presence-layer" bind:this={layerEl} aria-hidden="true">
  {#each $presenceStore as p (p.tab)}
    {#if p.active}
      <div
        class="remote-cursor"
        style={`--cx:${p.x}px;--cy:${p.y}px;--cc:${p.color || '#4f46e5'}`}
      >
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M4.5 2.8 L4.5 19.2 L9.2 14.9 L12.1 21.4 L14.6 20.3 L11.7 13.9 L18.6 13.9 Z"
            fill={p.color || '#4f46e5'}
            stroke="#ffffff"
            stroke-width="1.6"
            stroke-linejoin="round"
          />
        </svg>
        <span class="cursor-tag">
          {p.name}
          <span class="ct-role">{p.role === 'sm' ? '舞台监督' : '编排组'}</span>
        </span>
      </div>
    {/if}
  {/each}
</div>
