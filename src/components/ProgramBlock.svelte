<script>
  import { get } from 'svelte/store'
  import {
    meStore,
    docTick,
    selectProgram,
    setLocalDrag,
    setRole,
    ROLE_SM
  } from '../lib/collab.js'
  import { dropHint, pushToast } from '../lib/ui.js'
  import {
    selectAnnotations,
    setProgramTitle,
    setProgramDuration,
    setProgramNote,
    moveStep,
    moveProgramBefore,
    deleteProgram,
    addChild,
    updateChild,
    removeChild,
    addAnnotation,
    setConflict,
    setConflictNote
  } from '../lib/model.js'
  import NoteCard from './NoteCard.svelte'

  /**
   * 单个节目块：标题 / 时长 / 上下场备注 / 演员表 / 道具需求 /
   * 舞台监督批注 / 冲突标记 / 远端光标选中与拖拽态 / 本地拖拽落点。
   */
  export let p
  export let index = 0
  export let count = 0
  export let peers = []
  export let dupCount = 0
  export let overTotal = false
  export let canEdit = true
  export let selected = false
  export let nextId = null

  $: role = $meStore.role
  $: rev = $docTick
  $: blockNotes = selectAnnotations(rev)
    .filter((a) => a.programId === p.id)
    .sort((a, b) => a.createdAt - b.createdAt)

  $: remoteHere = peers.filter((q) => q.sel === p.id)
  $: remoteDrag = peers.find((q) => q.drag === p.id)
  $: hint = $dropHint && $dropHint.id === p.id ? $dropHint : null

  /* ---------------- 删除两步确认 ---------------- */
  let confirmingDelete = false
  let deleteTimer = null
  function askDelete() {
    confirmingDelete = true
    clearTimeout(deleteTimer)
    deleteTimer = setTimeout(() => (confirmingDelete = false), 3200)
  }
  function doDelete() {
    clearTimeout(deleteTimer)
    deleteProgram(p.id)
    confirmingDelete = false
    selectProgram(null)
    pushToast(`节目《${p.title}》已删除；其批注已转为悬挂批注`, 'warn', 4200)
  }

  /* ---------------- 批注草稿 ---------------- */
  let draft = ''
  function submitNote() {
    const id = addAnnotation(p.id, draft)
    if (id) {
      draft = ''
      pushToast('批注已添加，正在同步给所有页签', 'success', 1800)
    }
  }
  function switchToSm() {
    setRole(ROLE_SM)
  }

  /* ---------------- 原生 HTML5 拖拽（提交时走 CRDT move 原语） ---------------- */
  const MIME = 'application/x-muxu-program'

  function onDragStart(e) {
    if (!canEdit) {
      e.preventDefault()
      return
    }
    e.dataTransfer.effectAllowed = 'move'
    try {
      e.dataTransfer.setData(MIME, p.id)
      e.dataTransfer.setData('text/plain', p.id)
    } catch {
      /* 某些浏览器对自定义 MIME 有限制，text/plain 已兜底 */
    }
    setLocalDrag(p.id)
  }

  function onDragEnd() {
    setLocalDrag(null)
    dropHint.set(null)
  }

  function onDragOver(e) {
    if (!canEdit) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    const r = e.currentTarget.getBoundingClientRect()
    const pos = e.clientY < r.top + r.height / 2 ? 'before' : 'after'
    const h = get(dropHint)
    if (!h || h.id !== p.id || h.pos !== pos) dropHint.set({ id: p.id, pos })
  }

  function onDragLeave(e) {
    const rt = e.relatedTarget
    if (!rt || !e.currentTarget.contains(rt)) {
      const h = get(dropHint)
      if (h && h.id === p.id) dropHint.set(null)
    }
  }

  function onDrop(e) {
    e.preventDefault()
    e.stopPropagation()
    const id = e.dataTransfer.getData(MIME) || e.dataTransfer.getData('text/plain')
    const h = get(dropHint)
    let anchor = null
    if (h && h.id === p.id) {
      anchor = h.pos === 'before' ? p.id : nextId
    } else {
      anchor = p.id
    }
    if (id) moveProgramBefore(id, anchor)
    dropHint.set(null)
    setLocalDrag(null)
  }

  function onBlockClick() {
    selectProgram(p.id)
  }
</script>

<!-- svelte-ignore a11y-no-noninteractive-element-interactions a11y-click-events-have-key-events -->
<article
  class="block"
  class:local-selected={selected}
  class:has-conflict={p.conflict}
  class:remote-selected={remoteHere.length > 0}
  class:remote-dragging={!!remoteDrag}
  id={`block-${p.id}`}
  style={`${remoteHere[0] ? `--rs-color:${remoteHere[0].color};` : ''}${
    remoteDrag ? `--rd-color:${remoteDrag.color};` : ''
  }`}
  on:click={onBlockClick}
  on:dragover={onDragOver}
  on:dragleave={onDragLeave}
  on:drop={onDrop}
>
  {#if remoteHere.length > 0}
    <div class="remote-tags">
      {#each remoteHere as r (r.tab)}
        <span class="remote-tag" style={`--rc-color:${r.color}`}>
          <span class="rt-dot"></span>{r.name} 选中
        </span>
      {/each}
    </div>
  {/if}

  {#if hint && hint.pos === 'before'}
    <div class="drop-line before"></div>
  {/if}
  {#if hint && hint.pos === 'after'}
    <div class="drop-line after"></div>
  {/if}

  <!-- ============ 头部：手柄 / 序号 / 标题 / 时长 / 操作 ============ -->
  <div class="block-head">
    <div
      class="drag-handle"
      class:editable={canEdit}
      class:locked={!canEdit}
      role="button"
      tabindex="-1"
      draggable={canEdit ? 'true' : 'false'}
      title={canEdit ? '拖动调整节目顺序（也可用 ↑↓）' : '仅编排组可调整顺序'}
      aria-label="拖拽排序手柄，也可使用上移下移按钮"
      on:dragstart={onDragStart}
      on:dragend={onDragEnd}
    >
      <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <circle cx="5" cy="3" r="1.5" /><circle cx="11" cy="3" r="1.5" />
        <circle cx="5" cy="8" r="1.5" /><circle cx="11" cy="8" r="1.5" />
        <circle cx="5" cy="13" r="1.5" /><circle cx="11" cy="13" r="1.5" />
      </svg>
    </div>

    <div class="block-index">{String(index + 1).padStart(2, '0')}</div>

    <div class="title-cell">
      <input
        class="title-input"
        class:dup={dupCount > 1}
        value={p.title}
        disabled={!canEdit}
        maxlength="80"
        placeholder="输入节目名称"
        aria-label="节目名称"
        on:input={(e) => setProgramTitle(p.id, e.currentTarget.value)}
      />
      {#if dupCount > 1}
        <div class="dup-hint" title="重名不阻止保存，仅提示；两个节目各自独立编排">
          ⚠ 与另 {dupCount - 1} 个节目同名（允许重名，已分别保留）
        </div>
      {/if}
    </div>

    <div class="head-right">
      <span class="duration-field" class:over={overTotal}>
        <input
          class="duration-input"
          type="number"
          min="0"
          max="600"
          step="1"
          value={p.duration}
          disabled={!canEdit}
          aria-label={`《${p.title}》时长（分钟）`}
          on:input={(e) => setProgramDuration(p.id, e.currentTarget.value)}
        />
        <span class="duration-unit">分钟</span>
      </span>

      {#if p.conflict}
        <span class="conflict-chip" title="舞台监督标记的冲突">⚑ 冲突</span>
      {/if}

      {#if canEdit}
        <button
          class="icon-btn"
          title="上移"
          aria-label="上移节目"
          disabled={index === 0}
          on:click|stopPropagation={() => moveStep(p.id, -1)}
        >↑</button>
        <button
          class="icon-btn"
          title="下移"
          aria-label="下移节目"
          disabled={index === count - 1}
          on:click|stopPropagation={() => moveStep(p.id, 1)}
        >↓</button>

        {#if confirmingDelete}
          <button class="btn-delete-confirm" on:click|stopPropagation={doDelete}>确认删除</button>
          <button class="btn-cancel-" on:click|stopPropagation={() => (confirmingDelete = false)}>取消</button>
        {:else}
          <button
            class="icon-btn danger"
            title="删除节目（其批注将转为悬挂并集中列出）"
            aria-label="删除节目"
            on:click|stopPropagation={askDelete}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
              <path d="M10 11v6M14 11v6" />
            </svg>
          </button>
        {/if}
      {/if}
    </div>
  </div>

  <!-- ============ 上下场备注 ============ -->
  <div class="notes-grid">
    <div class="note-field">
      <label for={`entrance-${p.id}`}>
        <span class="tag-ico">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
        </span>
        上场备注（候场 / 话筒 / 走位）
      </label>
      <textarea
        id={`entrance-${p.id}`}
        rows="2"
        value={p.entrance}
        disabled={!canEdit}
        placeholder="例如：提前 10 分钟侧台候场，无线麦 ×2…"
        on:input={(e) => setProgramNote(p.id, 'entrance', e.currentTarget.value)}
      ></textarea>
    </div>
    <div class="note-field">
      <label for={`exit-${p.id}`}>
        <span class="tag-ico">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>
        </span>
        下场备注（撤场 / 交接 / 清场）
      </label>
      <textarea
        id={`exit-${p.id}`}
        rows="2"
        value={p.exit}
        disabled={!canEdit}
        placeholder="例如：从左场撤乐器，2 分钟内清场…"
        on:input={(e) => setProgramNote(p.id, 'exit', e.currentTarget.value)}
      ></textarea>
    </div>
  </div>

  <!-- ============ 层级：演员表 + 道具需求 ============ -->
  <div class="subsections">
    <details class="sub-details" open={index < 2}>
      <summary>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        演员表
        <span class="sub-count">{p.cast.length}</span>
      </summary>
      <div class="sub-body">
        {#each p.cast as c (c.id)}
          <div class="child-row cast">
            <input
              class="child-input"
              value={c.name}
              disabled={!canEdit}
              placeholder="演员 / 社团名"
              aria-label="演员姓名"
              on:input={(e) => updateChild(p.id, 'cast', c.id, 'name', e.currentTarget.value)}
            />
            <input
              class="child-input"
              value={c.role}
              disabled={!canEdit}
              placeholder="角色 / 分工"
              aria-label="角色分工"
              on:input={(e) => updateChild(p.id, 'cast', c.id, 'role', e.currentTarget.value)}
            />
            <button
              class="child-del"
              title="移除该演员"
              aria-label="移除演员"
              disabled={!canEdit}
              on:click|stopPropagation={() => removeChild(p.id, 'cast', c.id)}
            >×</button>
          </div>
        {/each}
        <button class="add-child-btn" disabled={!canEdit} on:click|stopPropagation={() => addChild(p.id, 'cast')}>
          ＋ 添加演员
        </button>
      </div>
    </details>

    <details class="sub-details" open={index < 2}>
      <summary>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/></svg>
        道具需求
        <span class="sub-count">{p.props.length}</span>
      </summary>
      <div class="sub-body">
        {#each p.props as pr (pr.id)}
          <div class="child-row props">
            <input
              class="child-input"
              value={pr.name}
              disabled={!canEdit}
              placeholder="道具名称"
              aria-label="道具名称"
              on:input={(e) => updateChild(p.id, 'props', pr.id, 'name', e.currentTarget.value)}
            />
            <input
              class="child-input child-qty"
              type="number"
              min="0"
              max="999"
              value={pr.qty}
              disabled={!canEdit}
              aria-label="数量"
              on:input={(e) => updateChild(p.id, 'props', pr.id, 'qty', e.currentTarget.value)}
            />
            <input
              class="child-input"
              value={pr.note}
              disabled={!canEdit}
              placeholder="备注（规格 / 自带）"
              aria-label="道具备注"
              on:input={(e) => updateChild(p.id, 'props', pr.id, 'note', e.currentTarget.value)}
            />
            <button
              class="child-del"
              title="移除该道具"
              aria-label="移除道具"
              disabled={!canEdit}
              on:click|stopPropagation={() => removeChild(p.id, 'props', pr.id)}
            >×</button>
          </div>
        {/each}
        <button class="add-child-btn" disabled={!canEdit} on:click|stopPropagation={() => addChild(p.id, 'props')}>
          ＋ 添加道具
        </button>
      </div>
    </details>
  </div>

  <!-- ============ 冲突标记（舞台监督） ============ -->
  {#if role === 'sm'}
    <div class="conflict-bar">
      <button
        class="conflict-toggle"
        class:on={p.conflict}
        on:click={() => setConflict(p.id, !p.conflict, p.conflictNote)}
      >
        {p.conflict ? '✕ 取消冲突标记' : '⚑ 标记冲突'}
      </button>
      {#if p.conflict}
        <input
          class="conflict-note-input"
          value={p.conflictNote}
          maxlength="500"
          placeholder="冲突说明：时间衔接 / 场地 / 道具 / 音响串音…"
          aria-label="冲突说明"
          on:input={(e) => setConflictNote(p.id, e.currentTarget.value)}
        />
      {/if}
    </div>
  {:else if p.conflict}
    <div class="conflict-readonly">
      <span aria-hidden="true">⚑</span>
      <div>
        <b>冲突标记</b>{#if p.conflictByName} · <span class="cr-by">{p.conflictByName}</span>{/if}：
        {p.conflictNote || '（未填写说明）'}
      </div>
    </div>
  {/if}

  <!-- ============ 舞台监督批注（挂在本节目块上） ============ -->
  <div class="block-notes">
    <div class="block-notes-head">
      <span>舞台监督批注</span>
      <span class="count-pill" style="background:var(--sm-soft);color:var(--sm)">{blockNotes.length}</span>
    </div>

    {#each blockNotes as note (note.id)}
      <NoteCard {note} />
    {:else}
      <div style="font-size:12px;color:var(--ink-3);padding:2px 2px 4px">
        暂无批注。舞台监督可针对这个节目记录换场、道具或安全事项。
      </div>
    {/each}

    {#if role === 'sm'}
      <form class="note-composer" on:submit|preventDefault={submitNote}>
        <textarea
          rows="2"
          bind:value={draft}
          maxlength="1000"
          placeholder={`写一条针对《${p.title}》的批注…（Ctrl/⌘+Enter 发送）`}
          on:keydown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') submitNote()
          }}
        ></textarea>
        <div class="composer-row">
          <span class="composer-hint">批注随 CRDT 实时同步；节目被删除后会转为悬挂批注</span>
          <button class="btn-add-note" type="submit" disabled={!draft.trim()}>＋ 添加批注</button>
        </div>
      </form>
    {:else}
      <div class="composer-locked">
        <span>🔒 编排组身份仅可查看批注；</span>
        <button type="button" on:click|stopPropagation={switchToSm}>切换到舞台监督身份</button>
      </div>
    {/if}
  </div>
</article>
