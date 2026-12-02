import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePortal, usePortalStore } from '../../../packages/shared/src/store';
import { STATUS_META, CATEGORY_LABEL } from '../../../packages/shared/src/constants';
import type { AuditLog, BatchDetail } from '../../../packages/shared/src/types';
import { ApiError } from '../../../packages/shared/src/api';
import { fmtDateTime, fmtMoney, fmtNum } from '../../../packages/shared/src/format';
import { useToasts, ToastStack } from '../../../packages/shared/src/toast';
import AuditTimeline from './AuditTimeline';
import { NoteModal, RejectModal } from './WorkflowModals';

type ModalKind = null | 'submit' | 'approve' | 'reject';

export default function PurchasePage() {
  const portal = usePortal();
  const state = usePortalStore();
  const toasts = useToasts();
  const batch: BatchDetail | null = state.batch;
  const user = state.user;

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [modal, setModal] = useState<ModalKind>(null);
  const [busy, setBusy] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<string>('');

  const loadLogs = useCallback(async (batchId: string) => {
    setLogsLoading(true);
    try {
      const res = await portal.api.get<{ items: AuditLog[] }>(`/api/batches/${batchId}/logs`);
      setLogs(res.items);
    } catch (e: any) {
      portal.logger.error('审计日志加载失败', String(e?.message || e));
    } finally {
      setLogsLoading(false);
    }
  }, [portal]);

  useEffect(() => {
    if (batch?.id) void loadLogs(batch.id);
    setModal(null);
  }, [batch?.id, loadLogs]);

  // 轻量轮询：审核状态可能由装备中心在另一账号操作
  useEffect(() => {
    if (!batch?.id) return;
    const t = setInterval(async () => {
      try {
        await portal.refreshBatch();
        await loadLogs(batch.id);
        setLastRefresh(new Date().toLocaleTimeString('zh-CN', { hour12: false }));
      } catch { /* ignore poll errors */ }
    }, 15000);
    return () => clearInterval(t);
  }, [batch?.id, portal, loadLogs]);

  const totals = useMemo(() => {
    if (!batch) return { qty: 0, lines: 0 };
    return { qty: batch.items.reduce((s, i) => s + i.qty, 0), lines: batch.items.length };
  }, [batch]);

  const pct = batch && batch.budgetTotal > 0 ? Math.min(100, (batch.used / batch.budgetTotal) * 100) : 0;
  const status = batch ? STATUS_META[batch.status] : null;

  const canSubmit = user?.role === 'school_general' && (batch?.status === 'draft' || batch?.status === 'rejected');
  const canReview = user?.role === 'center_admin' && batch?.status === 'submitted';
  const isSchoolUser = user?.role === 'school_general' || user?.role === 'school_academic';

  async function runAction(kind: Exclude<ModalKind, null>, payload: string) {
    if (!batch) return;
    setBusy(true);
    try {
      const path = kind === 'submit' ? 'submit' : kind === 'approve' ? 'approve' : 'reject';
      const body = kind === 'reject' ? { reason: payload } : { note: payload };
      const updated = await portal.api.post<BatchDetail>(`/api/batches/${batch.id}/${path}`, body);
      await portal.refreshBatch();
      setLogs((prev) => { void loadLogs(batch.id); return prev; });
      setModal(null);
      if (kind === 'submit') toasts.success(batch.status === 'rejected' ? '已按退回意见修改并重新提交' : '采购单已提交至装备中心审核', '操作已记录审计日志');
      if (kind === 'approve') toasts.success('审核通过', '采购单状态已更新，全程操作留痕');
      if (kind === 'reject') toasts.warning('已退回采购单', '退回原因已通知学校并记录');
      portal.logger.info(`采购单流程动作：${path}`, { batchId: batch.id, operator: user?.name });
      // 用返回的最新状态兜底刷新日志
      void updated;
      await loadLogs(batch.id);
    } catch (e: any) {
      const err = e instanceof ApiError ? e : null;
      const msg = err?.message || e?.message || '操作失败';
      toasts.error('操作被拒绝', msg);
      portal.logger.error(`采购单动作失败：${kind}`, { message: msg, code: err?.code });
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    if (!batch) return;
    const head = ['批次', '学校', '教具名称', '品类', '规格', '供应商', '单价(元)', '数量', '单位', '小计(元)', '添加人', '添加时间'];
    const rows = batch.items.map((i) => [
      batch.name, state.schools.find((s) => s.id === batch.schoolId)?.name || '',
      i.productName, CATEGORY_LABEL[i.category], i.spec.replace(/[,\r\n]/g, ' '),
      i.supplierName, i.unitPrice, i.qty, i.unit, i.subtotal, i.addedBy, fmtDateTime(i.addedAt),
    ]);
    const csv = [head, ...rows].map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `采购单_${batch.id}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toasts.success('采购单 CSV 已导出');
  }

  if (!batch) {
    return (
      <div className="rp-page">
        <div className="rp-state-panel">
          <div className="rp-spinner" />
          <p>当前学校暂无采购批次，请在顶部切换学校…</p>
        </div>
        <ToastStack toasts={toasts.toasts} onDismiss={toasts.dismiss} />
      </div>
    );
  }

  return (
    <div className="rp-page">
      {/* 状态横幅 */}
      {batch.status === 'rejected' && (
        <section className="rp-banner rp-banner-reject">
          <div className="rp-banner-icon">✕</div>
          <div className="rp-banner-body">
            <h3>采购单已被装备中心退回{batch.rejectedAt ? `（${fmtDateTime(batch.rejectedAt)}）` : ''}</h3>
            <p className="rp-reason-box">{batch.rejectReason || '（未记录退回原因）'}</p>
            {canSubmit && <p className="rp-banner-action">请总务处按原因在「选型比价」调整明细后，回到本页重新提交。</p>}
          </div>
        </section>
      )}
      {batch.status === 'submitted' && (
        <section className="rp-banner rp-banner-submit">
          <div className="rp-banner-icon">⏳</div>
          <div className="rp-banner-body">
            <h3>采购单已提交，等待区教育装备中心审核</h3>
            <p>提交人 {batch.createdBy} ｜ 提交时间 {fmtDateTime(batch.submittedAt)} {batch.submitNote ? `｜ 备注：${batch.submitNote}` : ''}</p>
          </div>
        </section>
      )}
      {batch.status === 'approved' && (
        <section className="rp-banner rp-banner-approve">
          <div className="rp-banner-icon">✓</div>
          <div className="rp-banner-body">
            <h3>采购单已审核通过{batch.approvedAt ? `（${fmtDateTime(batch.approvedAt)}）` : ''}</h3>
            <p>审核意见：{batch.approveNote || '同意采购'}。可按采购单执行合同与到货安排。</p>
          </div>
        </section>
      )}
      {batch.status === 'draft' && (
        <section className="rp-banner rp-banner-draft">
          <div className="rp-banner-icon">📝</div>
          <div className="rp-banner-body">
            <h3>采购单草稿</h3>
            <p>明细由「选型比价」加入并占用预算；总务确认无误后提交装备中心审核。</p>
          </div>
        </section>
      )}

      {/* 汇总卡片 */}
      <section className="rp-summary-grid">
        <div className="rp-sum-card">
          <span className="rp-sum-label">明细行数</span>
          <strong>{fmtNum(totals.lines)}</strong>
          <small>覆盖 {new Set(batch.items.map((i) => i.category)).size} 个品类</small>
        </div>
        <div className="rp-sum-card">
          <span className="rp-sum-label">教具总数量</span>
          <strong>{fmtNum(totals.qty)}</strong>
          <small>各单位合计</small>
        </div>
        <div className="rp-sum-card">
          <span className="rp-sum-label">预算总额</span>
          <strong>{fmtMoney(batch.budgetTotal)}</strong>
          <small>批次预算上限</small>
        </div>
        <div className="rp-sum-card">
          <span className="rp-sum-label">已占用</span>
          <strong className="rp-sum-used">{fmtMoney(batch.used)}</strong>
          <small>{pct.toFixed(1)}% 预算</small>
        </div>
        <div className="rp-sum-card">
          <span className="rp-sum-label">预算余额</span>
          <strong className={batch.remaining < 0 ? 'rp-sum-over' : 'rp-sum-left'}>{fmtMoney(batch.remaining)}</strong>
          <div className="rp-budget-track"><i style={{ width: `${pct}%` }} className={pct > 90 ? 'danger' : pct > 70 ? 'warn' : ''} /></div>
        </div>
        <div className="rp-sum-card rp-sum-workflow">
          <span className="rp-sum-label">当前状态 / 操作</span>
          <div className="rp-workflow-row">
            {status && <span className={`status-badge ${status.cls}`}><i style={{ background: status.dot }} />{status.label}</span>}
            <button type="button" className="rp-btn rp-btn-ghost rp-btn-sm" onClick={() => void loadLogs(batch.id)}>刷新记录</button>
            <button type="button" className="rp-btn rp-btn-ghost rp-btn-sm" onClick={exportCsv} disabled={!batch.items.length}>导出 CSV</button>
          </div>
          <small className="rp-poll-hint">每 15 秒自动同步审核状态{lastRefresh ? ` · 最近同步 ${lastRefresh}` : ''}</small>
        </div>
      </section>

      {/* 角色化操作条 */}
      <section className="rp-action-bar">
        <div className="rp-action-role">
          当前身份：<b>{user?.name}</b>（{user?.roleLabel}）
          {isSchoolUser && <span className="rp-role-hint">学校端可汇总明细；提交权限仅限总务处</span>}
          {user?.role === 'center_admin' && <span className="rp-role-hint">装备中心审核员可对「待审核」批次通过或退回（退回必填原因）</span>}
        </div>
        <div className="rp-action-buttons">
          {canSubmit && (
            <button type="button" className="rp-btn rp-btn-accent rp-btn-lg" onClick={() => setModal('submit')}>
              {batch.status === 'rejected' ? '修改完成，重新提交审核' : '总务处提交装备中心审核'}
            </button>
          )}
          {canReview && (
            <>
              <button type="button" className="rp-btn rp-btn-ok rp-btn-lg" onClick={() => setModal('approve')}>✓ 审核通过</button>
              <button type="button" className="rp-btn rp-btn-danger rp-btn-lg" onClick={() => setModal('reject')}>✕ 退回（必填原因）</button>
            </>
          )}
          {user?.role === 'school_academic' && batch.status !== 'approved' && (
            <button type="button" className="rp-btn rp-btn-ghost" onClick={() => portal.go('/selection')}>去选型比价调整</button>
          )}
          {user?.role === 'school_general' && batch.status === 'submitted' && (
            <span className="rp-locked-hint">已提交，等待装备中心审核；如需修改请联系审核员退回。</span>
          )}
          {user?.role === 'center_admin' && batch.status !== 'submitted' && (
            <span className="rp-locked-hint">该批次当前为「{status?.label}」状态，无待审核动作。可切换到「区第二实验小学」体验待审核批次。</span>
          )}
        </div>
      </section>

      <div className="rp-content-grid">
        {/* 明细表 */}
        <section className="rp-table-card">
          <div className="rp-table-head">
            <h2>批次采购明细 <em>{batch.items.length} 行</em></h2>
            <div className="rp-table-total">合计 <strong>{fmtMoney(batch.used)}</strong></div>
          </div>
          <div className="rp-table-scroll">
            <table className="rp-table">
              <thead>
                <tr>
                  <th className="col-prod">教具 / 规格</th>
                  <th>品类</th>
                  <th>中标供应商</th>
                  <th className="col-num">单价</th>
                  <th className="col-num">数量</th>
                  <th className="col-num">小计</th>
                  <th>添加人 / 时间</th>
                </tr>
              </thead>
              <tbody>
                {batch.items.map((i) => (
                  <tr key={i.id}>
                    <td className="col-prod">
                      <div className="rp-prod-name">{i.productName}</div>
                      <div className="rp-prod-spec" title={i.spec}>{i.spec}</div>
                    </td>
                    <td><span className={`rp-cat-tag rp-cat-${i.category}`}>{CATEGORY_LABEL[i.category]}</span></td>
                    <td className="rp-supplier">{i.supplierName}<small>{i.offerId}</small></td>
                    <td className="col-num">{fmtMoney(i.unitPrice)}</td>
                    <td className="col-num"><b>{i.qty}</b> {i.unit}</td>
                    <td className="col-num rp-subtotal">{fmtMoney(i.subtotal)}</td>
                    <td className="rp-who">{i.addedBy}<small>{fmtDateTime(i.addedAt)}</small></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={5}>合计（{totals.lines} 行 / {fmtNum(totals.qty)} 件）</td>
                  <td className="col-num rp-subtotal">{fmtMoney(batch.used)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        {/* 审计时间线 */}
        <section className="rp-log-card">
          <div className="rp-table-head">
            <h2>操作审计轨迹 <em>{logs.length} 条</em></h2>
            {logsLoading && <span className="rp-log-loading">加载中…</span>}
          </div>
          <div className="rp-log-scroll">
            <AuditTimeline logs={logs} />
          </div>
        </section>
      </div>

      {modal === 'submit' && (
        <NoteModal
          title={batch.status === 'rejected' ? '重新提交采购单' : '提交采购单至装备中心'}
          tone="primary"
          label="提交说明"
          placeholder="可填写本次采购的背景、到位时间要求等（选填）"
          confirmText="确认提交"
          busy={busy}
          onConfirm={(note) => void runAction('submit', note)}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'approve' && (
        <NoteModal
          title="审核通过采购单"
          tone="approve"
          label="审核意见"
          placeholder="例如：同意采购，按中标供应商合同执行（选填）"
          confirmText="确认通过"
          busy={busy}
          onConfirm={(note) => void runAction('approve', note)}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'reject' && (
        <RejectModal
          busy={busy}
          onConfirm={(reason) => void runAction('reject', reason)}
          onClose={() => setModal(null)}
        />
      )}

      <ToastStack toasts={toasts.toasts} onDismiss={toasts.dismiss} />
    </div>
  );
}
