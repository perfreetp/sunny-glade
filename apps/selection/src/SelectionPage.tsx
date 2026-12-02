import { useCallback, useEffect, useRef, useState } from 'react';
import { usePortal, usePortalStore } from '../../../packages/shared/src/store';
import { CATEGORY_OPTIONS, GRADE_GROUPS, SUBJECT_OPTIONS } from '../../../packages/shared/src/constants';
import type { Product } from '../../../packages/shared/src/types';
import { ApiError } from '../../../packages/shared/src/api';
import { fmtMoney } from '../../../packages/shared/src/format';
import { useToasts, ToastStack } from '../../../packages/shared/src/toast';
import ProductCard from './ProductCard';
import BatchPanel from './BatchPanel';
import BudgetModal, { type InterceptInfo } from './BudgetModal';

interface Filters {
  category: string;
  subject: string;
  grade: string;
  q: string;
}

const DEFAULT_FILTERS: Filters = { category: 'all', subject: '', grade: '', q: '' };

export default function SelectionPage() {
  const portal = usePortal();
  const storeState = usePortalStore();
  const toasts = useToasts();

  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [intercept, setIntercept] = useState<InterceptInfo | null>(null);
  const reqSeq = useRef(0);

  const batch = storeState.batch;
  const remaining = batch?.remaining ?? 0;

  const loadCatalog = useCallback(async (f: Filters) => {
    const seq = ++reqSeq.current;
    setLoading(true);
    setLoadError('');
    try {
      const res = await portal.api.get<{ items: Product[] }>('/api/catalog', {
        category: f.category === 'all' ? '' : f.category,
        subject: f.subject,
        grade: f.grade,
        q: f.q,
      });
      if (seq !== reqSeq.current) return;
      setProducts(res.items);
    } catch (e: any) {
      if (seq !== reqSeq.current) return;
      setLoadError(e?.message || '比价数据加载失败');
      portal.logger.error('选型目录加载失败', String(e?.message || e));
    } finally {
      if (seq === reqSeq.current) setLoading(false);
    }
  }, [portal]);

  useEffect(() => {
    void loadCatalog(filters);
  }, [filters, loadCatalog]);

  /** 真正写入批次（成功后刷新全局预算上下文） */
  const doAdd = useCallback(async (p: Product, offerId: string, qty: number, opts?: { maxAdjust?: boolean }) => {
    if (!batch) {
      toasts.error('当前没有采购批次', '请联系管理员或切换学校');
      return;
    }
    const offer = p.offers.find((o) => o.id === offerId)!;
    const key = `${p.id}-${offerId}`;
    setAddingKey(key);
    try {
      await portal.api.post(`/api/batches/${batch.id}/items`, { productId: p.id, offerId, qty });
      await portal.refreshBatch();
      toasts.success(
        `已加入批次：${p.name} ×${qty}`,
        `${offer.supplierName} · ${fmtMoney(offer.price)} × ${qty} = ${fmtMoney(offer.price * qty)}；预算余额已更新`,
      );
    } catch (e: any) {
      if (e instanceof ApiError && e.code === 'BUDGET_EXCEEDED' && e.data) {
        const d = e.data;
        setIntercept({
          productName: p.name, offerName: offer.supplierName, unitPrice: offer.price, qty,
          cost: d.nextUsed !== undefined ? offer.price * qty : offer.price * qty,
          budgetTotal: d.budgetTotal ?? batch.budgetTotal,
          remaining: d.remaining ?? batch.remaining,
          shortfall: d.shortfall ?? Math.max(0, offer.price * qty - (d.remaining ?? batch.remaining)),
          maxAffordable: Math.max(0, Math.floor((d.remaining ?? batch.remaining) / offer.price)),
          source: 'server',
        });
        portal.logger.warn('服务端预算拦截', { productId: p.id, qty, shortfall: d.shortfall });
      } else {
        toasts.error('加入批次失败', e?.message || String(e));
        portal.logger.error('加入批次失败', String(e?.message || e));
      }
    } finally {
      setAddingKey(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch, portal, toasts]);

  /** 点击加入：先在门户侧做预算当场拦截 */
  const handleAdd = useCallback((p: Product, offerId: string, qty: number) => {
    if (!batch) {
      toasts.error('当前没有采购批次');
      return;
    }
    const offer = p.offers.find((o) => o.id === offerId)!;
    const cost = offer.price * qty;
    if (cost > remaining + 1e-6) {
      const shortfall = Math.round((cost - remaining) * 100) / 100;
      setIntercept({
        productName: p.name, offerName: offer.supplierName, unitPrice: offer.price, qty, cost,
        budgetTotal: batch.budgetTotal, remaining, shortfall,
        maxAffordable: Math.max(0, Math.floor(remaining / offer.price)),
        source: 'client',
      });
      portal.logger.warn('门户侧预算当场拦截', { productId: p.id, qty, cost, remaining, shortfall });
      return;
    }
    void doAdd(p, offerId, qty);
  }, [batch, remaining, doAdd, portal, toasts]);

  const handleAddMax = useCallback((info: InterceptInfo) => {
    const p = products.find((x) => x.name === info.productName);
    setIntercept(null);
    if (!p || info.maxAffordable <= 0) return;
    const offer = p.offers.find((o) => o.supplierName === info.offerName) || p.offers[0];
    void doAdd(p, offer.id, info.maxAffordable);
  }, [products, doAdd]);

  const activeFilterCount = (filters.category !== 'all' ? 1 : 0) + (filters.subject ? 1 : 0) + (filters.grade ? 1 : 0) + (filters.q ? 1 : 0);

  return (
    <div className="rsel-page">
      {/* 批次预算条 */}
      <section className="rs-budget-strip">
        <div className="rs-bs-item">
          <span className="rs-bs-label">批次预算总额</span>
          <strong>{fmtMoney(batch?.budgetTotal)}</strong>
        </div>
        <div className="rs-bs-item">
          <span className="rs-bs-label">已占用</span>
          <strong className="rs-bs-used">{fmtMoney(batch?.used)}</strong>
        </div>
        <div className="rs-bs-item">
          <span className="rs-bs-label">预算余额</span>
          <strong className={(batch?.remaining ?? 0) < 0 ? 'rs-text-danger' : 'rs-bs-left'}>{fmtMoney(batch?.remaining)}</strong>
        </div>
        <div className="rs-bs-progress">
          <div className="rs-budget-track rs-budget-track-lg">
            <i style={{ width: `${batch ? Math.min(100, (batch.used / batch.budgetTotal) * 100) : 0}%` }}
              className={batch && batch.used / batch.budgetTotal > 0.9 ? 'danger' : batch && batch.used / batch.budgetTotal > 0.7 ? 'warn' : ''} />
          </div>
          <span className="rs-bs-hint">加入即占用预算，超预算将当场拦截并提示差额</span>
        </div>
        <button type="button" className="rs-btn rs-btn-accent" onClick={() => portal.go('/purchase')}>查看采购单</button>
      </section>

      {/* 筛选栏 */}
      <section className="rs-filterbar">
        <div className="rs-cat-tabs" role="tablist" aria-label="教具品类">
          {CATEGORY_OPTIONS.map((c) => (
            <button
              key={c.key} type="button" role="tab" aria-selected={filters.category === c.key}
              className={`rs-cat-tab${filters.category === c.key ? ' active' : ''}`}
              onClick={() => setFilters((f) => ({ ...f, category: c.key }))}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="rs-filter-controls">
          <label className="rs-select-wrap">
            <span>学科</span>
            <select value={filters.subject} onChange={(e) => setFilters((f) => ({ ...f, subject: e.target.value }))}>
              {SUBJECT_OPTIONS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </label>
          <label className="rs-select-wrap">
            <span>年级</span>
            <select value={filters.grade} onChange={(e) => setFilters((f) => ({ ...f, grade: e.target.value }))}>
              <option value="">全部年级</option>
              {GRADE_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.grades.map((gr) => {
                    const labelMap: Record<string, string> = { g1: '一年级', g2: '二年级', g3: '三年级', g4: '四年级', g5: '五年级', g6: '六年级', g7: '七年级', g8: '八年级', g9: '九年级', g10: '高一', g11: '高二', g12: '高三' };
                    return <option key={gr} value={gr}>{labelMap[gr]}</option>;
                  })}
                </optgroup>
              ))}
            </select>
          </label>
          <div className="rs-search-wrap">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.2-3.2" /></svg>
            <input
              value={filters.q}
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
              placeholder="搜索教具 / 规格 / 供应商"
            />
            {filters.q && <button type="button" className="rs-search-clear" onClick={() => setFilters((f) => ({ ...f, q: '' }))}>×</button>}
          </div>
          {activeFilterCount > 0 && (
            <button type="button" className="rs-btn rs-btn-ghost rs-btn-sm" onClick={() => setFilters(DEFAULT_FILTERS)}>
              重置筛选（{activeFilterCount}）
            </button>
          )}
          <span className="rs-result-count">共 {products.length} 个规格品</span>
        </div>
      </section>

      <div className="rs-content-grid">
        <div className="rs-catalog">
          {loading && (
            <div className="rs-state-panel">
              <div className="rs-spinner" />
              <p>正在按学科/年级加载比价数据…</p>
            </div>
          )}
          {!loading && loadError && (
            <div className="rs-state-panel rs-state-error">
              <p>比价数据加载失败：{loadError}</p>
              <button type="button" className="rs-btn rs-btn-accent" onClick={() => void loadCatalog(filters)}>重新加载</button>
            </div>
          )}
          {!loading && !loadError && products.length === 0 && (
            <div className="rs-state-panel">
              <p>当前筛选条件下没有匹配的教具规格。</p>
              <button type="button" className="rs-btn rs-btn-ghost" onClick={() => setFilters(DEFAULT_FILTERS)}>清除筛选</button>
            </div>
          )}
          {!loading && !loadError && products.map((p) => (
            <ProductCard key={p.id} product={p} adding={!!addingKey && addingKey.startsWith(`${p.id}-`)} onAdd={handleAdd} />
          ))}
        </div>
        <BatchPanel />
      </div>

      <BudgetModal
        info={intercept}
        onClose={() => setIntercept(null)}
        onAddMax={handleAddMax}
        onGoPurchase={() => { setIntercept(null); portal.go('/purchase'); }}
      />
      <ToastStack toasts={toasts.toasts} onDismiss={toasts.dismiss} />
    </div>
  );
}
