<script>
  import { LOOM_WIDTHS, MAX_LOOM_WIDTH } from '../constants.js';

  let {
    doc = $bindable(null),
    liveValues = $bindable(null),
    liveMargins = $bindable(null),
    liveSpec = $bindable(null),
    warningMsg = $bindable(''),
    role = $bindable('designer'),
    onCommit = () => {},
    onWallCommit = () => {},
    onRemoveRef = () => {},
    onBgImage = () => {}
  } = $props();

  // 属性栏显示值:拖动期间取 live 值,否则取文档值,实现联动
  const tap = $derived(liveValues ?? doc?.tapestry);
  const margins = $derived(liveMargins ?? (doc ? {
    left: doc.tapestry.x,
    right: doc.wall.w - doc.tapestry.x - doc.tapestry.w
  } : null));

  let bgInput = $state();

  function num(v) {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  }

  function patch(field, raw) {
    const v = num(raw);
    onCommit({ [field]: v });
  }

  function patchWall(field, raw) {
    const v = Math.max(0.8, num(raw));
    onWallCommit({ ...doc.wall, [field]: v });
  }

  function pickSpec(spec) {
    onCommit({ w: spec });
  }

  function patchCard(id, color) {
    const cards = doc.tapestry.colorCards.map((c) => (c.id === id ? { ...c, color } : c));
    onCommit({ colorCards: cards });
  }

  function onFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onBgImage({ dataUrl: reader.result, opacity: 0.35, fitW: doc.wall.w });
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  const overMax = $derived(tap && tap.w > MAX_LOOM_WIDTH);
</script>

{#if doc && tap}
  <!-- 墙面 -->
  <div class="section-title">墙面基准框</div>
  <div class="row2">
    <div class="field">
      <label for="wall-w">铺装宽度 <b>{doc.wall.w.toFixed(2)} m</b></label>
      <input id="wall-w" type="number" step="0.05" min="0.8" value={doc.wall.w.toFixed(2)}
             oninput={(e) => patchWall('w', e.target.value)} disabled={role === 'client'} />
    </div>
    <div class="field">
      <label for="wall-h">铺装高度 <b>{doc.wall.h.toFixed(2)} m</b></label>
      <input id="wall-h" type="number" step="0.05" min="0.8" value={doc.wall.h.toFixed(2)}
             oninput={(e) => patchWall('h', e.target.value)} disabled={role === 'client'} />
    </div>
  </div>
  <div class="field">
    <label for="wall-name">立面名称</label>
    <input id="wall-name" type="text" value={doc.wall.name}
           oninput={(e) => onWallCommit({ ...doc.wall, name: e.target.value })}
           disabled={role === 'client'} />
  </div>
  {#if role === 'designer'}
    <button class="btn" style="width:100%" onclick={() => bgInput?.click()}>📥 导入空间平面/立面对位图</button>
    <input bind:this={bgInput} type="file" accept="image/*" onchange={onFile} hidden />
    {#if doc.bgImage}
      <div class="hint-block" style="margin-top:8px">
        底图已导入(透明度 35%,仅本端显示)。
      </div>
    {/if}
  {/if}

  <!-- 挂毯尺寸联动 -->
  <div class="section-title">挂毯尺寸 · 联动属性</div>
  <div class="row2">
    <div class="field">
      <label for="tap-w">宽度 W <b>{tap.w.toFixed(2)} m</b></label>
      <input id="tap-w" type="number" step="0.01" min="0.3" value={tap.w.toFixed(3)}
             oninput={(e) => patch('w', e.target.value)} disabled={role === 'client'} />
    </div>
    <div class="field">
      <label for="tap-h">高度 H <b>{tap.h.toFixed(2)} m</b></label>
      <input id="tap-h" type="number" step="0.01" min="0.3" value={tap.h.toFixed(3)}
             oninput={(e) => patch('h', e.target.value)} disabled={role === 'client'} />
    </div>
  </div>
  <div class="field">
    <label for="tap-bottom">离地悬挂高度 <b>{tap.bottom.toFixed(2)} m</b></label>
    <input id="tap-bottom" type="number" step="0.01" min="0" value={tap.bottom.toFixed(3)}
           oninput={(e) => patch('bottom', e.target.value)} disabled={role === 'client'} />
  </div>
  <div class="row2">
    <div class="field">
      <label for="margin-l">左边距 <b>{margins.left.toFixed(2)} m</b></label>
      <input id="margin-l" type="number" step="0.01" min="0" value={margins.left.toFixed(3)}
             oninput={(e) => patch('x', num(e.target.value))} disabled={role === 'client'} />
    </div>
    <div class="field">
      <label for="margin-r">右边距 <b>{margins.right.toFixed(2)} m</b></label>
      <input id="margin-r" type="number" step="0.01" min="0" value={margins.right.toFixed(3)}
             oninput={(e) => patch('x', doc.wall.w - tap.w - num(e.target.value))}
             disabled={role === 'client'} />
    </div>
  </div>

  <!-- 整幅规格 -->
  <div class="section-title">织造整幅规格</div>
  <div class="spec-pills">
    {#each LOOM_WIDTHS as spec (spec)}
      <button
        class="spec-pill {liveSpec === spec || (!liveSpec && Math.abs(spec - tap.w) < 0.04) ? 'active' : ''} {spec === MAX_LOOM_WIDTH && overMax ? 'over' : ''}"
        onclick={() => pickSpec(spec)}
        disabled={role === 'client'}
      >
        {spec.toFixed(1)} m
      </button>
    {/each}
  </div>
  <div class="hint-block" style="margin-top:8px">
    最大可织幅宽 <b>{MAX_LOOM_WIDTH.toFixed(1)} m</b>:拖边超出即贴边停住,并提示最近整幅(2.8 / 3.0 / 3.5 m)。
    {#if warningMsg}<br /><span style="color:var(--warn);font-weight:600">{warningMsg}</span>{/if}
  </div>

  <!-- 配色 -->
  <div class="section-title">色卡编号(随挂毯定位)</div>
  <div class="swatches">
    {#each doc.tapestry.colorCards as cc (cc.id)}
      <div class="swatch">
        <div class="box" style="background:{cc.color}"></div>
        <input type="color" value={cc.color} oninput={(e) => patchCard(cc.id, e.target.value)}
               disabled={role === 'client'} />
        <div class="no">{cc.no}</div>
      </div>
    {/each}
  </div>

  <!-- 参照件管理 -->
  <div class="section-title">参照层 · 已锁定</div>
  {#each doc.references as ref (ref.id)}
    <div class="ref-row">
      <div class="meta">
        <div class="n">{ref.type === 'human' ? '🧍' : '🛋'} {ref.name}</div>
        <div class="p">x {ref.x.toFixed(2)} · 底高 {ref.bottom.toFixed(2)} · {ref.w.toFixed(2)}×{ref.h.toFixed(2)} m</div>
      </div>
      <span class="badge">v{ref.v ?? 0}</span>
      {#if role === 'designer'}
        <button class="icon-btn" title="删除参照件" onclick={() => onRemoveRef(ref.id)}>✕</button>
      {/if}
    </div>
  {/each}
{/if}
