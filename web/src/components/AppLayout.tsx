import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useCatalogStore } from '../store/catalogStore';

const navItems = [
  { to: '/catalog', label: '教具选型', roles: ['buyer'] },
  { to: '/cart', label: '比价购物车', roles: ['buyer'] },
  { to: '/orders', label: '我的比价单', roles: ['buyer'] },
  { to: '/approvals', label: '审批中心', roles: ['approver'] },
  { to: '/stats', label: '统计概览', roles: ['buyer', 'approver'] },
  { to: '/maintenance', label: '基础数据维护', roles: ['approver'] },
  { to: '/monitor', label: '请求监控', roles: ['buyer', 'approver'] },
  { to: '/demo', label: '演示控制台', roles: ['buyer', 'approver'] },
];

export function AppLayout() {
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const cartCount = Object.keys(useCatalogStore((s) => s.cart)).length;
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">教</span>
          <div>
            <div className="brand-title">教具比价系统</div>
            <div className="brand-sub">采购选型 · 审批留痕</div>
          </div>
        </div>
        <nav className="nav">
          {navItems
            .filter((n) => user && n.roles.includes(user.role))
            .map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                {n.label}
                {n.to === '/cart' && cartCount > 0 && <span className="badge">{cartCount}</span>}
              </NavLink>
            ))}
        </nav>
        <div className="user-box">
          <div className="user-name">{user?.displayName}</div>
          <div className="user-role">{user?.role === 'approver' ? '主管（审批人）' : '采购员'}</div>
          <button className="btn btn-ghost btn-block" onClick={handleLogout}>退出登录</button>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  );
}
