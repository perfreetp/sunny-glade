<script>
  import { onMount } from 'svelte';
  import {
    startNewCake,
    continueSaved,
    ui,
    design,
    loadSavedDesign,
  } from '../lib/stores.js';
  import { bottomSizeForGuests, servingLabelForGuests } from '../lib/model.js';

  let guests = 20;
  let shape = 'cylinder';
  let cakeName = '';
  let hasSaved = false;
  let savedInfo = null;

  onMount(() => {
    const saved = loadSavedDesign();
    hasSaved = !!saved;
    if (saved) {
      savedInfo = { guests: saved.guests, name: saved.name, updated: saved.createdAt };
    }
    if ($design) {
      guests = $design.guests || 20;
      shape = $design.tiers[0]?.shape || 'cylinder';
      cakeName = $design.name || '';
    }
  });

  function clampGuests(v) {
    const n = Math.round(Number(v) || 1);
    return Math.max(1, Math.min(120, n));
  }
  function stepGuests(d) {
    guests = clampGuests(guests + d);
  }
  function create() {
    startNewCake({ guests: clampGuests(guests), shape, name: cakeName.trim() });
  }
  function resume() {
    continueSaved();
  }
  function cancel() {
    ui.update((u) => ({ ...u, view: 'studio' }));
  }

  $: bottomSize = bottomSizeForGuests(guests);
  $: servingLabel = servingLabelForGuests(guests);
</script>

<div class="start-overlay" role="dialog" aria-modal="true" aria-label="新建三层蛋糕">
  <div class="start-card">
    <div class="start-logo">
      <svg class="brand-mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="6" y="46" width="52" height="8" rx="3" fill="#d9c08a" />
        <rect x="12" y="32" width="40" height="14" rx="4" fill="#e79ab2" />
        <rect x="18" y="20" width="28" height="12" rx="4" fill="#f0cd86" />
        <rect x="24" y="10" width="16" height="10" rx="3.5" fill="#8fcfbd" />
        <circle cx="32" cy="7" r="3" fill="#d65d7a" />
        <path d="M32 10v-3" stroke="#7a5c22" stroke-width="1.6" stroke-linecap="round" />
      </svg>
      <div>
        <h1>新建三层翻糖蛋糕</h1>
      </div>
    </div>
    <p class="sub">
      先按客户人数确定底层直径，再逐层收分。进入工作台后可逐层调整直径、高度与错位角度，
      系统用 manifold-3d 实体重算接触面与承重柱位，最后输出给组装师的分层结构图。
    </p>

    <label class="field-label" for="cake-name">方案名称（可选）</label>
    <input id="cake-name" type="text" placeholder="例如：林女士婚礼甜品台 · 三层异形" bind:value={cakeName} maxlength="40" />

    <span class="field-label">客户人数 —— 决定底层直径</span>
    <div class="guests-row">
      <div class="stepper">
        <button type="button" aria-label="减少人数" on:click={() => stepGuests(-2)}>−</button>
        <input type="number" min="1" max="120" bind:value={guests} on:change={() => (guests = clampGuests(guests))} />
        <button type="button" aria-label="增加人数" on:click={() => stepGuests(2)}>＋</button>
      </div>
      <div class="size-preview">
        人数档：{servingLabel}<br />
        建议底层{shape === 'box' ? '边长' : '直径'} <b>≈ {bottomSize} cm</b>
        （三层按 0.72 / 0.52 收分）
      </div>
    </div>

    <span class="field-label">每层截面造型（进入后仍可逐层切换）</span>
    <div class="segmented" style="max-width: 320px;">
      <button class:active={shape === 'cylinder'} on:click={() => (shape = 'cylinder')}>
        <svg viewBox="0 0 20 20" fill="none"><ellipse cx="10" cy="5" rx="7" ry="3" stroke="currentColor" stroke-width="1.8"/><path d="M3 5v10c0 1.7 3.1 3 7 3s7-1.3 7-3V5" stroke="currentColor" stroke-width="1.8"/></svg>
        圆柱层
      </button>
      <button class:active={shape === 'box'} on:click={() => (shape = 'box')}>
        <svg viewBox="0 0 20 20" fill="none"><rect x="3" y="3" width="14" height="14" rx="2" stroke="currentColor" stroke-width="1.8"/></svg>
        方体层
      </button>
    </div>

    <div class="start-actions">
      <button class="primary" type="button" on:click={create}>创建三层蛋糕，进入三维编辑 →</button>
      {#if hasSaved}
        <button type="button" on:click={resume}>
          继续上次方案{savedInfo ? `（${savedInfo.guests} 人 · ${savedInfo.name || '未命名'}）` : ''}
        </button>
      {/if}
      {#if $design}
        <button class="ghost" type="button" on:click={cancel}>取消，返回当前方案</button>
      {/if}
    </div>

    <div class="start-features">
      <span class="feature-chip">Svelte 界面</span>
      <span class="feature-chip">three.js 三维渲染</span>
      <span class="feature-chip">manifold-3d 实体布尔</span>
      <span class="feature-chip">柱位红点校验</span>
      <span class="feature-chip">组装结构图导出</span>
    </div>
  </div>
</div>
