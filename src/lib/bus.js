/** 极简事件总线：同步引擎 ↔ React UI 解耦 */
const listeners = new Set();

export const bus = {
  on(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  emit(event, payload) {
    for (const fn of listeners) {
      try {
        fn(event, payload);
      } catch (e) {
        console.error('bus listener error', e);
      }
    }
  },
};

export const EVT = {
  LOG: 'log',
  SYNC_STATE: 'sync-state',
  DATA_CHANGED: 'data-changed',
  PHOTO_PROGRESS: 'photo-progress',
  CONFLICT: 'conflict',
  TOAST: 'toast',
};

export function toast(message, type = 'info') {
  bus.emit(EVT.TOAST, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, message, type });
}
