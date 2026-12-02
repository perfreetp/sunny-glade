import { useEffect, useState } from 'react';
import { getStats, getMeta, listAids } from '../api/endpoints';
import type { StatsOverview, MetaResponse, AidListResponse } from '../api/types';
import { Spinner, money } from '../components/ui';

// 演示点：登录态过期瞬间，列表/详情/统计三个请求同时发出，全部排队等刷新后按原顺序重放
export default function StatsPage() {
  const [stats, setStats] = useState<StatsOverview | null>(null);
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [aids, setAids] = useState<AidListResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    // 三个请求在同一微任务内并发发出；若令牌已过期，http 层会让它们排队并按发起 seq 顺序重放
    const [s, m, a] = await Promise.all([getStats(), getMeta(), listAids({})]);
    setStats(s); setMeta(m); setAids(a);
    setLoading(false);
  };

  useEffect(() => { loadAll().catch(() => setLoading(false)); }, []);

  if (loading || !stats) return <Spinner text="并发加载统计/基础数据/教具列表…" />;

  return (
    <div>
      <h2 className="page-title">统计概览</h2>
      <p className="page-desc">
        本页同时发出 统计 / 基础数据(缓存) / 教具列表(缓存) 三个请求。可先到「演示控制台」令令牌过期再回本页刷新，
        在「请求监控」里观察三个请求排队、刷新后按原顺序重放。
      </p>
      <div className="grid grid-4">
        <div className="stat-card"><div className="label">比价单总数</div><div className="num">{stats.orderCount}</div></div>
        <div className="stat-card"><div className="label">待审批</div><div className="num" style={{ color: 'var(--warning)' }}>{stats.byStatus?.pending ?? 0}</div></div>
        <div className="stat-card"><div className="label">已批准</div><div className="num" style={{ color: 'var(--success)' }}>{stats.byStatus?.approved ?? 0}</div></div>
        <div className="stat-card"><div className="label">已驳回</div><div className="num" style={{ color: 'var(--danger)' }}>{stats.byStatus?.rejected ?? 0}</div></div>
        <div className="stat-card"><div className="label">采购总金额</div><div className="num">{money(stats.totalAmount ?? 0)}</div></div>
        <div className="stat-card"><div className="label">超预算明细数</div><div className="num">{stats.overBudgetItems}</div></div>
        <div className="stat-card"><div className="label">在册教具</div><div className="num">{stats.aidCount}</div></div>
        <div className="stat-card"><div className="label">合作供应商</div><div className="num">{stats.supplierCount}</div></div>
      </div>

      <div className="grid grid-2" style={{ marginTop: 18 }}>
        <div className="panel">
          <div className="panel-title">学科分布（教具数）</div>
          {meta && aids && (
            <table>
              <tbody>
                {meta.subjects.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{aids.items.filter((a) => a.subject_id === s.id).length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="panel">
          <div className="panel-title">供应商名录</div>
          <table>
            <tbody>
              {meta?.suppliers.map((sp) => (
                <tr key={sp.id}>
                  <td style={{ fontWeight: 650 }}>{sp.name}</td>
                  <td className="muted">{sp.contact} · {sp.phone}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <button className="btn btn-ghost" onClick={loadAll}>重新并发请求</button>
    </div>
  );
}
