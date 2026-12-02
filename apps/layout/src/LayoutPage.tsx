import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePortal, usePortalStore } from '../../../packages/shared/src/store';
import type { BatchItem, LayoutDoc, PlacedInstance, Product, Room } from '../../../packages/shared/src/types';
import { evaluateAll, type FootprintLike } from '../../../packages/shared/src/compliance';
import { clamp, fmtTime, uid } from '../../../packages/shared/src/format';
import { useToasts, ToastStack } from '../../../packages/shared/src/toast';
import FloorPlan, { type PaletteDropPayload } from './FloorPlan';
import Palette from './Palette';
import CompliancePanel from './CompliancePanel';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export default function LayoutPage() {
  const portal = usePortal();
  const storeState = usePortalStore();
  const toasts = useToasts();
  const school = storeState.schools.find((s) => s.id === storeState.schoolId);
  const batch = storeState.batch;

  const [rooms, setRooms] = useState<Room[]>([]);
  const [catalog, setCatalog] = useState<Map<string, Product>>(new Map());
  const [layouts, setLayouts] = useState<Record<string, PlacedInstance[]>>({});
  const [activeRoomId, setActiveRoomId] = useState('');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const skipAutosave = useRef(true);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const batchItems: BatchItem[] = batch?.items || [];

  // 产品占地查询：目录优先，批次明细兜底
  const footprintOf = useCallback((productId: string): FootprintLike | undefined => {
    const p = catalog.get(productId);
    if (p) return { ...p.footprint, category: p.category, name: p.name };
    const bi = batchItems.find((i) => i.productId === productId);
    if (bi) return { ...bi.footprint, category: bi.category, name: bi.productName };
    return undefined;
  }, [catalog, batchItems]);

  // 加载房间平面元数据 + 已保存布局 + 目录
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError('');
    skipAutosave.current = true;
    (async () => {
      try {
        const [roomList, doc, catRes] = await Promise.all([
          portal.api.get<Room[]>('/api/rooms', { schoolId: storeState.schoolId }),
          batch ? portal.api.get<LayoutDoc>(`/api/layouts/${batch.id}`).catch(() => null) : Promise.resolve(null),
          portal.api.get<{ items: Product[] }>('/api/catalog'),
        ]);
        if (!alive) return;
        setRooms(roomList);
        setCatalog(new Map(catRes.items.map((p) => [p.id, p])));
        const map: Record<string, PlacedInstance[]> = {};
        for (const r of roomList) {
          const saved = doc?.rooms?.find((x) => x.roomId === r.id)?.instances || [];
          map[r.id] = saved.map((i) => ({ ...i }));
        }
        // 兼容布局里存在但房间列表没有的教室
        for (const rl of doc?.rooms || []) {
          if (!map[rl.roomId]) map[rl.roomId] = rl.instances.map((i) => ({ ...i }));
        }
        setLayouts(map);
        setActiveRoomId((cur) => (roomList.some((r) => r.id === cur) ? cur : roomList[0]?.id || ''));
        setSelectedUid(null);
        setSavedAt(doc?.updatedAt || null);
      } catch (e: any) {
        if (alive) setLoadError(e?.message || '布局数据加载失败');
        portal.logger.error('教室布局加载失败', String(e?.message || e));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeState.schoolId, batch?.id]);

  // 合规核算
  const complianceMap = useMemo(
    () => evaluateAll(rooms, layouts, footprintOf, school || null),
    [rooms, layouts, footprintOf, school],
  );

  // 每个批次明细已摆放数量
  const placedCount = useMemo(() => {
    const m: Record<string, number> = {};
    Object.values(layouts).forEach((list) => list.forEach((i) => {
      if (i.batchItemId) m[i.batchItemId] = (m[i.batchItemId] || 0) + 1;
    }));
    return m;
  }, [layouts]);

  const activeRoom = rooms.find((r) => r.id === activeRoomId);
  const activeInstances = layouts[activeRoomId] || [];
  const activeCompliance = complianceMap[activeRoomId];
  const selectedInst = activeInstances.find((i) => i.uid === selectedUid) || null;
  const selectedName = selectedInst ? footprintOf(selectedInst.productId)?.name || '已选教具' : '';

  // 自动保存（布局变更后防抖 1.5s）
  useEffect(() => {
    if (loading || !batch || !activeRoomId) return;
    if (skipAutosave.current) { skipAutosave.current = false; return; }
    setSaveState('idle');
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { void save(true); }, 1500);
    return () => { if (saveTimer.current) clearTimeout(saveTimer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layouts]);

  const save = useCallback(async (silent = false) => {
    if (!batch) return;
    setSaveState('saving');
    try {
      await portal.api.put(`/api/layouts/${batch.id}`, {
        rooms: rooms.map((r) => ({ roomId: r.id, instances: layouts[r.id] || [] })),
      });
      setSaveState('saved');
      setSavedAt(new Date().toISOString());
      if (!silent) toasts.success('教室布局已保存', '合规核算结果已随布局一并留存（审计日志记录操作人与时间）');
    } catch (e: any) {
      setSaveState('error');
      toasts.error('布局保存失败', e?.message);
      portal.logger.error('布局保存失败', String(e?.message || e));
    }
  }, [batch, portal, rooms, layouts, toasts]);

  const mutateRoom = useCallback((roomId: string, fn: (list: PlacedInstance[]) => PlacedInstance[]) => {
    setLayouts((prev) => ({ ...prev, [roomId]: fn(prev[roomId] || []) }));
  }, []);

  const addInstance = useCallback((payload: PaletteDropPayload, x: number, y: number) => {
    if (!activeRoomId) return;
    const inst: PlacedInstance = { uid: uid('li'), batchItemId: payload.batchItemId, productId: payload.productId, x: Math.round(x), y: Math.round(y) };
    mutateRoom(activeRoomId, (list) => [...list, inst]);
    setSelectedUid(inst.uid);
  }, [activeRoomId, mutateRoom]);

  const quickAdd = useCallback((item: BatchItem) => {
    if (!activeRoom) return;
    const placed = placedCount[item.id] || 0;
    if (placed >= item.qty) { toasts.warning('该教具数量已全部摆放'); return; }
    const fp = footprintOf(item.productId);
    const w = fp?.w ?? 600;
    const d = fp?.d ?? 450;
    //  cascading 位置，避免完全重叠
    const n = activeInstances.length;
    const x = clamp(300 + (n % 6) * 120, 0, Math.max(0, activeRoom.widthMm - w));
    const y = clamp(1400 + (n % 5) * 120, 0, Math.max(0, activeRoom.depthMm - d));
    addInstance({ batchItemId: item.id, productId: item.productId }, x, y);
    toasts.info(`已放入「${item.productName}」`, '可在平面中拖动到目标位置，或点击选中后旋转');
  }, [activeRoom, activeInstances.length, placedCount, footprintOf, addInstance, toasts]);

  const moveInstance = useCallback((uidv: string, x: number, y: number) => {
    if (!activeRoomId) return;
    mutateRoom(activeRoomId, (list) => list.map((i) => (i.uid === uidv ? { ...i, x, y } : i)));
  }, [activeRoomId, mutateRoom]);

  const rotateSelected = useCallback(() => {
    if (!selectedUid) return;
    mutateRoom(activeRoomId, (list) => list.map((i) => (i.uid === selectedUid ? { ...i, rotated: !i.rotated } : i)));
  }, [selectedUid, activeRoomId, mutateRoom]);

  const removeSelected = useCallback(() => {
    if (!selectedUid) return;
    mutateRoom(activeRoomId, (list) => list.filter((i) => i.uid !== selectedUid));
    setSelectedUid(null);
    toasts.info('已删除该摆放件（批次明细数量不受影响）');
  }, [selectedUid, activeRoomId, mutateRoom, toasts]);

  const clearRoom = useCallback(() => {
    if (!activeRoomId || !activeInstances.length) return;
    if (!window.confirm(`确定清空「${activeRoom?.name}」中已摆放的 ${activeInstances.length} 件教具吗？`)) return;
    mutateRoom(activeRoomId, () => []);
    setSelectedUid(null);
    toasts.warning('本间教室布局已清空，可重新拖拽排布');
  }, [activeRoomId, activeInstances.length, activeRoom, mutateRoom, toasts]);

  // Delete 键删除选中
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedUid) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        removeSelected();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedUid, removeSelected]);

  const focusUid = useCallback((u: string) => {
    setSelectedUid(u);
  }, []);

  const violationCount = activeCompliance?.violations.filter((v) => v.level === 'error').length || 0;

  return (
    <div className="rlay-page">
      {/* 工具栏 */}
      <section className="rl-toolbar">
        <div className="rl-room-tabs" role="tablist">
          {rooms.map((r) => {
            const rc = complianceMap[r.id];
            return (
              <button
                key={r.id} type="button" role="tab" aria-selected={r.id === activeRoomId}
                className={`rl-room-tab${r.id === activeRoomId ? ' active' : ''}${rc?.status === 'violation' ? ' danger' : rc?.status === 'warning' ? ' warn' : ''}`}
                onClick={() => { setActiveRoomId(r.id); setSelectedUid(null); }}
              >
                <span className="rl-tab-dot" />
                {r.name}
                <em>{r.kind}</em>
              </button>
            );
          })}
        </div>
        <div className="rl-tool-actions">
          {selectedUid && selectedInst && (
            <span className="rl-selected-name" title={selectedInst.productId}>已选：{selectedName}</span>
          )}
          {selectedUid && (
            <>
              <button type="button" className="rl-btn rl-btn-ghost rl-btn-sm" onClick={rotateSelected}>⟳ 旋转 90°</button>
              <button type="button" className="rl-btn rl-btn-danger-ghost rl-btn-sm" onClick={removeSelected}>🗑 删除</button>
            </>
          )}
          <button type="button" className="rl-btn rl-btn-ghost rl-btn-sm" onClick={clearRoom} disabled={!activeInstances.length}>清空本间</button>
          <span className={`rl-save-state rl-save-${saveState}`}>
            {saveState === 'saving' ? '保存中…' : saveState === 'saved' ? `已保存 ${fmtTime(savedAt)}` : saveState === 'error' ? '保存失败' : '更改将自动保存'}
          </span>
          <button type="button" className="rl-btn rl-btn-accent" onClick={() => void save(false)} disabled={saveState === 'saving' || !batch}>
            保存布局
          </button>
        </div>
      </section>

      {loading && (
        <div className="rl-state-panel"><div className="rl-spinner" /><p>正在加载教室平面与已保存布局…</p></div>
      )}
      {!loading && loadError && (
        <div className="rl-state-panel rl-state-error">
          <p>布局数据加载失败：{loadError}</p>
          <button type="button" className="rl-btn rl-btn-accent" onClick={() => window.location.reload()}>重新加载</button>
        </div>
      )}

      {!loading && !loadError && activeRoom && (
        <div className="rl-workspace">
          <Palette items={batchItems} placedCount={placedCount} onQuickAdd={quickAdd} />
          <section className="rl-canvas-card">
            <div className="rl-canvas-head">
              <div>
                <h2>{activeRoom.name} <span>{activeRoom.kind} · {activeRoom.widthMm}×{activeRoom.depthMm}mm · 额定 {activeRoom.capacity} 座</span></h2>
              </div>
              <div className={`rl-canvas-status rl-status-${activeCompliance?.status || 'compliant'}`}>
                {activeCompliance?.status === 'violation'
                  ? `✕ ${violationCount} 项不合规`
                  : activeCompliance?.status === 'warning' ? '⚠ 有警告项' : '✓ 排布合规'}
              </div>
            </div>
            <div className="rl-canvas-hint">
              操作：从左侧清单<b>拖拽</b>教具到平面（或点 <b>+</b> 放置）；平面内拖动可移动、自动吸附 50mm；点击教具后可<b>旋转 90° / 删除</b>（Delete 键）；悬停教具可看完整名称。
            </div>
            <FloorPlan
              room={activeRoom}
              instances={activeInstances}
              compliance={activeCompliance}
              footprintOf={footprintOf}
              selectedUid={selectedUid}
              onSelect={setSelectedUid}
              onDropPalette={addInstance}
              onMove={moveInstance}
            />
            <div className="rl-legend">
              <span><i className="rl-lg rl-lg-desk" />课桌椅</span>
              <span><i className="rl-lg rl-lg-lab" />实验台</span>
              <span><i className="rl-lg rl-lg-podium" />讲台</span>
              <span><i className="rl-lg rl-lg-locker" />储物柜</span>
              <span><i className="rl-lg rl-lg-flag" />不合规教具（红框）</span>
              <span className="rl-legend-tip">规范阈值：前排距黑板 ≥2200mm ｜ 纵向通道 ≥600mm ｜ 后排距黑板小学 ≤8000mm / 中学 ≤9000mm</span>
            </div>
          </section>
          <CompliancePanel
            rooms={rooms}
            activeRoomId={activeRoomId}
            complianceMap={complianceMap}
            selectedUid={selectedUid}
            backLimitMm={school?.stageMaxBackMm || 9000}
            onSelectRoom={(id) => { setActiveRoomId(id); setSelectedUid(null); }}
            onFocusUid={focusUid}
          />
        </div>
      )}

      <ToastStack toasts={toasts.toasts} onDismiss={toasts.dismiss} />
    </div>
  );
}
