import { useEffect, useState } from 'react';
import { listAids, getAid, updateAid, updateQuote, clearCache, getMeta } from '../api/endpoints';
import type { Aid, AidDetail } from '../api/types';
import { ErrorBanner, Spinner, money } from '../components/ui';

export default function MaintenancePage() {
  const [aids, setAids] = useState<Aid[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<AidDetail | null>(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    setLoading(true);
    const res = await listAids({});
    setAids(res.items);
    setLoading(false);
  };
  useEffect(() => { reload().catch((e) => setError(e.message)); }, []);

  const openDetail = async (id: number) => {
    setDetail(await getAid(id));
    setMsg('');
  };

  // 维护动作：服务端推进 X-Cache-Version；前端下一次响应发现 epoch 变化即清空本地缓存，
  // 同时通过 BroadcastChannel 通知其他页签清空缓存。
  const afterMaintenance = (message: string) => {
    clearCache(message);
    setMsg(message);
    reload();
    getMeta(); // 触发一次带新版本号的响应，确保 epoch 对齐
  };

  const saveAid = async () => {
    if (!detail) return;
    setBusy(true); setError('');
    try {
      const updated = await updateAid(detail.id, {
        name: detail.name, spec: detail.spec, budgetPrice: detail.budget_price,
      });
      setDetail(updated);
      afterMaintenance('教具基础数据已维护，本地缓存版本号推进，旧缓存全部失效');
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const saveQuote = async (quoteId: number, body: { unitPrice?: number; leadDays?: number; warrantyYears?: number }) => {
    setBusy(true); setError('');
    try {
      await updateQuote(quoteId, body);
      setDetail(await getAid(detail!.id));
      afterMaintenance('供应商报价已维护，缓存已失效，重新查询将拿到新数据');
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div>
      <h2 className="page-title">基础数据维护</h2>
      <p className="page-desc">
        主管可维护教具预算与三家供应商报价。每次维护后服务端推进缓存版本号（X-Cache-Version），
        前端缓存自动失效；可在「请求监控」看到缓存清空事件，再访问选型页会重新发请求。
      </p>
      <ErrorBanner message={error} />
      {msg && <div className="banner banner-info">{msg}</div>}

      <div className="grid grid-2">
        <div className="panel table-wrap">
          <div className="panel-title">教具列表</div>
          {loading ? <Spinner /> : (
            <table>
              <thead><tr><th>教具</th><th>学科/年级</th><th>预算单价</th><th></th></tr></thead>
              <tbody>
                {aids.map((a) => (
                  <tr key={a.id} style={{ cursor: 'pointer' }} onClick={() => openDetail(a.id)}>
                    <td style={{ fontWeight: 650 }}>{a.name}</td>
                    <td className="muted" style={{ fontSize: 12.5 }}>{a.subject_name} / {a.grade_name}</td>
                    <td>{money(a.budget_price)}</td>
                    <td><button className="btn btn-ghost btn-sm">维护</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="panel">
          <div className="panel-title">维护面板</div>
          {!detail ? <div className="muted">请先在左侧选择一个教具。</div> : (
            <>
              <div className="field" style={{ marginBottom: 10 }}>
                <label>教具名称</label>
                <input value={detail.name} onChange={(e) => setDetail({ ...detail, name: e.target.value })} />
              </div>
              <div className="field" style={{ marginBottom: 10 }}>
                <label>规格</label>
                <input value={detail.spec} onChange={(e) => setDetail({ ...detail, spec: e.target.value })} />
              </div>
              <div className="field" style={{ marginBottom: 14 }}>
                <label>预算单价（元）</label>
                <input
                  type="number" step="0.01"
                  value={detail.budget_price}
                  onChange={(e) => setDetail({ ...detail, budget_price: Number(e.target.value) })}
                />
              </div>
              <button className="btn btn-primary" disabled={busy} onClick={saveAid}>保存教具数据（触发缓存失效）</button>

              <div className="panel-title" style={{ marginTop: 22 }}>三家供应商报价维护</div>
              <table>
                <thead><tr><th>供应商</th><th>单价</th><th>供货周期(天)</th><th>质保(年)</th><th></th></tr></thead>
                <tbody>
                  {detail.quotes.map((q) => (
                    <tr key={q.id}>
                      <td style={{ fontWeight: 650 }}>{q.supplier_name}</td>
                      <td><input type="number" step="0.01" style={{ width: 95 }} defaultValue={q.unit_price}
                        onBlur={(e) => Number(e.target.value) !== q.unit_price &&
                          saveQuote(q.id, { unitPrice: Number(e.target.value) })} /></td>
                      <td><input type="number" style={{ width: 80 }} defaultValue={q.lead_days}
                        onBlur={(e) => Number(e.target.value) !== q.lead_days &&
                          saveQuote(q.id, { leadDays: Number(e.target.value) })} /></td>
                      <td><input type="number" style={{ width: 70 }} defaultValue={q.warranty_years}
                        onBlur={(e) => Number(e.target.value) !== q.warranty_years &&
                          saveQuote(q.id, { warrantyYears: Number(e.target.value) })} /></td>
                      <td className="muted" style={{ fontSize: 12 }}>失焦即保存</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
