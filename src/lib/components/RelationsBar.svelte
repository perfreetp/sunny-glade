<script>
  let { relations = $bindable([]), doc = $bindable(null) } = $props();

  const REL_TEXT = {
    free: '无干涉',
    below: '位于挂毯下方',
    behind: '投影重叠(挂毯在上)',
    cross: '越过挂毯底边'
  };
</script>

<div class="section-title">遮挡 / 干涉校核</div>
{#if relations.length === 0}
  <div class="hint-block">暂无参照件</div>
{/if}
{#each relations as r (r.id)}
  <div class="relation-item {r.relation}">
    <span>{r.type === 'human' ? '🧍' : '🛋'} {r.name}</span>
    <span>{REL_TEXT[r.relation] || r.relation}</span>
  </div>
{/each}

{#if doc}
  <div class="section-title">图层说明</div>
  <div class="hint-block">
    层级自下而上:底图 → <b>挂毯</b> → 参照层(家具/人形)→ 标注。<br />
    家具与挂毯投影重叠时,家具位于挂毯之下;人形接触挂毯文字/色卡带时会被停住避让。
  </div>
{/if}
