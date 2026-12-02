import { useEffect, useState } from 'react';

/** 通用备注弹窗：用于总务提交 / 装备中心通过（备注可选） */
export function NoteModal({ title, tone, label, placeholder, confirmText, busy, onConfirm, onClose }: {
  title: string;
  tone: 'primary' | 'approve';
  label: string;
  placeholder: string;
  confirmText: string;
  busy?: boolean;
  onConfirm: (note: string) => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState('');
  return (
    <div className="rp-modal-mask" role="dialog" aria-modal="true">
      <div className="rp-modal">
        <div className={`rp-modal-head rp-modal-head-${tone}`}>
          <h3>{title}</h3>
        </div>
        <div className="rp-modal-body">
          <label className="rp-field">
            <span>{label}（选填）</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={placeholder} rows={4} autoFocus />
          </label>
        </div>
        <div className="rp-modal-foot">
          <button type="button" className="rp-btn rp-btn-ghost" onClick={onClose} disabled={busy}>取消</button>
          <button
            type="button"
            className={`rp-btn ${tone === 'approve' ? 'rp-btn-ok' : 'rp-btn-accent'}`}
            disabled={busy}
            onClick={() => onConfirm(note.trim())}
          >{busy ? '处理中…' : confirmText}</button>
        </div>
      </div>
    </div>
  );
}

/** 退回弹窗：原因必填，空原因禁止提交并给出提示 */
export function RejectModal({ busy, onConfirm, onClose }: {
  busy?: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  useEffect(() => { /* focus via autoFocus */ }, []);
  const valid = reason.trim().length >= 4;

  function submit() {
    setTouched(true);
    if (!valid) return;
    onConfirm(reason.trim());
  }

  return (
    <div className="rp-modal-mask" role="dialog" aria-modal="true" aria-label="退回采购单">
      <div className="rp-modal rp-modal-reject">
        <div className="rp-modal-head rp-modal-head-danger">
          <span className="rp-modal-head-icon" aria-hidden>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </span>
          <div>
            <h3>退回采购单</h3>
            <p>退回原因将展示给学校总务处并记入审计日志，<b>必须填写</b></p>
          </div>
        </div>
        <div className="rp-modal-body">
          <label className="rp-field">
            <span>退回原因 <em className="rp-req">*</em></span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              onBlur={() => setTouched(true)}
              placeholder="例如：化学实验台报价缺少省级质检报告与水路安装方案；所选供应商交期无法满足到位时间，请补充资质并重新比价后提交。"
              rows={6}
              autoFocus
            />
          </label>
          {touched && !valid && (
            <div className="rp-form-error" role="alert">请填写至少 4 个字的退回原因，学校才能据此修改。</div>
          )}
          <div className="rp-reject-tips">
            常见退回理由：资质/检测报告缺失 · 规格与标准不符 · 供应商交期不满足 · 预算/数量异常 · 比价不充分
          </div>
        </div>
        <div className="rp-modal-foot">
          <button type="button" className="rp-btn rp-btn-ghost" onClick={onClose} disabled={busy}>取消</button>
          <button type="button" className="rp-btn rp-btn-danger" disabled={busy} onClick={submit}>
            {busy ? '提交中…' : '确认退回并通知学校'}
          </button>
        </div>
      </div>
    </div>
  );
}
