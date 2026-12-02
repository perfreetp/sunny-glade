<script>
  import { docStore, ORIGIN } from './lib/docStore.js';
  import { constrainTapestry } from './lib/geometry.js';
  import { nearestLoomWidth } from './lib/constants.js';
  import LibraryPanel from './lib/components/LibraryPanel.svelte';
  import PropertiesPanel from './lib/components/PropertiesPanel.svelte';
  import StageCanvas from './lib/components/StageCanvas.svelte';
  import RelationsBar from './lib/components/RelationsBar.svelte';

  let doc = $state(docStore.get());
  let role = $state('designer');           // designer | client
  let liveValues = $state(null);
  let liveMargins = $state(null);
  let liveSpec = $state(null);
  let warningMsg = $state('');
  let relations = $state([]);
  let toast = $state(null);
  let drawingWall = $state(false);

  $effect(() => {
    return docStore.subscribe((d) => (doc = d));
  });

  /** 属性栏/手柄统一入口:所有挂毯字段都过约束引擎 */
  function commitTapestry(changed) {
    const current = docStore.get().tapestry;
    const wall = docStore.get().wall;
    const res = constrainTapestry(current, changed, wall);
    liveSpec = res.hints.nearestSpec;
    if (res.warnings.length) {
      warningMsg = res.warnings[0];
    } else if (!changed.w) {
      warningMsg = '';
    }
    docStore.commit((d) => Object.assign(d.tapestry, res.values));
    liveValues = null;
    liveMargins = null;
  }

  function commitWall(wall) {
    docStore.commit((d) => {
      d.wall = wall;
      // 墙变小后夹住挂毯
      const t = d.tapestry;
      t.w = Math.min(t.w, wall.w);
      t.h = Math.min(t.h, wall.h);
      t.x = Math.min(t.x, wall.w - t.w);
      t.bottom = Math.min(t.bottom, wall.h - t.h);
    });
  }

  function removeRef(id) {
    docStore.removeRef(id);
  }

  function setBgImage(bg) {
    docStore.commit((d) => { d.bgImage = bg; });
  }

  function resetAll() {
    if (!confirm('重置为默认示例文档?当前修改将清除。')) return;
    docStore.resetDoc();
    liveValues = null; liveMargins = null; liveSpec = null; warningMsg = '';
  }

  const currentSpec = $derived(liveSpec ?? (doc ? nearestLoomWidth(doc.tapestry.w) : null));
</script>

<div class="app">
  <header class="topbar">
    <div class="logo">
      挂毯立面排版工作室
      <small>Tapestry Layout Studio · Svelte + Paper.js</small>
    </div>
    <div class="spacer"></div>
    <span class="collab-dot"><i></i> 同文档实时协同 · 端 {ORIGIN.slice(0, 4)}</span>
    <div class="role-switch" role="group" aria-label="角色切换">
      <button class={role === 'designer' ? 'active' : ''} onclick={() => (role = 'designer')}>设计师</button>
      <button class={role === 'client' ? 'active' : ''} onclick={() => (role = 'client')}>甲方</button>
    </div>
    {#if role === 'designer'}
      <button class="btn ghost" onclick={resetAll}>重置示例</button>
    {/if}
  </header>

  {#if role === 'client'}
    <div class="client-banner">
      <b>甲方确认视图</b>
      <span>仅显示参照层与尺寸标注,挂毯为虚线轮廓。可移动人形与家具检查遮挡(如床头灯是否被压),改动实时回到设计师侧。</span>
    </div>
  {/if}

  <div class="workspace" class:client-mode={role === 'client'}>
    <aside class="side left">
      {#if role === 'designer'}
        <LibraryPanel bind:role />
      {:else}
        <div class="section-title">甲方操作指引</div>
        <div class="hint-block">
          1. 在画布上直接<b>拖动</b>人形或家具(参照层已锁定比例,只能平移)。<br />
          2. 观察人形与沙发移动后,挂毯是否压住床头灯等物件。<br />
          3. 你的每次移动都会<b>实时同步</b>到设计师文档。<br /><br />
          干涉校核结果见右栏,或画布底部的红色提示条。
        </div>
      {/if}
    </aside>

    <main>
      <StageCanvas
        bind:role
        bind:liveValues
        bind:liveMargins
        bind:liveSpec
        bind:warningMsg
        bind:relations
        bind:toast
        bind:drawingWall
      />
    </main>

    <aside class="side right">
      {#if role === 'designer'}
        <PropertiesPanel
          bind:doc
          bind:liveValues
          bind:liveMargins
          liveSpec={currentSpec}
          bind:warningMsg
          bind:role
          onCommit={commitTapestry}
          onWallCommit={commitWall}
          onRemoveRef={removeRef}
          onBgImage={setBgImage}
        />
        <RelationsBar bind:relations bind:doc />
      {:else}
        <!-- 甲方:只开参照层与尺寸标注,结构属性不开放 -->
        <RelationsBar bind:relations bind:doc />
        <div class="section-title">文档说明</div>
        <div class="hint-block">
          此文档由设计师维护挂毯尺寸、整幅规格与色卡编号。甲方视图仅保留参照层与尺寸标注,
          可在画布上移动参照件校核遮挡;所有改动通过同文档实时通道回到设计师侧。
        </div>
      {/if}
    </aside>
  </div>
</div>

<style>
  .workspace { min-height: 0; }
  .workspace.client-mode { grid-template-columns: 240px minmax(0, 1fr) 308px; }
  main { min-width: 0; min-height: 0; overflow: hidden; }
</style>
