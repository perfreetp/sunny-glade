import { fmtMoney, fmtNum } from '../../../packages/shared/src/format';

export interface InterceptInfo {
  productName: string;
  offerName: string;
  unitPrice: number;
  qty: number;
  cost: number;
  budgetTotal: number;
  remaining: number;
  shortfall: number;
  maxAffordable: number;
  source: 'client' | 'server';
}

/** 超预算当场拦截弹窗：明确展示差额，并给出“按可承受最大数量加入”的出路 */
export default function BudgetModal({ info, onClose, onAddMax, onGoPurchase }: {
  info: InterceptInfo | null;
  onClose: () => void;
  onAddMax: (info: InterceptInfo) => void;
  onGoPurchase: () => void;
}) {
  if (!info) return null;
  return (
    <div className="rs-modal-mask" role="dialog" aria-modal="true" aria-label="预算不足拦截">
      <div className="rs-modal rs-modal-budget">
        <div className="rs-modal-head rs-modal-head-danger">
          <span className="rs-modal-icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v4" /><path d="M12 17h.01" /><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>
          </span>
          <div>
            <h3>超出批次预算，已当场拦截</h3>
            <p>本次加入不会写入批次，也不会占用预算</p>
          </div>
        </div>

        <div className="rs-modal-body">
          <div className="rs-intercept-item">
            <strong>{info.productName}</strong>
            <span>{info.offerName}　× {fmtNum(info.qty)}</span>
          </div>
          <div className="rs-budget-compare">
            <div className="rs-bc-row"><span>本次加入金额</span><strong>{fmtMoney(info.cost)}</strong></div>
            <div className="rs-bc-row"><span>批次预算总额</span><span>{fmtMoney(info.budgetTotal)}</span></div>
            <div className="rs-bc-row"><span>当前预算余额</span><span className="rs-bc-ok">{fmtMoney(info.remaining)}</span></div>
            <div className="rs-bc-row rs-bc-short">
              <span>超出差额</span>
              <strong className="rs-bc-danger">{fmtMoney(info.shortfall)}</strong>
            </div>
          </div>
          <p className="rs-intercept-tip">
            {info.source === 'server' ? '服务端预算校验同样拒绝了本次加入。' : '门户在提交前完成预算校验。'}
            {info.maxAffordable > 0
              ? <>按当前单价，最多还可加入 <b>{fmtNum(info.maxAffordable)}</b> 件（{fmtMoney(info.maxAffordable * info.unitPrice)}）。</>
              : '当前余额已不足以加入 1 件该规格教具，请先调整批次明细或申请追加预算。'}
          </p>
        </div>

        <div className="rs-modal-foot">
          <button type="button" className="rs-btn rs-btn-ghost" onClick={onGoPurchase}>去采购单查看明细</button>
          <button type="button" className="rs-btn rs-btn-ghost" onClick={onClose}>返回调整数量</button>
          {info.maxAffordable > 0 && (
            <button type="button" className="rs-btn rs-btn-danger" onClick={() => onAddMax(info)}>
              按 {fmtNum(info.maxAffordable)} 件加入
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
