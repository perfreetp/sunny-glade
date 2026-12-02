<script>
  import { REFERENCE_LIBRARY } from '../library.js';

  let { role = $bindable('designer') } = $props();

  function onDragStart(e, item) {
    e.dataTransfer.setData('application/x-ref-type', item.type);
    e.dataTransfer.effectAllowed = 'copy';
  }
</script>

<div class="section-title">参照素材库</div>
<div class="hint-block" style="margin-bottom: 10px">
  拖到墙面上即按<b>真实尺寸</b>放置。人形固定身高 <b>1.75 m</b>,落地;参照层锁定,仅可平移用于比例校核。
</div>

{#each REFERENCE_LIBRARY.filter((i) => i.type === 'human') as item (item.type)}
  <div
    class="lib-item human"
    draggable={role === 'designer'}
    ondragstart={(e) => onDragStart(e, item)}
    role="button"
    tabindex="0"
  >
    <div class="n">🧍 {item.name}</div>
    <div class="d">{item.desc}</div>
  </div>
{/each}

<div class="section-title">家具轮廓</div>
{#each REFERENCE_LIBRARY.filter((i) => i.type !== 'human') as item (item.type)}
  <div
    class="lib-item furniture"
    draggable={role === 'designer'}
    ondragstart={(e) => onDragStart(e, item)}
    role="button"
    tabindex="0"
  >
    <div class="n">{item.name}</div>
    <div class="d">{item.desc}</div>
  </div>
{/each}

{#if role === 'client'}
  <div class="hint-block" style="margin-top: 14px">
    甲方视图不可新增素材,可直接在画布上<b>移动现有人形与家具</b>,改动实时同步给设计师。
  </div>
{/if}
