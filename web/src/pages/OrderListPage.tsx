import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useOrderStore } from '../store/orderStore';
import { StatusBadge, Spinner, formatTime } from '../components/ui';

export default function OrderListPage() {
  const { list, listLoading, loadList } = useOrderStore();
  const [status, setStatus] = useState('');
  const [mine, setMine] = useState<'0' | '1'>('1');

  useEffect(() => { loadList({ status: status || undefined, mine }); }, [loadList, status, mine]);

  return (
    <div>
      <h2 className="page-title">比价单</h2>
      <p className="page-desc">驳回后的单据在原单上修改并重新提交，历史版本快照永久保留。</p>

      <div className="panel row">
        <div className="field">
          <label>状态</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">全部</option>
            <option value="draft">草稿</option>
            <option value="pending">待审批</option>
            <option value="approved">已批准</option>
            <option value="rejected">已驳回</option>
          </select>
        </div>
        <div className="field">
          <label>范围</label>
          <select value={mine} onChange={(e) => setMine(e.target.value as '0' | '1')}>
            <option value="1">我创建的</option>
            <option value="0">全部单据</option>
          </select>
        </div>
      </div>

      <div className="panel table-wrap">
        {listLoading ? <Spinner /> : (
          <table>
            <thead>
              <tr><th>单据编号</th><th>标题</th><th>状态</th><th>当前版本</th><th>驳回原因</th><th>更新时间</th><th></th></tr>
            </thead>
            <tbody>
              {list.map((o) => (
                <tr key={o.id}>
                  <td className="mono">{o.code}</td>
                  <td style={{ fontWeight: 650 }}>{o.title}</td>
                  <td><StatusBadge status={o.status} /></td>
                  <td>V{o.currentVersion}</td>
                  <td style={{ maxWidth: 240, color: 'var(--danger)', fontSize: 12.5 }}>{o.rejectReason || '—'}</td>
                  <td className="muted">{formatTime(o.updatedAt)}</td>
                  <td><Link className="btn btn-ghost btn-sm" to={`/orders/${o.id}`}>查看</Link></td>
                </tr>
              ))}
              {!list.length && <tr><td colSpan={7} className="muted">暂无单据</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
