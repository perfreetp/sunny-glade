<script>
  import { design, analysisState, backToStudio } from '../lib/stores.js';
  import { renderDiagramSvg } from '../lib/diagram.js';

  $: d = $design;
  $: a = $analysisState.data;
  $: svg = d && a ? renderDiagramSvg(d, a) : '';

  function printSheet() {
    document.body.classList.add('printing-diagram');
    const cleanup = () => {
      document.body.classList.remove('printing-diagram');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    // 某些环境 afterprint 不触发时兜底
    setTimeout(cleanup, 4000);
  }

  function downloadSvg() {
    if (!svg) return;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = (d?.name || '三层蛋糕').replace(/[\\/:*?"<>|\s]+/g, '_');
    link.href = url;
    link.download = `分层结构图_${safeName}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function downloadJson() {
    if (!d) return;
    const payload = { exportedAt: new Date().toISOString(), design: d, analysis: a };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = (d.name || '三层蛋糕').replace(/[\\/:*?"<>|\s]+/g, '_');
    link.href = url;
    link.download = `蛋糕方案_${safeName}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
</script>

<div id="diagram-overlay" class="diagram-overlay">
  <div class="diagram-toolbar">
    <button on:click={backToStudio}>← 返回三维编辑</button>
    <span class="dt-title">分层结构图 · 组装师交付版</span>
    <span class="hint-text" style="margin:0;">含每层尺寸 / 错位角度 / 柱位坐标 / 底板尺寸 / 校验结论</span>
    <span class="spacer"></span>
    <button on:click={downloadJson} disabled={!d}>下载方案 JSON</button>
    <button on:click={downloadSvg} disabled={!svg}>下载结构图 SVG</button>
    <button class="primary" on:click={printSheet} disabled={!svg}>🖨 打印 / 另存 PDF</button>
  </div>

  <div class="sheet-scroll">
    {#if svg}
      <div class="sheet" id="diagram-print">
        {@html svg}
      </div>
    {:else}
      <div class="diagram-loading">
        {#if $analysisState.phase === 'error'}
          图纸生成失败：{$analysisState.error}<br />
          <button style="margin-top:14px;" on:click={backToStudio}>返回编辑</button>
        {:else}
          正在等待 manifold-3d 完成实体布尔分析…
        {/if}
      </div>
    {/if}
  </div>
</div>
