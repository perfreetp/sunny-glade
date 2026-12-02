import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useOrderStore } from '../store/orderStore';
import { submitOrder } from '../api/endpoints';
import { ApiError } from '../api/types';
import { ErrorBanner, Spinner, StatusBadge, formatTime, money } from '../components/ui';
import type { DiffResponse, VersionDetail } from '../api/types';

const FIELD_LABEL: Record<string, string> = {
  supplier: '供应商', unitPrice: '单价', quantity: '数量', note: '说明', priceDiffReason: '价差理由',
};

function DiffPanel({ orderId }: { orderId: number }) {
  const [diff, setDiff] = useState<DiffResponse | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (open && !diff) useOrderStore.getState().loadDiff(orderId).then(() => setDiff(useOrderStore.getState().diff)); }, [open, diff, orderId]);
  if (!open) return <button className="btn btn-ghost" onClick={() => setOpen(true)}>提交前查看：相对上一版本改了什么</button>;
  return (
    <div className="panel">
      <div className="panel-title">变更对比（基线 V{diff?.baseVersion ?? '…'}）</div>
      {!diff ? <Spinner text="计算差异中…" /> : !(diff.diffs ?? []).length ? (
        <div className="muted">与上一版本相比没有变化。</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>教具</th><th>变更类型</th><th>字段级差异</th></tr></thead>
            <tbody>
              {(diff.diffs ?? []).map((d) => (
                <tr key={d.itemId}>
                  <td style={{ fontWeight: 650 }}>{d.aidName}</td>
                  <td>
                    {d.kind === 'added' && <span className="diff-added">新增明细</span>}
                    {d.kind === 'removed' && <span className="diff-removed">删除明细</span>}
                    {d.kind === 'modified' && <span className="tag">修改</span>}
                  </td>
                  <td>
                    {(d.fields ?? []).map((f) => (
                      <div key={f.field} style={{ fontSize: 12.5, padding: '2px 0' }}>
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
        </div>
      )}
    </div>
  );
}

function VersionsPanel({ orderId }: { orderId: number }) {
  const { versions, loadVersions, loadVersionDetail, versionDetail } = useOrderStore();
  const [open, setOpen] = useState(false);
  useEffect(() => { if (open) { loadVersions(orderId); } }, [open, orderId, loadVersions]);

  return (
    <div className="panel">
      <div className="panel-title">
        不可变版本快照
        <button className="btn btn-ghost btn-sm" onClick={() => setOpen(!open)}>{open ? '收起' : '展开'}</button>
      </div>
      {open && (
        <>
          <div className="table-wrap" style={{ marginBottom: 12 }}>
            <table>
              <thead><tr><th>版本</th><th>状态</th><th>基于</th><th>备注</th><th>提交人</th><th>时间</th><th></th></tr></thead>
              <tbody>
                {versions.map((v) => (
                  <tr key={v.id}>
                    <td className="mono">V{v.version}</td>
                    <td><StatusBadge status={v.status ?? 'draft'} /></td>
                    <td>V{v.base_version}</td>
                    <td>{v.note}</td>
                    <td>{v.creator_name}</td>
                    <td className="muted">{formatTime(Number(v.created_at ?? 0))}</td>
                    <td><button className="btn btn-ghost btn-sm" onClick={() => loadVersionDetail(orderId, Number(v.version))}>查看快照</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {versionDetail && <SnapshotView detail={versionDetail} />}
        </>
      )}
    </div>
  );
}

interface SnapshotData {
  items: Array<{ aid_name: string; supplier_name: string; unit_price: number; quantity: number; note: string }>;
  totalAmount: number;
}

function SnapshotView({ detail }: { detail: VersionDetail }) {
  const snap = (detail.snapshot ?? {}) as unknown as SnapshotData;
  return (
    <div className="panel" style={{ background: 'var(--panel-2)', marginBottom: 0 }}>
      <div className="panel-title">V{detail.version ?? '?'} 冻结快照（{detail.status ?? ''}）</div>
      <table>
        <thead><tr><th>教具</th><th>供应商</th><th>单价</th><th>数量</th><th>说明</th></tr></thead>
        <tbody>
          {(snap.items ?? []).map((i, idx) => (
            <tr key={idx}>
              <td>{i.aid_name}</td><td>{i.supplier_name}</td><td>{money(i.unit_price)}</td><td>{i.quantity}</td><td className="muted">{i.note || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ marginTop: 8, fontWeight: 700 }}>快照合计：{money(snap.totalAmount ?? 0)}</div>
    </div>
  );
}

function AuditTimeline({ orderId }: { orderId: number }) {
  const { audit, loadAudit } = useOrderStore();
  const [open, setOpen] = useState(false);
  useEffect(() => { if (open) loadAudit(orderId); }, [open, orderId, loadAudit]);
  return (
    <div className="panel">
      <div className="panel-title">
        操作留痕（谁在哪一步改了什么）
        <button className="btn btn-ghost btn-sm" onClick={() => setOpen(!open)}>{open ? '收起' : '展开'}</button>
      </div>
      {open && (
        <div className="timeline">
          {audit.map((a) => (
            <div key={a.id} className={`tl-item ${a.action ?? ''}`}>
              <div className="tl-head">
                {a.actor_name} · {a.step} · {a.action}
                {a.field && <> · 字段「{FIELD_LABEL[a.field] ?? a.field}」</>}
                <span className="tl-time">V{a.version} · {formatTime(Number(a.created_at ?? 0))}</span>
              </div>
              {(a.old_value || a.new_value) && (
                <div className="tl-body">
                  {a.old_value && <><span className="diff-old">{a.old_value}</span> → </>}
                  <span className="diff-new">{a.new_value}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function OrderDetailPage() {
  const { id } = useParams();
  const orderId = Number(id);
  const { current, loadDetail } = useOrderStore();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { loadDetail(orderId); }, [orderId, loadDetail]);

  const resubmit = async () => {
    setError('');
    setSubmitting(true);
    try {
      await submitOrder(orderId); // 单飞：连点只会发一次
      await loadDetail(orderId);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : (e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!current) return <Spinner />;
  const editable = current.status === 'draft' || current.status === 'rejected';

  return (
    <div>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h2 className="page-title">{current.title} <StatusBadge status={current.status} /></h2>
          <p className="page-desc mono">{current.code} · V{current.currentVersion} · {current.subject} / {current.grade} / {current.classSize} · 创建人 {current.createdBy}</p>
        </div>
        <div className="row">
          {editable && <Link className="btn btn-ghost" to={`/orders/${orderId}/edit`}>修改工作副本</Link>}
          {editable && (
            <button className="btn btn-primary" disabled={submitting} onClick={resubmit}>
              {submitting ? '提交中…' : current.currentVersion === 0 ? '提交审批' : '重新提交（生成新版本）'}
            </button>
          )}
        </div>
      </div>

      {current.status === 'rejected' && (
        <div className="banner banner-warn">主管驳回原因：{current.rejectReason}。请在原单上修改后重新提交，已驳回的 V{current.currentVersion} 快照不会被覆盖。</div>
      )}
      <ErrorBanner message={error} />

      <div className="panel table-wrap">
        <table>
          <thead>
            <tr><th>教具</th><th>供应商</th><th>预算单价</th><th>报价</th><th>偏离</th><th>数量</th><th>供货周期</th><th>质保</th><th>价差理由</th><th>小计</th></tr>
          </thead>
          <tbody>
            {current.items.map((i) => (
              <tr key={i.id}>
                <td>
                  <div style={{ fontWeight: 650 }}>{i.aid_name}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{i.aid_spec}</div>
                </td>
                <td>{i.supplier_name}</td>
                <td>{money(i.budget_price)}</td>
                <td>{money(i.unit_price)}</td>
                <td>
                  <span className={`tag ${i.overBudget ? 'tag-danger' : ''}`}>{i.budgetRatio >= 0 ? '+' : ''}{i.budgetRatio}%</span>
                  {i.overBudget && <div className="tag tag-warn" style={{ marginTop: 4 }}>超8%需说明</div>}
                </td>
                <td>{i.quantity}</td>
                <td>{i.quotes.find((q) => q.supplier_id === i.supplier_id)?.lead_days ?? '—'} 天</td>
                <td>{i.quotes.find((q) => q.supplier_id === i.supplier_id)?.warranty_years ?? '—'} 年</td>
                <td style={{ maxWidth: 200, fontSize: 12.5 }}>{i.price_diff_reason || '—'}</td>
                <td style={{ fontWeight: 650 }}>{money(i.unit_price * i.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row" style={{ justifyContent: 'flex-end', padding: '12px 4px', gap: 24 }}>
          <span className="muted">预算合计 {money(current.budgetAmount)}</span>
          <span style={{ fontWeight: 750, fontSize: 16 }}>报价合计 {money(current.totalAmount)}</span>
          <span className={current.overBudgetCount ? 'tag tag-danger' : 'tag'}>超预算项 {current.overBudgetCount}</span>
        </div>
      </div>

      {editable && <DiffPanel orderId={orderId} />}
      <VersionsPanel orderId={orderId} />
      <AuditTimeline orderId={orderId} />
    </div>
  );
}
