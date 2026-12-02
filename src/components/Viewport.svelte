<script>
  import { onMount, onDestroy } from 'svelte';
  import { CakeScene } from '../lib/scene.js';
  import {
    design,
    analysisState,
    selectedIndex,
    manifoldPhase,
    rotateSelectedBy,
    beginRingGesture,
  } from '../lib/stores.js';

  $: kernelText =
    $manifoldPhase === 'loading'
      ? 'manifold-3d 实体内核加载中…'
      : $manifoldPhase === 'error'
        ? '实体内核加载失败（接触面分析不可用）'
        : $analysisState.phase === 'computing'
          ? 'manifold-3d 布尔重算中…'
          : 'manifold-3d 实体布尔内核就绪';

  let mountEl;
  let scene = null;
  let sceneError = '';

  let latestDesign = null;
  let latestAnalysis = null;
  let latestSelected = 1;
  let rafId = 0;
  let lastCreated = null;
  let framePending = false;
  const unsubs = [];

  function scheduleSync() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (scene) scene.sync(latestDesign, latestAnalysis, latestSelected);
    });
  }

  onMount(() => {
    try {
      scene = new CakeScene(mountEl, {
        onSelectTier: (i) => selectedIndex.set(i),
        onRingDelta: (deg) => rotateSelectedBy(deg),
        onRingBegin: () => beginRingGesture(),
      });
      // 初始空场景也刷一次
      scene.sync(null, null, latestSelected);
      // 调试/自动化桥接（只读场景句柄）
      if (typeof window !== 'undefined') window.__cakeScene = scene;
    } catch (err) {
      console.error('CakeScene init failed', err);
      sceneError = String(err?.message || err);
    }

    unsubs.push(
      design.subscribe((d) => {
        latestDesign = d;
        if (d && d.createdAt !== lastCreated) {
          lastCreated = d.createdAt;
          framePending = true;
        }
        scene?.setAutoRotate(!!d?.flags?.autoRotate);
        scheduleSync();
      }),
    );
    unsubs.push(
      analysisState.subscribe((s) => {
        latestAnalysis = s.phase === 'ready' ? s.data : latestAnalysis;
        scheduleSync();
        if (s.phase === 'ready' && framePending && scene) {
          framePending = false;
          scene.frameView(s.data);
        }
      }),
    );
    unsubs.push(
      selectedIndex.subscribe((i) => {
        latestSelected = i;
        scene?.setSelected(i);
        scheduleSync();
      }),
    );
  });

  onDestroy(() => {
    unsubs.forEach((u) => u());
    if (rafId) cancelAnimationFrame(rafId);
    scene?.dispose();
    scene = null;
  });
</script>

<div class="viewport-wrap" bind:this={mountEl}>
  {#if sceneError}
    <div class="viewport-empty">
      <div>
        <div style="font-size:16px;font-weight:800;color:var(--danger);margin-bottom:8px;">三维渲染初始化失败</div>
        <div>{sceneError}</div>
        <div style="margin-top:10px;">请使用支持 WebGL2 的现代浏览器（Edge / Chrome）并开启硬件加速。</div>
      </div>
    </div>
  {/if}

  <div class="hud hud-tips">
    <b>操作</b>：空白处拖动旋转视角 · 滚轮缩放 · 右键平移<br />
    点击蛋糕层选中；拖动选中层外围的 <b style="color:var(--orange-deep)">橙色环形把手</b> 转错位角度<br />
    柱顶 <b style="color:var(--danger)">红点</b> = 承重柱露出上层边缘
  </div>

  <div class="hud hud-kernel">
    <span class="kernel-dot" class:ready={$manifoldPhase === 'ready' && $analysisState.phase !== 'computing'} class:error={$manifoldPhase === 'error'}></span>
    {kernelText}
  </div>
</div>
