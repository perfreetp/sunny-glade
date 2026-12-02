<script>
  import { docTick, presenceStore, selectProgram, smTabUrl } from '../lib/collab.js'
  import * as M from '../lib/model.js'
  import NoteCard from './NoteCard.svelte'

  let tab = 'notes' // 'notes' | 'conflicts'

  $: rev = $docTick
  $: groups = M.selectAnnotationGroups(rev)
  $: conflicts = M.selectConflicts(rev)
  $: peerCount = $presenceStore.length

  function focusProgram(id) {
    selectProgram(id)
    // 等一帧让选中态与滚动容器就绪
    requestAnimationFrame(() => {
      document.getElementById(`block-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  function openSmTab() {
    window.open(smTabUrl(), 'muxu-sm-tab')
  }
</script>

<aside class="panel side-panel" aria-label="批注与冲突面板">
  <div class="panel-tabs">
    <button class="panel-tab" class:active={tab === 'notes'} on:click={() => (tab = 'notes')}>
      批注
      <span class="tab-badge">{groups.active.length + groups.orphan.length}</span>
    </button>
    <button
      class="panel-tab tab-conflicts"
      class:active={tab === 'conflicts'}
      on:click={() => (tab = 'conflicts')}
    >
      冲突标记
      <span class="tab-badge" class:danger={conflicts.length > 0}>{conflicts.length}</span>
    </button>
  </div>

  <div class="panel-body">
    {#if tab === 'notes'}
      {#if groups.orphan.length > 0}
        <section class="orphan-section">
          <h3 class="panel-section-title">
            ⚠ 悬挂批注
            <span class="pst-count">{groups.orphan.length}</span>
          </h3>
          <p style="margin:0;font-size:12px;color:#9f1239;line-height:1.6">
            这些批注所属的节目已被编排组删除。批注不会丢失，集中列在这里；可删除或保留备查。
          </p>
          <div class="notes-list">
            {#each groups.orphan as note (note.id)}
              <div>
                <div class="orphan-origin">🗑 原节目：《{note.originTitle}》（已删除）</div>
                <NoteCard {note} />
              </div>
            {/each}
          </div>
        </section>
      {/if}

      <h3 class="panel-section-title">
        节目批注
        <span style="font-weight:600;text-transform:none;letter-spacing:0">{groups.active.length} 条</span>
      </h3>

      <div class="notes-list">
        {#each groups.active as note (note.id)}
          <NoteCard {note} clickable programTitle={note.programTitle} on:focus={(e) => focusProgram(e.detail)} />
        {:else}
          <div class="panel-empty">
            <div class="pe-ico">💬</div>
            <p>
              还没有批注。<br />
              切到「舞台监督」身份后，可在任意节目块上添加批注；<br />
              点击这里的批注可回跳定位到对应节目。
            </p>
          </div>
        {/each}
      </div>
    {:else}
      <div class="conflict-list">
        {#each conflicts as c (c.id)}
          <div class="conflict-card" on:click={() => focusProgram(c.id)} role="button" tabindex="0"
            on:keydown={(e) => e.key === 'Enter' && focusProgram(c.id)}>
            <h4>⚑ {c.title}</h4>
            <p>{c.note || '（未填写冲突说明）'}</p>
            <div class="cc-meta">
              {#if c.byName}
                <span class="cc-by" style={c.byColor ? `color:${c.byColor}` : ''}>标记人：{c.byName}</span>
              {/if}
              <span>时长 {c.duration} 分钟</span>
              <span style="margin-left:auto;color:var(--editor);font-weight:700">点击定位 →</span>
            </div>
          </div>
        {:else}
          <div class="panel-empty">
            <div class="pe-ico">✅</div>
            <p>当前没有冲突标记。<br />舞台监督可在节目块上标记时间衔接、场地或道具冲突。</p>
          </div>
        {/each}
      </div>
    {/if}
  </div>

  <div class="panel-foot">
    <span class="crdt-tag">Yjs CRDT</span>
    <span>本地 IndexedDB 持久化 · 刷新不丢</span>
    <span class="spacer"></span>
    <button class="link-btn" on:click={openSmTab}>开第二页签</button>
    {#if peerCount > 0}
      <span style="color:var(--ok);font-weight:700">● {peerCount} 个远端页签</span>
    {/if}
  </div>
</aside>
