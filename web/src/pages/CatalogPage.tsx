import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCatalogStore } from '../store/catalogStore';
import { getAid } from '../api/endpoints';
import type { AidDetail, Quote } from '../api/types';
import { ErrorBanner, Spinner, money } from '../components/ui';

function QuoteCompare({ aidId, onPick, pickedQuoteId }: {
  aidId: number;
  onPick: (q: Quote) => void;
  pickedQuoteId?: number;
}) {
  const [detail, setDetail] = useState<AidDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getAid(aidId).then((d) => { if (alive) { setDetail(d); setLoading(false); } }).catch(() => setLoading(false));
    return () => { alive = false; };
  }, [aidId]);

  if (loading) return <div className="muted" style={{ fontSize: 12 }}>加载三家报价…</div>;
  if (!detail) return <div className="muted" style={{ fontSize: 12 }}>报价加载失败</div>;

  return (
    <div className="quote-grid">
      {detail.quotes.map((q) => {
        const over = q.unit_price > detail.budget_price * 1.08;
        return (
          <div
            key={q.id}
            className={`quote-card ${pickedQuoteId === q.id ? 'chosen' : ''} ${over ? 'over' : ''}`}
            onClick={() => onPick(q)}
          >
            {pickedQuoteId === q.id && <span className="pick-tip">已选</span>}
            <div className="supplier">{q.supplier_name}</div>
            <div className="kv"><span>单价</span><b>{money(q.unit_price)}{over && <span className="tag tag-danger" style={{ marginLeft: 6 }}>超预算8%+</span>}</b></div>
            <div className="kv"><span>供货周期</span><b>{q.lead_days} 天</b></div>
            <div className="kv"><span>质保年限</span><b>{q.warranty_years} 年</b></div>
            <div className="kv"><span>联系人</span><b>{q.supplier_contact} {q.supplier_phone}</b></div>
          </div>
        );
      })}
    </div>
  );
}

export default function CatalogPage() {
  const navigate = useNavigate();
  const { meta, aids, loading, error, filters, cart, loadMeta, search, setFilter, resetFilters, toggleCart, updateCart } =
    useCatalogStore();
  const [expanded, setExpanded] = useState<number | null>(null);

  useEffect(() => { loadMeta(); }, [loadMeta]);
  useEffect(() => { search(); /* 首次加载与筛选变化均触发 */ }, [search, filters]);

  const cartCount = useMemo(() => Object.keys(cart).length, [cart]);

  return (
    <div>
      <h2 className="page-title">教具选型</h2>
      <p className="page-desc">按学科、年级、班额筛选教具，展开可对比三家供应商报价、供货周期与质保，勾选加入比价购物车。</p>

      <div className="panel">
        <div className="row">
          <div className="field">
            <label>学科</label>
            <select value={filters.subjectId ?? ''} onChange={(e) => setFilter({ subjectId: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">全部学科</option>
              {meta?.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label>年级</label>
            <select value={filters.gradeId ?? ''} onChange={(e) => setFilter({ gradeId: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">全部年级</option>
              {meta?.grades.map((g) => <option key={g.id} value={g.id}>{g.name}（{g.stage}）</option>)}
            </select>
          </div>
          <div className="field">
            <label>班额</label>
            <select value={filters.classSizeId ?? ''} onChange={(e) => setFilter({ classSizeId: e.target.value ? Number(e.target.value) : undefined })}>
              <option value="">全部班额</option>
              {meta?.classSizes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="field" style={{ flex: 1, minWidth: 160 }}>
            <label>名称搜索</label>
            <input placeholder="教具名称关键字" value={filters.q ?? ''} onChange={(e) => setFilter({ q: e.target.value || undefined })} />
          </div>
          <button className="btn btn-ghost" onClick={resetFilters}>重置</button>
          <button className="btn btn-primary" onClick={() => navigate('/cart')} disabled={cartCount === 0}>
            查看购物车（{cartCount}）
          </button>
        </div>
      </div>

      <ErrorBanner message={error ?? ''} />
      {loading ? <Spinner /> : (
        <div className="grid grid-3">
          {aids.map((aid) => {
            const selected = !!cart[aid.id];
            return (
              <div key={aid.id} className={`aid-card ${selected ? 'selected' : ''}`}>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <h3>{aid.name}</h3>
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggleCart(aid)}
                    style={{ width: 16, height: 16 }}
                    title="加入比价单"
                  />
                </div>
                <div className="aid-meta">
                  <span className="tag">{aid.subject_name}</span>
                  <span className="tag">{aid.grade_name}</span>
                  <span className="tag">{aid.class_size_name}</span>
                </div>
                <div className="muted" style={{ fontSize: 12.5 }}>规格：{aid.spec}</div>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <span className="muted" style={{ fontSize: 12.5 }}>预算单价</span>
                  <span className="aid-price">{money(aid.budget_price)} / {aid.unit}</span>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => setExpanded(expanded === aid.id ? null : aid.id)}>
                  {expanded === aid.id ? '收起三家报价' : '对比三家供应商报价'}
                </button>
                {expanded === aid.id && (
                  <QuoteCompare
                    aidId={aid.id}
                    pickedQuoteId={cart[aid.id]?.quoteId}
                    onPick={(q) => {
                      if (!cart[aid.id]) toggleCart(aid);
                      updateCart(aid.id, { quoteId: q.id });
                    }}
                  />
                )}
                {selected && (
                  <div className="row">
                    <div className="field" style={{ width: 110 }}>
                      <label>数量</label>
                      <input
                        type="number" min={1}
                        value={cart[aid.id].quantity}
                        onChange={(e) => updateCart(aid.id, { quantity: Math.max(1, Number(e.target.value)) })}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {!aids.length && <div className="panel muted">没有符合筛选条件的教具。</div>}
        </div>
      )}
    </div>
  );
}
