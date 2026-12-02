<script>
  import { onMount } from 'svelte';
  import {
    ui,
    design,
    analysisState,
    startAnalysisLoop,
    openStart,
    openDiagram,
    toggleFlag,
  } from './lib/stores.js';
  import StartScreen from './components/StartScreen.svelte';
  import Viewport from './components/Viewport.svelte';
  import LeftPanel from './components/LeftPanel.svelte';
  import RightPanel from './components/RightPanel.svelte';
  import DiagramSheet from './components/DiagramSheet.svelte';

  onMount(() => {
    startAnalysisLoop();
  });

  $: d = $design;
  $: columns = `${$ui.leftOpen ? 302 : 0}px minmax(0, 1fr) ${$ui.rightOpen ? 386 : 0}px`;
  $: diagramReady = !!$analysisState.data;

  const flagToggles = [
    { key: 'showGuides', label: '参考线', orange: false },
    { key: 'showContact', label: '接触面', orange: false },
    { key: 'showPillars', label: '承重柱', orange: false },
    { key: 'autoRotate', label: '自动旋转', orange: true },
  ];
</script>

<div class="app">
  <header class="topbar">
    <div class="brand">
      <svg class="brand-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="6" y="46" width="52" height="8" rx="3" fill="#d9c08a" />
        <rect x="12" y="32" width="40" height="14" rx="4" fill="#e79ab2" />
        <rect x="18" y="20" width="28" height="12" rx="4" fill="#f0cd86" />
        <rect x="24" y="10" width="16" height="10" rx="3.5" fill="#8fcfbd" />
        <circle cx="32" cy="7" r="3" fill="#d65d7a" />
        <path d="M32 10v-3" stroke="#7a5c22" stroke-width="1.6" stroke-linecap="round" />
      </svg>
      <div>
        <div class="brand-title">翻糖蛋糕结构工作台</div>
        <div class="brand-sub">多层异形蛋糕 · 逐层调径 / 高度 / 错位 · 柱位布尔校验</div>
      </div>
    </div>

    <button on:click={openStart} title="按客户人数新建三层蛋糕">＋ 新建蛋糕</button>

    <div class="topbar-spacer"></div>

    {#if d}
      {#each flagToggles as f}
        <button
          class="tool-toggle {f.orange ? 'orange-on' : ''}"
          class:on={d.flags[f.key]}
          on:click={() => toggleFlag(f.key)}
          title={`切换${f.label}`}
        >
          <span class="dot"></span><span class="lbl">{f.label}</span>
        </button>
      {/each}
      <button class="tool-toggle" class:on={$ui.leftOpen} on:click={() => ui.update((u) => ({ ...u, leftOpen: !u.leftOpen }))}>
        <span class="lbl">图层栏</span>
      </button>
      <button class="tool-toggle" class:on={$ui.rightOpen} on:click={() => ui.update((u) => ({ ...u, rightOpen: !u.rightOpen }))}>
        <span class="lbl">分析栏</span>
      </button>
      <button class="primary" on:click={openDiagram} disabled={!diagramReady} title="生成给组装师的分层结构图">
        📋 交付结构图
      </button>
    {/if}
  </header>

  <main class="workspace" style="grid-template-columns:{columns};">
    {#if $ui.leftOpen}
      <LeftPanel />
    {/if}
    <Viewport />
    {#if $ui.rightOpen}
      <RightPanel />
    {/if}
  </main>

  {#if $ui.view === 'start'}
    <StartScreen />
  {/if}

  {#if $ui.view === 'diagram'}
    <DiagramSheet />
  {/if}
</div>
