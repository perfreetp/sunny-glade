import type { Room } from '../../../packages/shared/src/types';
import type { RoomCompliance } from '../../../packages/shared/src/compliance';
import { fmtMm } from '../../../packages/shared/src/format';

interface Props {
  rooms: Room[];
  activeRoomId: string;
  complianceMap: Record<string, RoomCompliance>;
  selectedUid: string | null;
  backLimitMm: number;
  onSelectRoom: (id: string) => void;
  onFocusUid: (uid: string) => void;
}

function Metric({ label, value, ok, warn }: { label: string; value: string; ok?: boolean; warn?: boolean }) {
  return (
    <div className={`rl-metric${ok === false ? ' bad' : ok ? ' good' : ''}${warn ? ' warn' : ''}`}>
      <span className="rl-metric-label">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export default function CompliancePanel({ rooms, activeRoomId, complianceMap, backLimitMm, onSelectRoom, onFocusUid }: Props) {
  const c = complianceMap[activeRoomId];
  const room = rooms.find((r) => r.id === activeRoomId);

  return (
    <aside className="rl-compliance">
      <div className="rl-comp-head">
        <h2>合规核算</h2>
        {c && (
          <span className={`rl-status-pill rl-status-${c.status}`}>
            {c.status === 'compliant' ? '✓ 合规' : c.status === 'warning' ? '⚠ 警告' : '✕ 不合规'}
          </span>
        )}
      </div>

      {c && room && (
        <>
          <div className="rl-metrics-grid">
            <Metric label="容纳数（座位）" value={`${c.seatCount} / ${c.capacity}`} ok={c.seatCount <= c.capacity} />
            <Metric
              label="最窄通道净宽"
              value={c.aisleWidthMm === null ? '无通道' : `${c.aisleWidthMm}mm`}
              ok={c.aisleWidthMm !== null && c.aisleWidthMm >= 600}
            />
            <Metric
              label="前排距黑板 ≥2200mm"
              value={c.frontClearanceMm === null ? '无课桌椅' : `${c.frontClearanceMm}mm`}
              ok={c.frontClearanceMm === null || c.frontClearanceMm >= 2200}
            />
            <Metric
              label={`后排距黑板 ≤${backLimitMm / 1000}m（${room?.kind || '教室'}）`}
              value={c.backDistanceMm === null ? '无课桌椅' : `${c.backDistanceMm}mm`}
              ok={c.backDistanceMm === null || c.backDistanceMm <= backLimitMm}
            />
          </div>

          <div className="rl-violations">
            {c.violations.length === 0 && (
              <div className="rl-comp-ok">
                <span>✓</span> 本间教室各项指标均满足排布要求，可保存布局。
              </div>
            )}
            {c.violations.map((v, i) => (
              <button
                key={`${v.code}-${i}`}
                type="button"
                className={`rl-violation rl-violation-${v.level}`}
                onClick={() => v.uids[0] && onFocusUid(v.uids[0])}
                disabled={!v.uids.length}
                title={v.uids.length ? '点击在平面中高亮该教具' : undefined}
              >
                <div className="rl-v-head">
                  <span className="rl-v-icon">{v.level === 'error' ? '✕' : '⚠'}</span>
                  <strong>{v.title}</strong>
                  {v.shortfall !== undefined && v.shortfall > 0 && (
                    <em className="rl-v-diff">差 {Math.round(v.shortfall)}mm / {v.shortfall > 100 ? `${(v.shortfall / 1000).toFixed(2)}m` : `${v.shortfall}mm`}</em>
                  )}
                </div>
                <p>{v.message}</p>
              </button>
            ))}
          </div>
        </>
      )}

      <div className="rl-room-summary">
        <h3>每间教室核算总览</h3>
        <div className="rl-room-list">
          {rooms.map((r) => {
            const rc = complianceMap[r.id];
            const active = r.id === activeRoomId;
            return (
              <button
                key={r.id}
                type="button"
                className={`rl-room-row${active ? ' active' : ''}${rc?.status === 'violation' ? ' has-error' : rc?.status === 'warning' ? ' has-warn' : ''}`}
                onClick={() => onSelectRoom(r.id)}
              >
                <span className={`rl-room-dot rl-dot-${rc?.status || 'compliant'}`} />
                <span className="rl-room-name">{r.name}</span>
                <span className="rl-room-stats">
                  {rc ? `${rc.seatCount}座 · 通道${rc.aisleWidthMm === null ? '—' : rc.aisleWidthMm + 'mm'}` : '…'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
