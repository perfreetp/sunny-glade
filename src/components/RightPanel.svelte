<script>
  import {
    design,
    analysisState,
    ui,
    setPillarMode,
    toggleCenterPillar,
    openDiagram,
  } from '../lib/stores.js';
  import { OVERHANG_LIMIT } from '../lib/model.js';

  $: d = $design;
  $: state = $analysisState;
  $: a = state.data;
  $: ratioPos = a ? Math.max(2, Math.min(98, ((a.ratio - 0.7) / (1.5 - 0.7)) * 100)) : 50;

  function phaseText() {
    if (state.phase === 'computing') return '正在重算实体布尔…';
    if (state.phase === 'error') return `分析失败：${state.error}`;
    return '';
  }
</script>

<aside class="panel right scroll-y">
  {#if d}
    <section class="panel-section ratio-card">
      <h3 style="justify-content:flex-start;">整体比例参考线</h3>
      {#if a}
        <div class="ratio-value" style="color:{a.ratioInfo.level === 'danger' ? 'var(--danger)' : a.ratioInfo.level === 'watch' ? 'var(--warn)' : 'var(--ok)'}">
          {a.ratio.toFixed(2)}<span class="unit">H / D₀</span>
        </div>
        <span
          class="ratio-badge"
          style="background:{a.ratioInfo.level === 'danger' ? 'var(--danger)' : a.ratioInfo.level === 'watch' ? 'var(--warn)' : 'var(--ok)'};"
        >{a.ratioInfo.label}</span>
        <div class="ratio-gauge">
          <div class="ratio-marker" style="left:{ratioPos}%;"></div>
        </div>
        <div class="ratio-scale"><span>0.7 矮宽</span><span>1.08 关注</span><span>1.22 风险</span><span>1.5 瘦高</span></div>
        <p class="hint-text" style="margin:10px 0 0;text-align:left;">{a.ratioInfo.hint}</p>
      {:else}
        <div class="hint-text" style="padding:18px 0;">{phaseText() || '等待分析…'}</div>
      {/if}
    </section>

    {#if a}
      {#each a.interfaces as it}
        <section class="iface-card">
          <div class="iface-head">
            <span class="iface-title">接口 {it.index + 1} · {it.label}</span>
            {#if it.redCount > 0}
              <span class="status-chip danger">{it.redCount} 根露边</span>
            {:else if it.suggestCenter}
              <span class="status-chip warn">悬空预警</span>
            {:else}
              <span class="status-chip ok">校验通过</span>
            {/if}
          </div>

          <div class="metric-grid">
            <div class="metric">
              <div class="v">{it.contactArea}</div>
              <div class="l">接触面 cm²(布尔)</div>
            </div>
            <div class="metric">
              <div class="v">{Math.round(it.overlapRatio * 100)}%</div>
              <div class="l">接触率</div>
            </div>
            <div class="metric">
              <div class="v" style="color:{it.overhangPct > OVERHANG_LIMIT * 100 ? 'var(--warn)' : 'var(--ink)'}">{it.overhangPct}%</div>
              <div class="l">上层悬空</div>
            </div>
          </div>
          <div class="bar" title="悬空比例，阈值 {Math.round(OVERHANG_LIMIT * 100)}%">
            <i style="width:{Math.min(100, it.overhangPct)}%;"></i>
          </div>

          <div class="ctrl-head" style="margin-bottom:5px;">
            <span class="ctrl-label">承重柱排布（每改一次自动重判）</span>
          </div>
          <div class="segmented" style="margin-bottom:8px;">
            {#each [['auto', '自动'], [2, '2 根'], [3, '3 根'], [4, '4 根']] as [mode, label]}
              <button
                class:active={String(d.pillarMode[it.key]) === String(mode)}
                on:click={() => setPillarMode(it.index, mode)}
              >{label}</button>
            {/each}
          </div>

          <div class="pillar-chips">
            {#each it.pillars as p}
              <span class="pillar-chip" class:center={p.kind === 'center'} class:bad={p.exposedUpper} title="X {p.x} · Z {p.z} cm；柱径 {(p.r * 2).toFixed(1)}cm；柱顶距上层边缘 {p.edgeUpper.toFixed(2)}cm">
                <span class="pd"></span>
                {p.label}{p.kind === 'center' ? '·中柱' : ''}
                {#if p.exposedUpper}🔴{/if}
              </span>
            {/each}
          </div>

          <div class="warn-list">
            {#each it.warnings as w}
              <div class={`warn-item ${w.level}`}>
                <span class="wi-icon">{w.level === 'danger' ? '●' : w.level === 'warn' ? '▲' : 'ℹ'}</span>
                <span>{w.text}</span>
              </div>
            {/each}
          </div>

          {#if it.suggestCenter}
            <button class="accent center-btn" on:click={() => toggleCenterPillar(it.index)}>
              ➕ 悬空超阈值 · 在接触区形心添加中柱
            </button>
          {:else if it.centerAdded}
            <button class="danger-ghost center-btn" on:click={() => toggleCenterPillar(it.index)}>
              移除该接口中柱
            </button>
          {/if}
        </section>
      {/each}

      {#if a.risks.length > 0}
        <section class="panel-section">
          <h3>运输与结构风险汇总</h3>
          <div class="risk-list">
            {#each a.risks as r}
              <div class={`risk-item ${r.level}`}>
                <span>{r.level === 'danger' ? '⛔' : r.level === 'warn' ? '⚠️' : 'ℹ️'}</span>
                <span>{r.text}</span>
              </div>
            {/each}
          </div>
        </section>
      {:else}
        <section class="panel-section">
          <h3>运输与结构风险汇总</h3>
          <div class="risk-item ok"><span>✅</span><span>当前方案无露边、无超限悬空，比例稳健，可进入出图环节。</span></div>
        </section>
      {/if}

      <button class="primary" style="height:46px;font-size:15px;" on:click={openDiagram}>
        📋 生成分层结构图（交组装师）
      </button>
    {/if}

    {#if state.phase === 'error'}
      <section class="panel-section">
        <div class="warn-item danger"><span class="wi-icon">●</span><span>实体布尔分析不可用：{state.error}</span></div>
      </section>
    {/if}
  {/if}
</aside>
