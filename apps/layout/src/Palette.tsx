import type { BatchItem } from '../../../packages/shared/src/types';
import { CATEGORY_LABEL } from '../../../packages/shared/src/constants';
import type { PaletteDropPayload } from './FloorPlan';

interface Props {
  items: BatchItem[];
  placedCount: Record<string, number>;
  onQuickAdd: (item: BatchItem) => void;
}

const CAT_COLOR: Record<string, string> = {
  'desk-chair': '#2563eb',
  'lab-table': '#0d9488',
  podium: '#d97706',
  locker: '#7c3aed',
};

export default function Palette({ items, placedCount, onQuickAdd }: Props) {
  return (
    <aside className="rl-palette">
      <div className="rl-palette-head">
        <h2>已选教具</h2>
        <span className="rl-palette-hint">拖到平面 / 点 + 放置</span>
      </div>
      <div className="rl-palette-list">
        {items.length === 0 && (
          <div className="rl-palette-empty">
            本批次还没有已选教具。<br />请先到「选型比价」加入批次。
          </div>
        )}
        {items.map((it) => {
          const placed = placedCount[it.id] || 0;
          const remain = it.qty - placed;
          const exhausted = remain <= 0;
          const color = CAT_COLOR[it.category] || '#475569';
          const payload: PaletteDropPayload = { batchItemId: it.id, productId: it.productId };
          return (
            <div
              key={it.id}
              className={`rl-pal-item${exhausted ? ' exhausted' : ''}`}
              draggable={!exhausted}
              onDragStart={(e) => {
                e.dataTransfer.setData('application/x-rlay-item', JSON.stringify(payload));
                e.dataTransfer.effectAllowed = 'copy';
              }}
              title={exhausted ? '该明细数量已全部摆放' : '拖拽到教室平面'}
            >
              <span className="rl-pal-swatch" style={{ background: color }} />
              <div className="rl-pal-main">
                <div className="rl-pal-name">{it.productName}</div>
                <div className="rl-pal-sub">
                  {CATEGORY_LABEL[it.category]} · {it.footprint.w}×{it.footprint.d}mm
                </div>
                <div className="rl-pal-count">
                  批次 {it.qty} {it.unit} · 已摆 {placed} · 可摆 <b className={exhausted ? 'rl-text-danger' : ''}>{Math.max(0, remain)}</b>
                </div>
              </div>
              <button
                type="button"
                className="rl-pal-add"
                disabled={exhausted}
                onClick={() => onQuickAdd(it)}
                aria-label={`添加 ${it.productName} 到当前教室`}
                title="点击放置到当前教室"
              >+</button>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
