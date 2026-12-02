import type { OrderStatus } from '../api/types';

const MAP: Record<OrderStatus, { text: string; cls: string }> = {
  draft: { text: '草稿', cls: 'status-draft' },
  pending: { text: '待审批', cls: 'status-pending' },
  approved: { text: '已批准', cls: 'status-approved' },
  rejected: { text: '已驳回', cls: 'status-rejected' },
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const m = MAP[status];
  return <span className={`status-badge ${m.cls}`}>{m.text}</span>;
}

export function Spinner({ text = '加载中…' }: { text?: string }) {
  return <div className="spinner"><span className="spinner-dot" />{text}</div>;
}

export function ErrorBanner({ message }: { message: string }) {
  if (!message) return null;
  return <div className="banner banner-error">{message}</div>;
}

export function money(n: number): string {
  return `¥${n.toFixed(2)}`;
}

export function formatTime(ts: number): string {
  const d = new Date(ts);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
