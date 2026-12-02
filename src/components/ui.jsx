/** 通用 UI 原子组件 */
import { useEffect } from 'react';
import { useApp } from '../store.jsx';

export function Btn({ variant = 'primary', size = 'md', className = '', ...rest }) {
  return <button className={`btn btn-${variant} btn-${size} ${className}`} {...rest} />;
}

export function Spinner({ size = 16 }) {
  return <span className="spinner" style={{ width: size, height: size }} aria-hidden="true" />;
}

const STATUS_META = {
  draft: { text: '草稿', cls: 'st-draft' },
  pending: { text: '待同步', cls: 'st-pending' },
  syncing: { text: '同步中', cls: 'st-syncing' },
  synced: { text: '已同步', cls: 'st-synced' },
  failed: { text: '同步失败', cls: 'st-failed' },
  conflict: { text: '需裁决冲突', cls: 'st-conflict' },
};

export function StatusBadge({ status }) {
  const m = STATUS_META[status] || { text: status, cls: '' };
  return (
    <span className={`status-badge ${m.cls}`}>
      {status === 'syncing' && <Spinner size={11} />}
      {m.text}
    </span>
  );
}

export function SyncStateBadge({ state }) {
  if (state === 'synced') return <span className="status-badge st-synced">已上传</span>;
  if (state === 'failed') return <span className="status-badge st-failed">同步失败</span>;
  return <span className="status-badge st-pending">待上传</span>;
}

export function Modal({ open, title, onClose, children, footer, wide }) {
  useEffect(() => {
    if (!open) return;
    const fn = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true">
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="关闭">✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmModal({ open, title, message, confirmText = '确认', danger, onConfirm, onClose }) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <Btn variant="ghost" onClick={onClose}>取消</Btn>
          <Btn variant={danger ? 'danger' : 'primary'} onClick={() => { onConfirm(); onClose?.(); }}>{confirmText}</Btn>
        </>
      }
    >
      <p className="confirm-msg">{message}</p>
    </Modal>
  );
}

export function EmptyState({ icon = '🌿', title, hint, action }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <div className="empty-title">{title}</div>
      {hint && <div className="empty-hint">{hint}</div>}
      {action}
    </div>
  );
}

export function ProgressBar({ value, max = 100, tone = 'green' }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className={`progress progress-${tone}`}>
      <div className="progress-bar" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Toaster() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.type}`} onClick={() => dismissToast(t.id)}>
          <span className="toast-dot" />
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}

export function FieldError({ error }) {
  if (!error) return null;
  return <div className="field-error">⚠ {error.message}</div>;
}

export function PageHeader({ title, sub, actions, onBack }) {
  return (
    <div className="page-header">
      <div className="page-header-main">
        {onBack && <button className="back-btn" onClick={onBack} aria-label="返回">←</button>}
        <div>
          <h1>{title}</h1>
          {sub && <div className="page-sub">{sub}</div>}
        </div>
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Chip({ children, tone = 'neutral' }) {
  return <span className={`chip chip-${tone}`}>{children}</span>;
}
