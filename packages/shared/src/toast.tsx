// 轻量 Toast（各远程子系统内部使用，样式类名统一为 .edu-toast-*，由各子系统样式表提供定位）
import { useCallback, useState } from 'react';

export interface ToastItem {
  id: number;
  type: 'success' | 'error' | 'info' | 'warning';
  message: string;
  detail?: string;
}

let toastSeq = 1;

export function useToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: number) => {
    setToasts((ts) => ts.filter((t) => t.id !== id));
  }, []);
  const push = useCallback((type: ToastItem['type'], message: string, detail?: string, ttl = 4200) => {
    const id = toastSeq += 1;
    setToasts((ts) => [...ts.slice(-3), { id, type, message, detail }]);
    if (ttl > 0) window.setTimeout(() => dismiss(id), ttl);
    return id;
  }, [dismiss]);
  return {
    toasts,
    success: (m: string, d?: string) => push('success', m, d),
    error: (m: string, d?: string) => push('error', m, d, 6500),
    info: (m: string, d?: string) => push('info', m, d),
    warning: (m: string, d?: string) => push('warning', m, d, 6500),
    dismiss,
  };
}

export function ToastStack({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: number) => void }) {
  return (
    <div className="edu-toast-stack" role="region" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`edu-toast edu-toast-${t.type}`} onClick={() => onDismiss(t.id)}>
          <span className="edu-toast-icon" aria-hidden>
            {t.type === 'success' ? '✓' : t.type === 'error' ? '!' : t.type === 'warning' ? '⚠' : 'i'}
          </span>
          <div className="edu-toast-body">
            <div className="edu-toast-msg">{t.message}</div>
            {t.detail && <div className="edu-toast-detail">{t.detail}</div>}
          </div>
          <button type="button" className="edu-toast-close" aria-label="关闭" onClick={(e) => { e.stopPropagation(); onDismiss(t.id); }}>×</button>
        </div>
      ))}
    </div>
  );
}
