<script>
  import { onMount, onDestroy } from 'svelte';
  import { PaperScene } from '../paperScene.js';
  import { docStore } from '../docStore.js';
  import { getLibraryItem } from '../library.js';

  let {
    role = $bindable('designer'),
    liveValues = $bindable(null),
    liveMargins = $bindable(null),
    liveSpec = $bindable(null),
    warningMsg = $bindable(''),
    relations = $bindable([]),
    toast = $bindable(''),
    drawingWall = $bindable(false)
  } = $props();

  let canvasEl;
  let wrapEl;
  let scene;
  let unsub;
  let dragOver = $state(false);
  let wallPreview = $state(null);
  let toastTimer;

  function showToast(msg, warn = false) {
    toast = { text: msg, warn };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = null), 2600);
  }

  onMount(() => {
    scene = new PaperScene(canvasEl, {
      onRefMove: (id, x, bottom) => docStore.moveRef(id, x, bottom),
      onRefDrop: (item) => docStore.addRef(item),
      onTapLive: (values, margins, hints, spec) => {
        liveValues = values;
        liveMargins = margins;
        liveSpec = spec;
      },
      onTapCommit: (tap, spec) => {
        docStore.commit((d) => { d.tapestry = tap; });
        liveValues = null;
        liveMargins = null;
        liveSpec = spec;
        if (spec) showToast(`已记录最近整幅规格 ${spec.toFixed(1)} m`);
      },
      onWallCommit: (wall) => {
        docStore.commit((d) => { d.wall = { ...d.wall, ...wall }; });
        drawingWall = false;
        scene.setDrawWall(false);
        wallPreview = null;
        showToast(`墙面基准框已更新为 ${wall.w.toFixed(2)} × ${wall.h.toFixed(2)} m`);
      },
      onWallPreview: (a, b) => {
        wallPreview = {
          w: Math.abs(b.x - a.x),
          h: Math.abs(b.bottom - a.bottom)
        };
      },
      onWarning: (msg) => { warningMsg = msg || ''; },
      onRelations: (rels, warnings) => {
        relations = rels;
        // 仅保留首条画布级警示,避免抖动
        if (warnings.length && !warningMsg) warningMsg = warnings[0];
      }
    });

    unsub = docStore.subscribe((doc) => {
      scene.setDoc(doc);
      scene.setRole(role);
    });
    if (typeof window !== 'undefined') window.__scene = scene;
  });

  // 角色切换
  $effect(() => {
    scene?.setRole(role);
  });

  $effect(() => {
    scene?.setDrawWall(drawingWall);
  });

  onDestroy(() => {
    unsub?.();
    scene?.destroy();
  });

  /* —— 素材库 HTML5 拖放 —— */
  function onDrop(e) {
    e.preventDefault();
    dragOver = false;
    const type = e.dataTransfer.getData('application/x-ref-type');
    const item = getLibraryItem(type);
    if (!item || !scene) return;
    const rect = canvasEl.getBoundingClientRect();
    const point = new scene.paper.Point(e.clientX - rect.left, e.clientY - rect.top);
    scene.dropLibrary(item, point);
    showToast(`已投放 ${item.name}(按实际尺寸 ${item.w.toFixed(2)}×${item.h.toFixed(2)} m)`);
  }

  function onDragOver(e) {
    if (e.dataTransfer.types.includes('application/x-ref-type')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      dragOver = true;
    }
  }

  function exportDoc(kind) {
    scene.export(kind, docStore.get());
    showToast(kind === 'svg' ? '已导出 SVG 矢量立面确认稿' : '已导出 PNG 立面确认稿');
  }
</script>

<div
  class="stage-wrap"
  class:drag-over={dragOver}
  role="region"
  aria-label="立面排版画布,可将素材拖放到此区域"
  bind:this={wrapEl}
  ondragover={onDragOver}
  ondragleave={() => (dragOver = false)}
  ondrop={onDrop}
>
  <canvas bind:this={canvasEl}></canvas>

  {#if role === 'designer'}
    <div class="stage-toolbar">
      <button
        class="btn {drawingWall ? 'primary' : ''}"
        onclick={() => (drawingWall = !drawingWall)}
      >
        {drawingWall ? '✕ 取消拉框' : '▱ 拉墙面基准框'}
      </button>
      <button class="btn" onclick={() => exportDoc('svg')}>导出 SVG</button>
      <button class="btn primary" onclick={() => exportDoc('png')}>导出确认稿 PNG</button>
    </div>
  {/if}

  {#if wallPreview}
    <div class="chip" style="position:absolute;top:60px;right:12px;left:auto">
      预览框 {wallPreview.w.toFixed(2)} × {wallPreview.h.toFixed(2)} m,松开心成
    </div>
  {/if}

  {#if toast}
    <div class="toast {toast.warn ? 'warn' : ''}">{toast.text}</div>
  {/if}

  <div class="stage-hint">
    {#if role === 'designer'}
      <span class="chip">拖挂毯边/角:幅宽约束联动 · 拖面:整体移动</span>
      <span class="chip">参照层 🔒 锁定:仅可平移校核比例</span>
      {#if warningMsg}<span class="chip warn">{warningMsg}</span>{/if}
    {:else}
      <span class="chip">甲方视图:仅参照层 + 尺寸标注,移动人形/沙发观察是否压住床头灯</span>
      {#if warningMsg}<span class="chip warn">{warningMsg}</span>{/if}
    {/if}
  </div>
</div>
