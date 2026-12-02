<script>
  import {
    design,
    selectedIndex,
    eventLog,
    analysisState,
    patchTier,
    setTierShape,
    patchBoard,
    renameDesign,
    openStart,
  } from '../lib/stores.js';
  import {
    SIZE_MIN,
    SIZE_MAX,
    HEIGHT_MIN,
    HEIGHT_MAX,
    MAX_OFFSET_DIST,
    TIER_COLORS,
    shapeLabel,
  } from '../lib/model.js';

  $: d = $design;
  $: sel = $selectedIndex;
  $: t = d?.tiers?.[sel];
  $: analysis = $analysisState.data;

  function pct(v, min, max) {
    return `${Math.round(((v - min) / (max - min)) * 100)}%`;
  }
  function fmtTime(time) {
    try {
      return new Date(time).toLocaleTimeString('zh-CN', { hour12: false });
    } catch {
      return '';
    }
  }
  // 某一层相邻接口的风险徽标
  function badgesFor(i) {
    if (!analysis) return { red: false, warn: false };
    let red = false;
    let warn = false;
    for (const it of analysis.interfaces) {
      if (it.index === i || it.index === i - 1) {
        if (it.redCount > 0) red = true;
        if (it.suggestCenter || it.warnings.some((w) => w.level === 'warn')) warn = true;
      }
    }
    return { red, warn };
  }
</script>

<aside class="panel left scroll-y">
  {#if d && t}
    <section class="panel-section">
      <h3>方案</h3>
      <input
        type="text"
        value={d.name}
        maxlength="40"
        placeholder="方案名称"
        on:input={(e) => renameDesign(e.target.value)}
        aria-label="方案名称"
      />
      <div style="display:flex;align-items:center;gap:8px;margin-top:9px;">
        <span class="layer-tag" style="font-size:12px;padding:3px 9px;">客户 {d.guests} 人</span>
        <button style="flex:1;" on:click={openStart}>＋ 新建 / 改人数</button>
      </div>
    </section>

    <section class="panel-section">
      <h3>蛋糕层（点击选中）</h3>
      {#each d.tiers as tier, i}
        {@const b = badgesFor(i)}
        <button
          class="layer-row"
          class:active={sel === i}
          on:click={() => selectedIndex.set(i)}
          aria-pressed={sel === i}
        >
          <span class="layer-swatch" style="background:{tier.color};">
            {#if tier.shape === 'cylinder'}
              <svg viewBox="0 0 20 20" fill="none"><ellipse cx="10" cy="5" rx="7" ry="3" stroke="rgba(60,40,30,.7)" stroke-width="1.8"/><path d="M3 5v10c0 1.7 3.1 3 7 3s7-1.3 7-3V5" stroke="rgba(60,40,30,.7)" stroke-width="1.8"/></svg>
            {:else}
              <svg viewBox="0 0 20 20" fill="none"><rect x="3" y="3" width="14" height="14" rx="2" stroke="rgba(60,40,30,.7)" stroke-width="1.8"/></svg>
            {/if}
          </span>
          <span class="layer-meta">
            <span class="layer-name">{tier.name} <span class="layer-tag">{shapeLabel(tier.shape)}</span></span>
            <span class="layer-dims">{tier.shape === 'box' ? '边长' : '直径'} {tier.size} · 高 {tier.height}cm{#if i > 0} · 错位 {tier.offsetDist}cm/{Math.round(tier.offsetAngle)}°{/if}</span>
          </span>
          <span class="layer-badges">
            {#if b.red}<span class="mini-red-dot" title="有柱顶露边"></span>{/if}
            {#if !b.red && b.warn}<span class="mini-warn-dot" title="有悬空预警"></span>{/if}
          </span>
        </button>
      {/each}
    </section>

    <section class="panel-section">
      <h3>选中层 · {t.name} 参数</h3>

      <div class="ctrl">
        <div class="ctrl-head">
          <span class="ctrl-label">截面造型</span>
        </div>
        <div class="segmented">
          <button class:active={t.shape === 'cylinder'} on:click={() => setTierShape(sel, 'cylinder')}>
            <svg viewBox="0 0 20 20" fill="none"><ellipse cx="10" cy="5" rx="7" ry="3" stroke="currentColor" stroke-width="1.8"/><path d="M3 5v10c0 1.7 3.1 3 7 3s7-1.3 7-3V5" stroke="currentColor" stroke-width="1.8"/></svg>
            圆柱
          </button>
          <button class:active={t.shape === 'box'} on:click={() => setTierShape(sel, 'box')}>
            <svg viewBox="0 0 20 20" fill="none"><rect x="3" y="3" width="14" height="14" rx="2" stroke="currentColor" stroke-width="1.8"/></svg>
            方体
          </button>
        </div>
      </div>

      <div class="ctrl">
        <div class="ctrl-head">
          <span class="ctrl-label">{t.shape === 'box' ? '边长（整层变粗变细）' : '直径（整层变粗变细）'}</span>
          <span class="ctrl-value">{t.size}<small>cm</small></span>
        </div>
        <input
          type="range"
          min={SIZE_MIN}
          max={SIZE_MAX}
          step="0.5"
          value={t.size}
          style={`--fill:${pct(t.size, SIZE_MIN, SIZE_MAX)}`}
          aria-label="直径或边长"
          on:input={(e) => patchTier(sel, { size: Number(e.target.value) })}
        />
      </div>

      <div class="ctrl">
        <div class="ctrl-head">
          <span class="ctrl-label">高度（变高变矮）</span>
          <span class="ctrl-value">{t.height}<small>cm</small></span>
        </div>
        <input
          type="range"
          min={HEIGHT_MIN}
          max={HEIGHT_MAX}
          step="0.1"
          value={t.height}
          style={`--fill:${pct(t.height, HEIGHT_MIN, HEIGHT_MAX)}`}
          aria-label="高度"
          on:input={(e) => patchTier(sel, { height: Number(e.target.value) })}
        />
      </div>

      {#if sel > 0}
        <div class="ctrl">
          <div class="ctrl-head">
            <span class="ctrl-label">错位量（相对下层中心）</span>
            <span class="ctrl-value">{t.offsetDist}<small>cm</small></span>
          </div>
          <input
            class="orange"
            type="range"
            min="0"
            max={MAX_OFFSET_DIST}
            step="0.1"
            value={t.offsetDist}
            style={`--fill:${pct(t.offsetDist, 0, MAX_OFFSET_DIST)}`}
            aria-label="错位量"
            on:input={(e) => patchTier(sel, { offsetDist: Number(e.target.value) })}
          />
        </div>

        <div class="ctrl">
          <div class="ctrl-head">
            <span class="ctrl-label">错位角度（也可拖 3D 橙色环）</span>
            <span class="ctrl-value">{Math.round(t.offsetAngle)}<small>°</small></span>
          </div>
          <input
            class="orange"
            type="range"
            min="0"
            max="360"
            step="1"
            value={Math.round(t.offsetAngle)}
            style={`--fill:${pct(t.offsetAngle, 0, 360)}`}
            aria-label="错位角度"
            on:input={(e) => patchTier(sel, { offsetAngle: Number(e.target.value) })}
          />
        </div>
      {:else}
        <div class="note-box">底层是整座蛋糕的堆叠基准与底板定位层，不参与错位；请选中中层或顶层调整错位角度。</div>
      {/if}

      <div class="ctrl">
        <div class="ctrl-head">
          <span class="ctrl-label">翻糖配色</span>
        </div>
        <div class="color-row">
          <input type="color" value={t.color} aria-label="自定义颜色" on:input={(e) => patchTier(sel, { color: e.target.value })} />
          {#each TIER_COLORS as c}
            <button
              class="swatch-btn"
              class:active={t.color.toLowerCase() === c.toLowerCase()}
              style={`background:${c}`}
              aria-label={`配色 ${c}`}
              on:click={() => patchTier(sel, { color: c })}
            ></button>
          {/each}
        </div>
      </div>
    </section>

    <section class="panel-section">
      <h3>底板</h3>
      <div class="segmented" style="margin-bottom:10px;">
        <button class:active={d.boardShape === 'square'} on:click={() => patchBoard({ boardShape: 'square' })}>方形底板</button>
        <button class:active={d.boardShape === 'round'} on:click={() => patchBoard({ boardShape: 'round' })}>圆形底板</button>
      </div>
      <div class="ctrl" style="margin-bottom:0;">
        <div class="ctrl-head">
          <span class="ctrl-label">每边超出底层余量</span>
          <span class="ctrl-value">{d.boardMargin}<small>cm</small></span>
        </div>
        <input
          type="range"
          min="2"
          max="8"
          step="0.5"
          value={d.boardMargin}
          style={`--fill:${pct(d.boardMargin, 2, 8)}`}
          aria-label="底板余量"
          on:input={(e) => patchBoard({ boardMargin: Number(e.target.value) })}
        />
      </div>
    </section>

    <section class="panel-section">
      <h3>结构判断日志</h3>
      <div class="log-list">
        {#each $eventLog as entry (entry.id)}
          <div class={`log-entry ${entry.kind}`}>
            <span class="log-time">{fmtTime(entry.time)}</span>
            <span class="log-text">{entry.text}</span>
          </div>
        {:else}
          <div class="log-empty">每次参数修改后，柱位重排、红点与悬空判断会记录在这里。</div>
        {/each}
      </div>
    </section>
  {/if}
</aside>
