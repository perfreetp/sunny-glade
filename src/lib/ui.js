/**
 * 全局轻量 Toast 通知（与框架无关的 Svelte store）。
 */
import { writable } from 'svelte/store'

export const toasts = writable([])

let seq = 0

/**
 * @param {string} message
 * @param {'info'|'success'|'warn'|'error'} [kind]
 * @param {number} [ttl]
 */
export function pushToast(message, kind = 'info', ttl = 3800) {
  const id = ++seq
  toasts.update((list) => [...list.slice(-4), { id, message, kind }])
  if (ttl > 0) {
    setTimeout(() => {
      toasts.update((list) => list.filter((t) => t.id !== id))
    }, ttl)
  }
  return id
}

export function dismissToast(id) {
  toasts.update((list) => list.filter((t) => t.id !== id))
}

/** 拖拽落点指示：{ id: 节目id, pos: 'before'|'after' } | null（本页签本地 UI 状态） */
export const dropHint = writable(null)
