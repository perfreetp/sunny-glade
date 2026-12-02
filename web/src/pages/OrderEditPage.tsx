import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useOrderStore } from '../store/orderStore';
import { updateOrderItem, removeOrderItem, getDiff } from '../api/endpoints';
import { ApiError } from '../api/types';
import type { DiffResponse } from '../api/types';
import { ErrorBanner, Spinner, money } from '../components/ui';

const FIELD_LABEL: Record<string, string> = {
  supplier: '供应商', unitPrice: '单价', quantity: '数量', note: '说明', priceDiffReason: '价差理由',
};

export default function OrderEditPage() {
  const { id } = useParams();
  const orderId = Number(id);
  const navigate = useNavigate();
  const { current, loadDetail } = useOrderStore();
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [diff, setDiff] = useState<DiffResponse | null>(null);

  const refresh = async () => {
    await loadDetail(orderId);
    setDiff(await getDiff(orderId));
  };
  useEffect(() => { refresh().catch((e) => setError((e as Error).message)); /* eslint-disable-next-line */ }, [orderId]);

  if (!current) return <Spinner />;
  const editable = current.status === 'draft' || current.status === 'rejected';
  if (!editable) {
    return (
      <div className="panel">
        <div className="banner banner-error">当前状态（{current.status}）的版本已冻结，不可编辑。</div>
        <button className="btn btn-ghost" onClick={() => navigate(`/orders/${orderId}`)}>返回详情</button>
      </div>
    );
  }

  const saveItem = async (itemId: number, patch: Parameters<typeof updateOrderItem>[2]) => {
    setError('');
    setBusyId(itemId);
    try {
      const updated = await updateOrderItem(orderId, itemId, patch); // 单飞保护
      useOrderStore.setState({ current: updated });
      setDiff(await getDiff(orderId));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : (e as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const removeItem = async (itemId: number) => {
    setError('');
    try {
      const updated = await removeOrderItem(orderId, itemId);
      useOrderStore.setState({ current: updated });
      setDiff(await getDiff(orderId));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div>
      <h2 className="page-title">修改工作副本 · {current.code}</h2>
      <p className="page-desc">
        这里的修改只作用于工作副本；主管已审的历史版本快照保持不变，提交后才会冻结出新版本（V{current.currentVersion + 1}）。
      </p>
      {current.status === 'rejected' && <div className="banner banner-warn">驳回原因：{current.rejectReason}</div>}
      <ErrorBanner message={error} />

      <div className="panel table-wrap">
        <table>
          <thead>
            <tr><th>教具</th><th>供应商/报价（三家可选）</th><th>数量</th><th>价差理由</th><th>备注说明</th><th></th></tr>
          </thead>
          <tbody>
            {current.items.map((i) => (
              <tr key={i.id}>
                <td style={{ fontWeight: 650, minWidth: 140 }}>{i.aid_name}</td>
                <td style={{ minWidth: 280 }}>
                  <select
                    value={i.supplier_id}
                    disabled={busyId === i.id}
                    onChange={(e) => saveItem(i.id, { supplierId: Number(e.target.value) })}
                  >
                    {i.quotes.map((q) => (
                      <option key={q.id} value={q.supplier_id}>
                        {q.supplier_name}｜{money(q.unit_price)}｜{q.lead_days}天｜质保{q.warranty_years}年
                      </option>
                    ))}
                  </select>
                  {i.overBudget && <div className="tag tag-danger" style={{ marginTop: 4 }}>超预算 {i.budgetRatio}%，审批须填说明</div>}
                </td>
                <td>
                  <input
                    type="number" min={1} style={{ width: 80 }} defaultValue={i.quantity}
                    disabled={busyId === i.id}
                    onBlur={(e) => {
                      const q = Number(e.target.value);
                      if (q !== i.quantity && q >= 1) saveItem(i.id, { quantity: q });
                    }}
                  />
                </td>
                <td style={{ minWidth: 180 }}>
                  <textarea
                    defaultValue={i.price_diff_reason}
                    disabled={busyId === i.id}
                    onBlur={(e) => saveItem(i.id, { priceDiffReason: e.target.value })}
                  />
                </td>
                <td style={{ minWidth: 160 }}>
                  <textarea
                    defaultValue={i.note}
                    disabled={busyId === i.id}
                    onBlur={(e) => saveItem(i.id, { note: e.target.value })}
                  />
                </td>
                <td><button className="btn btn-ghost btn-sm" onClick={() => removeItem(i.id)}>删除</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <div className="panel-title">提交前确认：相对 V{diff?.baseVersion ?? current.currentVersion} 的全部改动</div>
        {!diff || !(diff.diffs ?? []).length ? <div className="muted">暂未发现改动。</div> : (
          <table>
            <thead><tr><th>教具</th><th>类型</th><th>字段变化（旧 → 新）</th></tr></thead>
            <tbody>
              {(diff.diffs ?? []).map((d) => (
                <tr key={d.itemId}>
                  <td style={{ fontWeight: 650 }}>{d.aidName}</td>
                  <td>
                    {d.kind === 'added' && <span className="diff-added">新增</span>}
                    {d.kind === 'removed' && <span className="diff-removed">删除</span>}
                    {d.kind === 'modified' && <span className="tag">修改</span>}
                  </td>
                  <td>
                    {(d.fields ?? []).map((f) => (
                      <div key={f.field} style={{ fontSize: 12.5 }}>
                        <b>{FIELD_LABEL[f.field ?? ''] ?? f.field}：</b>
                        <span className="diff-old">{String(f.old) || '（空）'}</span>
                        {' → '}
                        <span className="diff-new">{String(f.next) || '（空）'}</span>
                      </div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
          <button className="btn btn-ghost" onClick={() => navigate(`/orders/${orderId}`)}>返回详情</button>
          <button className="btn btn-primary" onClick={() => navigate(`/orders/${orderId}`)}>改完了，去详情页提交</button>
        </div>
      </div>
    </div>
  );
}
