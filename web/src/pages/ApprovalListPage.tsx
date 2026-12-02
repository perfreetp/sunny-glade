import { Fragment, useEffect, useMemo, useState } from 'react';
import { useOrderStore } from '../store/orderStore';
import { getOrder, approveOrder, rejectOrder } from '../api/endpoints';
import { ApiError } from '../api/types';
import type { OrderDetail } from '../api/types';
import { ErrorBanner, Spinner, StatusBadge, money } from '../components/ui';

export default function ApprovalListPage() {
  const { list, listLoading, loadList } = useOrderStore();
  const [openId, setOpenId] = useState<number | null>(null);
  const [detail, setDetail] = useState<OrderDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const refresh = () => loadList({ status: 'pending' });
  useEffect(() => { refresh(); }, []); // eslint-disable-line

  const pending = useMemo(() => list.filter((o) => o.status === 'pending'), [list]);

  const open = async (id: number) => {
    if (openId === id) { setOpenId(null); return; }
    setOpenId(id);
    setDetail(null);
    setLoadingDetail(true);
    try { setDetail(await getOrder(id)); } finally { setLoadingDetail(false); }
  };

  return (
    <div>
      <h2 className="page-title">审批中心</h2>
      <p className="page-desc">逐条核对三家报价与价差理由；任一明细超预算 8% 以上时，必须填写说明后才能通过（服务端 422 强校验）。</p>

      <div className="panel table-wrap">
        {listLoading ? <Spinner /> : (
          <table>
            <thead><tr><th>单据编号</th><th>标题</th><th>版本</th><th>状态</th><th></th></tr></thead>
            <tbody>
              {pending.map((o) => (
                <Fragment key={o.id}>
                  <tr>
                    <td className="mono">{o.code}</td>
                    <td style={{ fontWeight: 650 }}>{o.title}</td>
                    <td>V{o.currentVersion}</td>
                    <td><StatusBadge status={o.status} /></td>
                    <td><button className="btn btn-primary btn-sm" onClick={() => open(o.id)}>{openId === o.id ? '收起' : '开始审批'}</button></td>
                  </tr>
                  {openId === o.id && (
                    <tr>
                      <td colSpan={5} style={{ background: 'var(--panel-2)' }}>
                        {loadingDetail || !detail ? <Spinner text="加载单据详情…" /> : <ApprovalPanel order={detail} onDone={refresh} />}
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {!pending.length && <tr><td colSpan={5} className="muted">暂无待审批单据</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function ApprovalPanel({ order, onDone }: { order: OrderDetail; onDone: () => void }) {
  const [explanations, setExplanations] = useState<Record<string, string>>({});
  const [rejectReason, setRejectReason] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const missing = order.items.filter((i) => i.overBudget && !String(explanations[i.id] ?? '').trim());

  const approve = async () => {
    setError(''); setInfo(''); setBusy(true);
    try {
      await approveOrder(order.id, { explanations });
      setInfo('审批通过，版本已冻结为 approved。');
      onDone();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'OVER_BUDGET_REASON_REQUIRED') {
        setError(`${e.message}（明细 ID：${e.itemIds?.join(', ')}）`);
      } else {
        setError((e as Error).message);
      }
    } finally { setBusy(false); }
  };

  const reject = async () => {
    setError(''); setInfo('');
    if (!rejectReason.trim()) { setError('驳回必须填写原因'); return; }
    setBusy(true);
    try {
      await rejectOrder(order.id, { reason: rejectReason.trim() });
      setInfo('已驳回，采购员将在原单工作副本上修改后重新提交。');
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <div style={{ padding: 8 }}>
      <ErrorBanner message={error} />
      {info && <div className="banner banner-info">{info}</div>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>教具</th><th>所选供应商</th><th>预算</th><th>报价</th><th>偏离</th><th>供货/质保</th><th>采购员价差理由</th><th>超预算说明（必填项）</th></tr>
          </thead>
          <tbody>
            {order.items.map((i) => (
              <tr key={i.id}>
                <td style={{ fontWeight: 650 }}>{i.aid_name}</td>
                <td>{i.supplier_name}</td>
                <td>{money(i.budget_price)}</td>
                <td>{money(i.unit_price)}</td>
                <td><span className={`tag ${i.overBudget ? 'tag-danger' : ''}`}>{i.budgetRatio >= 0 ? '+' : ''}{i.budgetRatio}%</span></td>
                <td style={{ fontSize: 12.5 }}>
                  {i.quotes.find((q) => q.supplier_id === i.supplier_id)?.lead_days}天 /
                  质保{i.quotes.find((q) => q.supplier_id === i.supplier_id)?.warranty_years}年
                </td>
                <td style={{ fontSize: 12.5, maxWidth: 200 }}>{i.price_diff_reason || '—'}</td>
                <td style={{ minWidth: 220 }}>
                  {i.overBudget ? (
                    <>
                      <textarea
                        placeholder="该项超预算 8%+，请填写说明才能通过"
                        value={explanations[i.id] ?? ''}
                        onChange={(e) => setExplanations({ ...explanations, [i.id]: e.target.value })}
                      />
                      {!String(explanations[i.id] ?? '').trim() && <div className="tag tag-danger">待填写</div>}
                    </>
                  ) : <span className="muted">未超预算，无需填写</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
        <div className="muted" style={{ fontSize: 12.5 }}>
          预算合计 {money(order.budgetAmount)} ｜ 报价合计 {money(order.totalAmount)} ｜ 超预算项 {order.overBudgetCount}
          {missing.length > 0 && <span className="tag tag-danger" style={{ marginLeft: 8 }}>还有 {missing.length} 项说明未填</span>}
        </div>
        <div className="row">
          <input
            style={{ width: 320 }}
            placeholder="驳回原因（驳回时必填）"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
          <button className="btn btn-danger" disabled={busy} onClick={reject}>驳回</button>
          <button className="btn btn-success" disabled={busy || missing.length > 0} onClick={approve}>
            {missing.length > 0 ? `通过（还差${missing.length}项说明）` : '审批通过'}
          </button>
        </div>
      </div>
    </div>
  );
}
