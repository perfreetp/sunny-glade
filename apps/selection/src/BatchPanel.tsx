import { useState } from 'react';
import { usePortal, usePortalStore } from '../../../packages/shared/src/store';
import { CATEGORY_LABEL } from '../../../packages/shared/src/constants';
import { fmtDateTime, fmtMoney } from '../../../packages/shared/src/format';
import { useToasts, ToastStack } from '../../../packages/shared/src/toast';

export default function BatchPanel() {
  const portal = usePortal();
  const state = usePortalStore();
  const toasts = useToasts();
  const [busyId, setBusyId] = useState<string | null>(null);
  const batch = state.batch;

  async function changeQty(itemId: string, qty: number) {
    if (!batch) return;
    setBusyId(itemId);
    try {
      await portal.api.patch(`/api/batches/${batch.id}/items/${itemId}`, { qty });
      await portal.refreshBatch();
      toasts.success('数量已调整，预算占用已更新');
    } catch (e: any) {
      toasts.error('调整失败', e?.message);
    } finally {
      setBusyId(null);
    }
  }

  async function removeItem(itemId: string) {
    if (!batch) return;
    setBusyId(itemId);
    try {
      await portal.api.del(`/api/batches/${batch.id}/items/${itemId}`);
      await portal.refreshBatch();
      toasts.success('已从批次移出，预算已释放');
    } catch (e: any) {
      toasts.error('移出失败', e?.message);
    } finally {
      setBusyId(null);
    }
  }

  if (!batch) {
    return (
      <aside className="rs-batch-panel">
        <h2>本批次清单</h2>
        <div className="rs-empty">当前学校暂无采购批次</div>
        <ToastStack toasts={toasts.toasts} onDismiss={toasts.dismiss} />
      </aside>
    );
  }

  const pct = batch.budgetTotal > 0 ? Math.min(100, (batch.used / batch.budgetTotal) * 100) : 0;
  const sorted = [...batch.items].sort((a, b) => b.subtotal - a.subtotal);

  return (
    <aside className="rs-batch-panel">
      <div className="rs-bp-head">
        <h2>本批次清单 <em>{batch.itemCount} 行</em></h2>
        <button type="button" className="rs-btn rs-btn-ghost rs-btn-sm" onClick={() => portal.go('/purchase')}>
          去采购单 →
        </button>
      </div>

      <div className="rs-bp-budget">
        <div className="rs-bp-budget-row">
          <span>预算 {fmtMoney(batch.budgetTotal)}</span>
          <span className={batch.remaining < 0 ? 'rs-text-danger' : 'rs-text-ok'}>余额 {fmtMoney(batch.remaining)}</span>
        </div>
        <div className="rs-budget-track"><i style={{ width: `${pct}%` }} className={pct > 90 ? 'danger' : pct > 70 ? 'warn' : ''} /></div>
        <div className="rs-bp-budget-row rs-bp-used">
          <span>已占用 {fmtMoney(batch.used)}（{pct.toFixed(1)}%）</span>
        </div>
      </div>

      <div className="rs-bp-items">
        {sorted.length === 0 && (
          <div className="rs-empty">
            批次还是空的<br />从左侧比价结果中选择供应商与数量，点击「加入批次」
          </div>
        )}
        {sorted.map((it) => (
          <div key={it.id} className="rs-bp-item">
            <div className="rs-bp-item-main">
              <div className="rs-bp-item-title">
                <span className={`rs-cat-dot rs-cat-${it.category}`} />
                {it.productName}
              </div>
              <div className="rs-bp-item-sub">
                <span className={`rs-cat-tag rs-cat-${it.category} rs-tag-mini`}>{CATEGORY_LABEL[it.category]}</span>
                {it.supplierName} · {fmtMoney(it.unitPrice)}/{it.unit}
              </div>
              <div className="rs-bp-item-meta">添加人 {it.addedBy} · {fmtDateTime(it.addedAt)}</div>
            </div>
            <div className="rs-bp-item-right">
              <div className="rs-qty-stepper rs-qty-sm">
                <button type="button" disabled={busyId === it.id || it.qty <= 1} onClick={() => changeQty(it.id, Math.max(1, it.qty - 1))}>−</button>
                <span className="rs-qty-val">{it.qty}</span>
                <button type="button" disabled={busyId === it.id} onClick={() => changeQty(it.id, it.qty + 1)}>+</button>
              </div>
              <div className="rs-bp-subtotal">{fmtMoney(it.subtotal)}</div>
              <button
                type="button" className="rs-remove-btn" disabled={busyId === it.id}
                onClick={() => removeItem(it.id)} title="从批次移出"
              >移除</button>
            </div>
          </div>
        ))}
      </div>

      <ToastStack toasts={toasts.toasts} onDismiss={toasts.dismiss} />
    </aside>
  );
}
