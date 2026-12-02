import { useRef, useState } from 'react';
import type { PlacedInstance, Room } from '../../../packages/shared/src/types';
import { toRect, type FootprintLike, type RoomCompliance } from '../../../packages/shared/src/compliance';
import { clamp } from '../../../packages/shared/src/format';

export interface PaletteDropPayload {
  batchItemId?: string;
  productId: string;
}

interface Props {
  room: Room;
  instances: PlacedInstance[];
  compliance?: RoomCompliance;
  footprintOf: (productId: string) => FootprintLike | undefined;
  selectedUid: string | null;
  onSelect: (uid: string | null) => void;
  onDropPalette: (p: PaletteDropPayload, x: number, y: number) => void;
  onMove: (uid: string, x: number, y: number) => void;
}

const GRID_MM = 500;
const SNAP_MM = 50;
const CAT_COLOR: Record<string, string> = {
  'desk-chair': '#2563eb',
  'lab-table': '#0d9488',
  podium: '#d97706',
  locker: '#7c3aed',
};
/** 平面内只显示品类短名，完整名称通过 SVG <title> 悬停与右侧面板查看，避免小尺寸教具标签重叠 */
const CAT_SHORT: Record<string, string> = {
  'desk-chair': '课桌椅',
  'lab-table': '实验台',
  podium: '讲台',
  locker: '储物柜',
};

function snap(v: number): number {
  return Math.round(v / SNAP_MM) * SNAP_MM;
}

export default function FloorPlan({ room, instances, compliance, footprintOf, selectedUid, onSelect, onDropPalette, onMove }: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ uid: string; pointerId: number; startXMm: number; startYMm: number; origX: number; origY: number } | null>(null);
  const [draggingUid, setDraggingUid] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const flagged = new Set(compliance?.flaggedUids || []);
  const W = room.widthMm;
  const D = room.depthMm;

  function mmFromClient(clientX: number, clientY: number) {
    const svg = svgRef.current!;
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * D,
    };
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    const raw = e.dataTransfer.getData('application/x-rlay-item');
    if (!raw) return;
    let payload: PaletteDropPayload;
    try { payload = JSON.parse(raw); } catch { return; }
    const m = mmFromClient(e.clientX, e.clientY);
    const fp = footprintOf(payload.productId);
    const w = fp?.w ?? 600;
    const d = fp?.d ?? 450;
    const x = snap(clamp(m.x - w / 2, 0, Math.max(0, W - w)));
    const y = snap(clamp(m.y - d / 2, 0, Math.max(0, D - d)));
    onDropPalette(payload, x, y);
  }

  function onInstancePointerDown(e: React.PointerEvent<SVGGElement>, inst: PlacedInstance) {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelect(inst.uid);
    const m = mmFromClient(e.clientX, e.clientY);
    dragRef.current = { uid: inst.uid, pointerId: e.pointerId, startXMm: m.x, startYMm: m.y, origX: inst.x, origY: inst.y };
    setDraggingUid(inst.uid);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* noop */ }
  }

  function onInstancePointerMove(e: React.PointerEvent<SVGGElement>) {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const m = mmFromClient(e.clientX, e.clientY);
    const rect = instances.find((i) => i.uid === d.uid);
    const fp = rect ? footprintOf(rect.productId) : undefined;
    const w = rect?.rotated ? (fp?.d ?? 450) : (fp?.w ?? 600);
    const h = rect?.rotated ? (fp?.w ?? 600) : (fp?.d ?? 450);
    const nx = snap(clamp(d.origX + (m.x - d.startXMm), 0, Math.max(0, W - w)));
    const ny = snap(clamp(d.origY + (m.y - d.startYMm), 0, Math.max(0, D - h)));
    onMove(d.uid, nx, ny);
  }

  function endDrag(e: React.PointerEvent<SVGGElement>) {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
      setDraggingUid(null);
      try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* noop */ }
    }
  }

  const vLines: number[] = [];
  for (let x = GRID_MM; x < W; x += GRID_MM) vLines.push(x);
  const hLines: number[] = [];
  for (let y = GRID_MM; y < D; y += GRID_MM) hLines.push(y);

  return (
    <div className={`rl-plan-wrap${dragOver ? ' drag-over' : ''}`}>
      <svg
        ref={svgRef}
        className="rl-plan-svg"
        viewBox={`0 0 ${W} ${D}`}
        preserveAspectRatio="xMidYMid meet"
        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onPointerDown={() => onSelect(null)}
        role="img"
        aria-label={`${room.name}平面布置图，单位毫米`}
      >
        <defs>
          <pattern id="rl-grid" width={GRID_MM} height={GRID_MM} patternUnits="userSpaceOnUse">
            <path d={`M ${GRID_MM} 0 L 0 0 0 ${GRID_MM}`} fill="none" stroke="#e6ebf2" strokeWidth={6} />
          </pattern>
        </defs>

        {/* 房间地面 */}
        <rect x={0} y={0} width={W} height={D} fill="#fbfcfe" />
        <rect x={0} y={0} width={W} height={D} fill="url(#rl-grid)" />

        {/* 门区净空 */}
        {room.doors.map((door) => {
          const z = door.wall === 'bottom'
            ? { x: door.x, y: door.y, w: door.w, h: D - door.y }
            : door.wall === 'top'
              ? { x: door.x, y: 0, w: door.w, h: door.y }
              : { x: 0, y: door.y, w: door.y, h: door.w };
          return (
            <g key={door.id}>
              <rect x={z.x} y={z.y} width={z.w} height={z.h} fill="rgba(22,163,74,.10)" stroke="#16a34a" strokeWidth={10} strokeDasharray="60 40" />
              <text x={z.x + z.w / 2} y={z.y + z.h / 2 + 70} textAnchor="middle" fontSize={190} fill="#15803d" fontWeight={700}>门区</text>
            </g>
          );
        })}

        {/* 黑板（上墙） */}
        <g>
          <rect x={W / 2 - 1800} y={70} width={3600} height={150} rx={24} fill="#1e293b" />
          <text x={W / 2} y={185} textAnchor="middle" fontSize={170} fill="#e2e8f0" fontWeight={700}>黑 板</text>
        </g>

        {/* 墙体 */}
        <rect x={0} y={0} width={W} height={D} fill="none" stroke="#334155" strokeWidth={60} />

        {/* 已摆放教具 */}
        {instances.map((inst) => {
          const r = toRect(inst, footprintOf(inst.productId));
          const color = CAT_COLOR[r.category] || '#475569';
          const isFlagged = flagged.has(inst.uid);
          const isSelected = selectedUid === inst.uid;
          const isDragging = draggingUid === inst.uid;
          const label = CAT_SHORT[r.category] || r.label.slice(0, 4);
          const fsName = Math.round(Math.min(190, Math.max(118, (r.w / Math.max(3, label.length)) * 0.92)));
          const fsSeat = Math.round(Math.min(150, Math.max(100, r.w / 6.5)));
          const cy = r.y + r.d / 2;
          return (
            <g
              key={inst.uid}
              className={`rl-inst${isFlagged ? ' rl-inst-flagged' : ''}${isSelected ? ' rl-inst-selected' : ''}${isDragging ? ' rl-inst-dragging' : ''}`}
              onPointerDown={(e) => onInstancePointerDown(e, inst)}
              onPointerMove={onInstancePointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
            >
              <title>{r.label}{r.seats > 0 ? `（${r.seats}座）` : ''}</title>
              <rect
                x={r.x} y={r.y} width={r.w} height={r.d} rx={18}
                fill={isFlagged ? 'rgba(220,38,38,.20)' : color + '2e'}
                stroke={isFlagged ? '#dc2626' : isSelected ? 'var(--edu-accent)' : color}
                strokeWidth={isFlagged ? 26 : isSelected ? 22 : 12}
                className={isFlagged ? 'rl-flag-stroke' : undefined}
              />
              <text
                x={r.x + r.w / 2}
                y={cy + (r.seats > 0 ? -95 : 0)}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={fsName}
                fontWeight={800}
                fill={isFlagged ? '#b91c1c' : '#0f172a'}
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                {label}
              </text>
              {r.seats > 0 && (
                <text
                  x={r.x + r.w / 2}
                  y={cy + 150}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={fsSeat}
                  fontWeight={700}
                  fill={isFlagged ? '#b91c1c' : '#475569'}
                  style={{ pointerEvents: 'none', userSelect: 'none' }}
                >
                  {r.seats} 座
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
