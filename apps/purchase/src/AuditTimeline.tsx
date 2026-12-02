import type { AuditLog } from '../../../packages/shared/src/types';
import { ACTION_META } from '../../../packages/shared/src/constants';
import { fmtDateTime } from '../../../packages/shared/src/format';

const ROLE_LABEL: Record<string, string> = {
  center_admin: '装备中心',
  school_general: '总务处',
  school_academic: '教务处',
  anonymous: '系统',
};

export default function AuditTimeline({ logs }: { logs: AuditLog[] }) {
  const ordered = [...logs].sort((a, b) => b.time.localeCompare(a.time));
  if (!ordered.length) {
    return <div className="rp-timeline-empty">暂无操作记录</div>;
  }
  return (
    <ol className="rp-timeline">
      {ordered.map((log) => {
        const meta = ACTION_META[log.action] || { label: log.action, cls: 'act-default' };
        return (
          <li key={log.id} className={`rp-tl-item rp-tl-${meta.cls}`}>
            <span className="rp-tl-dot" />
            <div className="rp-tl-card">
              <div className="rp-tl-head">
                <span className={`rp-action-badge ${meta.cls}`}>{meta.label}</span>
                <span className="rp-tl-time">{fmtDateTime(log.time)}</span>
              </div>
              <p className="rp-tl-detail">{log.detail}</p>
              {log.reason && (
                <div className="rp-tl-reason">
                  <span>退回原因：</span>{log.reason}
                </div>
              )}
              {log.note && log.action !== 'rejected' && (
                <div className="rp-tl-note">备注：{log.note}</div>
              )}
              <div className="rp-tl-operator">
                操作人：<b>{log.userName}</b>
                <span className="rp-tl-role">{ROLE_LABEL[log.role] || log.role}</span>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
