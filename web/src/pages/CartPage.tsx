import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCatalogStore } from '../store/catalogStore';
import { getAid, createOrder } from '../api/endpoints';
import { ApiError } from '../api/types';
import { ErrorBanner, money } from '../components/ui';
import type { Quote } from '../api/types';

export default function CartPage() {
  const navigate = useNavigate();
  const { cart, meta, updateCart, removeFromCart, clearCart, loadMeta } = useCatalogStore();
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState<number | undefined>();
  const [gradeId, setGradeId] = useState<number | undefined>();
  const [classSizeId, setClassSizeId] = useState<number | undefined>();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { loadMeta(); }, [loadMeta]);
  const entries = Object.values(cart);

  const totals = useMemo(() => entries.reduce((acc, e) => {
    const price = e.detail?.quotes.find((q) => q.id === e.quoteId)?.unit_price ?? e.aid.budget_price;
    return {
      amount: acc.amount + price * e.quantity,
      budget: acc.budget + e.aid.budget_price * e.quantity,
    };
  }, { amount: 0, budget: 0 }), [entries]);

  const ensureQuote = async (aidId: number) => {
    const entry = cart[aidId];
    if (entry?.detail) return entry;
    const detail = await getAid(aidId);
    updateCart(aidId, { detail, quoteId: entry?.quoteId ?? detail.quotes[0].id });
    return useCatalogStore.getState().cart[aidId];
  };

  const submit = async () => {
    setError('');
    if (!title.trim()) return setError('请填写比价单标题');
    if (!subjectId || !gradeId || !classSizeId) return setError('请选择学科、年级与班额');
    const missingQuote = entries.find((e) => !e.quoteId);
    if (missingQuote) return setError(`请为「${missingQuote.aid.name}」选择一家供应商报价`);

    // 重复点击保护：dedupe 单飞 + 按钮禁用，同一时刻只会发出一次 POST
    setSubmitting(true);
    try {
      const resolved = await Promise.all(entries.map((e) => ensureQuote(e.aid.id)));
      const order = await createOrder({
        title: title.trim(),
        subjectId, gradeId, classSizeId,
        items: resolved.map((e) => ({
          aidId: e.aid.id,
          quoteId: e.quoteId!,
          quantity: e.quantity,
          note: e.note,
          priceDiffReason: e.priceDiffReason,
        })),
      });
      clearCart();
      navigate(`/orders/${order.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : (e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!entries.length) {
    return (
      <div>
        <h2 className="page-title">比价购物车</h2>
        <div className="panel muted">购物车为空，先到「教具选型」勾选教具。</div>
        <button className="btn btn-primary" onClick={() => navigate('/catalog')}>去选型</button>
      </div>
    );
  }

  return (
    <div>
      <h2 className="page-title">比价购物车</h2>
      <p className="page-desc">核对三家供应商报价后生成比价单。提交按钮带单飞保护，重复点击只会发送一次请求（可在请求监控页验证）。</p>
      <ErrorBanner message={error} />

      <div className="panel">
        <div className="row">
          <div className="field" style={{ flex: 2, minWidth: 220 }}>
            <label>比价单标题</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例：七年级数学实验教具采购" />
          </div>
          <div className="field">
            <label>学科</label>
            <select value={subjectId ?? ''} onChange={(e) => setSubjectId(Number(e.target.value) || undefined)}>
              <option value="">请选择</option>
              {meta?.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label>年级</label>
            <select value={gradeId ?? ''} onChange={(e) => setGradeId(Number(e.target.value) || undefined)}>
              <option value="">请选择</option>
              {meta?.grades.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
          <div className="field">
            <label>班额</label>
            <select value={classSizeId ?? ''} onChange={(e) => setClassSizeId(Number(e.target.value) || undefined)}>
              <option value="">请选择</option>
              {meta?.classSizes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>教具</th><th>预算单价</th><th>选择供应商（三家报价）</th><th>数量</th>
              <th>价差理由</th><th>小计</th><th></th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => {
              const chosen: Quote | undefined = e.detail?.quotes.find((q) => q.id === e.quoteId);
              const over = chosen && chosen.unit_price > e.aid.budget_price * 1.08;
              return (
                <tr key={e.aid.id}>
                  <td>
                    <div style={{ fontWeight: 650 }}>{e.aid.name}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{e.aid.spec}</div>
                  </td>
                  <td>{money(e.aid.budget_price)}</td>
                  <td style={{ minWidth: 260 }}>
                    {!e.detail ? <button className="btn btn-ghost btn-sm" onClick={() => ensureQuote(e.aid.id)}>加载报价</button> : (
                      <select
                        value={e.quoteId ?? ''}
                        onChange={(ev) => updateCart(e.aid.id, { quoteId: Number(ev.target.value) })}
                      >
                        {e.detail.quotes.map((q) => (
                          <option key={q.id} value={q.id}>
                            {q.supplier_name}｜{money(q.unit_price)}｜{q.lead_days}天｜质保{q.warranty_years}年
                          </option>
                        ))}
                      </select>
                    )}
                    {over && <div className="tag tag-danger" style={{ marginTop: 4 }}>该项超预算8%+，审批需填说明</div>}
                  </td>
                  <td>
                    <input
                      type="number" min={1} style={{ width: 80 }}
                      value={e.quantity}
                      onChange={(ev) => updateCart(e.aid.id, { quantity: Math.max(1, Number(ev.target.value)) })}
                    />
                  </td>
                  <td style={{ minWidth: 180 }}>
                    <textarea
                      placeholder="选择该报价的理由（可选）"
                      value={e.priceDiffReason}
                      onChange={(ev) => updateCart(e.aid.id, { priceDiffReason: ev.target.value })}
                    />
                  </td>
                  <td style={{ fontWeight: 650, whiteSpace: 'nowrap' }}>
                    {money((chosen?.unit_price ?? e.aid.budget_price) * e.quantity)}
                  </td>
                  <td>
                    <button className="btn btn-ghost btn-sm" onClick={() => removeFromCart(e.aid.id)}>移除</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="panel row" style={{ justifyContent: 'space-between' }}>
        <div>
          <div>预算合计：<b>{money(totals.budget)}</b></div>
          <div>报价合计：<b style={{ color: totals.amount > totals.budget ? 'var(--danger)' : 'var(--success)' }}>{money(totals.amount)}</b></div>
        </div>
        <div className="row">
          <button className="btn btn-ghost" onClick={() => navigate('/catalog')}>继续选型</button>
          <button className="btn btn-primary" onClick={submit} disabled={submitting}>
            {submitting ? '提交中…（重复点击已被拦截）' : '生成比价单'}
          </button>
        </div>
      </div>
    </div>
  );
}
