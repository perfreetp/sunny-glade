import { useMemo, useState } from 'react';
import type { Product } from '../../../packages/shared/src/types';
import { CATEGORY_LABEL, GRADE_LABEL, SUBJECT_LABEL } from '../../../packages/shared/src/constants';
import { fmtMoney, fmtNum } from '../../../packages/shared/src/format';

function Stars({ rating }: { rating: number }) {
  return (
    <span className="rs-stars" title={`供应商评分 ${rating}`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={i <= Math.round(rating) ? 'star-on' : 'star-off'}>★</span>
      ))}
      <em>{rating.toFixed(1)}</em>
    </span>
  );
}

export default function ProductCard({ product, adding, onAdd }: {
  product: Product;
  adding: boolean;
  onAdd: (p: Product, offerId: string, qty: number) => void;
}) {
  const [offerId, setOfferId] = useState<string>(product.cheapestOfferId || product.offers[0].id);
  const [qty, setQty] = useState(1);
  const [specOpen, setSpecOpen] = useState(false);

  const offer = useMemo(() => product.offers.find((o) => o.id === offerId) || product.offers[0], [product, offerId]);
  const total = offer.price * qty;
  const maxPrice = Math.max(...product.offers.map((o) => o.price));
  const minPrice = Math.min(...product.offers.map((o) => o.price));

  return (
    <article className="rs-product-card">
      <div className="rs-pc-head">
        <div className="rs-pc-title-row">
          <span className={`rs-cat-tag rs-cat-${product.category}`}>{CATEGORY_LABEL[product.category]}</span>
          <h3>{product.name}</h3>
        </div>
        <div className="rs-pc-meta">
          <span className="rs-dims" title="占地尺寸（布局核算用）">
            📐 {product.footprint.w}×{product.footprint.d}mm{product.footprint.seats > 0 ? ` · ${product.footprint.seats}座` : ''}
          </span>
          <span className="rs-spread" title="同规格不同供应商报价价差">
            比价 {product.offerCount} 家 · 差价 {fmtMoney(product.priceSpread)}（{minPrice === maxPrice ? '同价' : `低至 ${fmtMoney(minPrice)}`}）
          </span>
        </div>
        <div className="rs-tags">
          {product.subjects.map((s) => <span key={s} className="rs-tag rs-tag-subject">{SUBJECT_LABEL[s]}</span>)}
          {product.grades.slice(0, 6).map((g) => <span key={g} className="rs-tag rs-tag-grade">{GRADE_LABEL[g]}</span>)}
          {product.grades.length > 6 && <span className="rs-tag rs-tag-grade">等{product.grades.length}个年级</span>}
        </div>
      </div>

      <div className="rs-spec">
        <button type="button" className="rs-spec-toggle" onClick={() => setSpecOpen((v) => !v)}>
          规格参数 {specOpen ? '收起 ▲' : '展开 ▼'}
        </button>
        {specOpen && <p className="rs-spec-text">{product.spec}</p>}
      </div>

      <div className="rs-compare">
        <div className="rs-compare-head">
          <span>供应商报价（同规格比价）</span>
          <span className="rs-compare-range">{fmtMoney(minPrice)} ~ {fmtMoney(maxPrice)}/{product.unit}</span>
        </div>
        <div className="rs-offer-list" role="radiogroup" aria-label={`${product.name} 供应商比价`}>
          {[...product.offers].sort((a, b) => a.price - b.price).map((o) => {
            const isCheapest = o.id === product.cheapestOfferId;
            const checked = o.id === offer.id;
            return (
              <label key={o.id} className={`rs-offer${checked ? ' selected' : ''}${isCheapest ? ' cheapest' : ''}`}>
                <input
                  type="radio" name={`offer-${product.id}`} checked={checked}
                  onChange={() => setOfferId(o.id)}
                />
                <span className="rs-offer-main">
                  <span className="rs-offer-supplier">
                    {o.supplierName}
                    {isCheapest && <em className="rs-cheap-badge">最低价</em>}
                  </span>
                  <span className="rs-offer-sub">
                    <Stars rating={o.rating} />
                    <span className="rs-offer-lead">交期 {o.leadDays} 天</span>
                    {o.note && <span className="rs-offer-note">· {o.note}</span>}
                  </span>
                </span>
                <span className="rs-offer-price">
                  <strong>{fmtMoney(o.price)}</strong>
                  <small>/{product.unit}</small>
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="rs-add-bar">
        <div className="rs-qty-stepper">
          <button type="button" aria-label="减少数量" onClick={() => setQty((q) => Math.max(1, q - 1))}>−</button>
          <input
            type="number" min={1} max={9999} value={qty}
            onChange={(e) => setQty(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
            aria-label="数量"
          />
          <button type="button" aria-label="增加数量" onClick={() => setQty((q) => Math.min(9999, q + 1))}>+</button>
        </div>
        <div className="rs-add-total">
          <span>小计</span>
          <strong>{fmtMoney(total)}</strong>
        </div>
        <button
          type="button" className="rs-btn rs-btn-accent rs-add-btn"
          disabled={adding}
          onClick={() => onAdd(product, offer.id, qty)}
        >
          {adding ? '加入中…' : `加入批次 · 占预算`}
        </button>
      </div>
      <div className="rs-add-hint">已选供应商：{offer.supplierName}（{fmtMoney(offer.price)}/{product.unit}）；加入后可在右侧批次清单调整。</div>
      <div className="rs-sr-only">{fmtNum(qty)}</div>
    </article>
  );
}
