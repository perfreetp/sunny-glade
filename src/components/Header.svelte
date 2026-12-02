<script>
  import { onMount } from 'svelte'
  import {
    meStore,
    connStore,
    presenceStore,
    docTick,
    setRole,
    updateProfile,
    setOnline,
    smTabUrl,
    COLOR_PALETTE,
    ROLE_EDITOR,
    ROLE_SM
  } from '../lib/collab.js'
  import { eventTitle, venue, setEventTitle } from '../lib/model.js'
  import { pushToast } from '../lib/ui.js'

  $: me = $meStore
  $: conn = $connStore
  $: peers = $presenceStore
  $: rev = $docTick
  $: title = eventTitle(rev)
  $: venueText = venue(rev)

  function onTitleInput(e) {
    setEventTitle(e.currentTarget.value)
  }

  function openSmTab() {
    const w = window.open(smTabUrl(), 'muxu-sm-tab')
    if (!w) {
      pushToast('浏览器拦截了新页签弹窗：请允许弹出窗口，或手动打开本页地址并追加 ?role=sm', 'warn', 6500)
    } else {
      pushToast('已在新页签打开「舞台监督」视角，两个页签会实时协同', 'success', 3600)
    }
  }

  function initial(name) {
    return String(name || '?').trim().slice(0, 1) || '?'
  }

  onMount(() => {
    try {
      const params = new URLSearchParams(location.search)
      if (params.get('role') === 'sm') {
        pushToast('已以「舞台监督」身份进入：可添加批注、标记冲突', 'info', 4600)
      } else if (params.get('role') === 'editor') {
        pushToast('已以「编排组」身份进入：可调整顺序、时长与备注', 'info', 4600)
      }
    } catch {
      /* noop */
    }
  })
</script>

<header class="topbar">
  <div class="brand">
    <div class="brand-mark" aria-hidden="true">
      <svg width="24" height="24" viewBox="0 0 32 32" fill="none">
        <path d="M16 5l7.5 10.5h-4.2L22 20H10l2.7-4.5H8.5z" fill="#f5c96b" />
        <rect x="6" y="23.5" width="20" height="3.2" rx="1.6" fill="#e11d48" />
        <circle cx="16" cy="10.5" r="1.6" fill="#14161f" />
      </svg>
    </div>
    <div class="brand-text">
      <h1>幕序 <span class="en">StageSheet</span></h1>
      <p>同人展舞台节目单 · Svelte + Yjs 协同编排</p>
    </div>
  </div>

  <div class="event-title-wrap">
    <input
      class="event-title-input"
      value={title}
      on:input={onTitleInput}
      aria-label="活动名称"
      placeholder="输入活动 / 展会名称"
    />
    <div class="event-meta">
      <span>📍 {venueText || '未设置场馆'}</span>
      <span>⏱ 舞台可用时长上限 120 分钟</span>
    </div>
  </div>

  <div class="topbar-right">
    <div class="peer-stack" title="当前在线页签（含本页）">
      <span class="peer-avatar me" style={`background:${me.color}`} title={`${me.name}（本页 · ${me.role === 'sm' ? '舞台监督' : '编排组'}）`}>
        {initial(me.name)}
      </span>
      {#each peers as p (p.tab)}
        <span
          class="peer-avatar"
          style={`background:${p.color}`}
          title={`${p.name} · ${p.role === 'sm' ? '舞台监督' : '编排组'}`}
        >
          {initial(p.name)}
        </span>
      {/each}
      <span class="peer-count">{peers.length + 1} 个页签在线</span>
    </div>

    <div class="conn-pill" class:offline={!conn.online}>
      <span class="conn-dot"></span>
      <span>{conn.online ? 'CRDT 实时协同中' : '已断网 · 本机继续编辑'}</span>
      <button
        class="conn-toggle"
        on:click={() => setOnline(!conn.online)}
        title="模拟网络断开 / 恢复，用于验证离线编辑与 CRDT 合并"
      >
        {conn.online ? '模拟断网' : '恢复连接'}
      </button>
    </div>

    <button class="btn-open-tab" on:click={openSmTab} title="打开第二个页签并以舞台监督身份进入">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
        <rect x="3" y="4" width="13" height="13" rx="2" />
        <path d="M8 20h11a2 2 0 0 0 2-2V9" />
      </svg>
      打开舞台监督页签
    </button>
  </div>
</header>

<div class="identity-bar">
  <div class="role-switch" role="tablist" aria-label="切换当前身份">
    <button
      class="role-btn"
      class:active={me.role === ROLE_EDITOR}
      data-role="editor"
      on:click={() => setRole(ROLE_EDITOR)}
      aria-pressed={me.role === ROLE_EDITOR}
    >
      <span class="role-ico" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 6h16M4 12h10M4 18h7" />
        </svg>
      </span>
      编排组
    </button>
    <button
      class="role-btn"
      class:active={me.role === ROLE_SM}
      data-role="sm"
      on:click={() => setRole(ROLE_SM)}
      aria-pressed={me.role === ROLE_SM}
    >
      <span class="role-ico" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 12a9 9 0 0 1 18 0" />
          <rect x="2.5" y="12" width="4.5" height="7" rx="1.6" />
          <rect x="17" y="12" width="4.5" height="7" rx="1.6" />
          <path d="M21.5 19v1a2 2 0 0 1-2 2h-4" />
        </svg>
      </span>
      舞台监督
    </button>
  </div>

  <p class="role-hint">
    {#if me.role === ROLE_EDITOR}
      <b>编排组权限：</b>拖拽 / 按钮调整节目顺序，修改时长与上下场备注，维护演员表、道具需求，增删节目。
    {:else}
      <b>舞台监督权限：</b>只能在具体节目块上添加批注、标记 / 取消冲突；节目顺序与内容只读。
    {/if}
    身份在本页直接切换、无需登录；两个页签可分别扮演不同角色。
  </p>

  <div class="identity-edit">
    <span class="identity-label">我的署名 / 光标色</span>
    <span class="color-dot" style={`width:22px;height:22px;border-radius:50%;background:${me.color};box-shadow:0 0 0 2px #fff,0 0 0 3px var(--border-strong)`}></span>
    <input
      class="name-input"
      value={me.name}
      maxlength="24"
      aria-label="显示名称"
      on:input={(e) => updateProfile({ name: e.currentTarget.value })}
      placeholder="你的名字"
    />
    <span class="swatches" role="radiogroup" aria-label="选择标识颜色">
      {#each COLOR_PALETTE as c}
        <button
          class="swatch"
          class:active={me.color === c}
          style={`background:${c}`}
          aria-label={`颜色 ${c}`}
          aria-checked={me.color === c}
          role="radio"
          on:click={() => updateProfile({ color: c })}
        ></button>
      {/each}
    </span>
  </div>
</div>
