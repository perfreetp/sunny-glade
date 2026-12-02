import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export default function LoginPage() {
  const [username, setUsername] = useState('buyer');
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const signIn = useAuthStore((s) => s.signIn);
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  if (user) {
    return <Navigate to={user.role === 'approver' ? '/approvals' : '/catalog'} replace />;
  }
  void from;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await signIn(username.trim(), password);
      const role = useAuthStore.getState().user?.role;
      navigate(role === 'approver' ? '/approvals' : '/catalog', { replace: true });
    } catch (err) {
      setError((err as Error).message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <h1>教具选型比价系统</h1>
        <div className="sub">中小学 / 培训机构采购审批演示环境</div>
        {error && <div className="banner banner-error">{error}</div>}
        <div className="field">
          <label>账号</label>
          <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="buyer / boss" autoFocus />
        </div>
        <div className="field">
          <label>密码</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="123456" />
        </div>
        <button className="btn btn-primary btn-block" disabled={loading} type="submit">
          {loading ? '登录中…（模拟延迟）' : '登 录'}
        </button>
        <div className="demo-accounts">
          <div>采购员：<code>buyer / 123456</code>（选型、比价、提交）</div>
          <div>主管：<code>boss / 123456</code>（审批、驳回、基础数据维护）</div>
        </div>
      </form>
    </div>
  );
}
