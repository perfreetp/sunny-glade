import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { AppLayout } from './components/AppLayout';
import LoginPage from './pages/LoginPage';
import CatalogPage from './pages/CatalogPage';
import CartPage from './pages/CartPage';
import OrderListPage from './pages/OrderListPage';
import OrderDetailPage from './pages/OrderDetailPage';
import OrderEditPage from './pages/OrderEditPage';
import ApprovalListPage from './pages/ApprovalListPage';
import StatsPage from './pages/StatsPage';
import RequestMonitorPage from './pages/RequestMonitorPage';
import DemoPanelPage from './pages/DemoPanelPage';
import MaintenancePage from './pages/MaintenancePage';

function RequireAuth({ children, roles }: { children: JSX.Element; roles?: string[] }) {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function HomeRedirect() {
  const role = useAuthStore((s) => s.user?.role);
  return <Navigate to={role === 'approver' ? '/approvals' : '/catalog'} replace />;
}

export default function App() {
  const init = useAuthStore((s) => s.init);
  useEffect(() => init(), [init]);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={(
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        )}
      >
        <Route index element={<HomeRedirect />} />
        <Route path="catalog" element={<RequireAuth roles={['buyer']}><CatalogPage /></RequireAuth>} />
        <Route path="cart" element={<RequireAuth roles={['buyer']}><CartPage /></RequireAuth>} />
        <Route path="orders" element={<OrderListPage />} />
        <Route path="orders/:id" element={<OrderDetailPage />} />
        <Route
          path="orders/:id/edit"
          element={(
            <RequireAuth roles={['buyer']}>
              <OrderEditPage />
            </RequireAuth>
          )}
        />
        <Route
          path="approvals"
          element={(
            <RequireAuth roles={['approver']}>
              <ApprovalListPage />
            </RequireAuth>
          )}
        />
        <Route path="stats" element={<StatsPage />} />
        <Route path="monitor" element={<RequestMonitorPage />} />
        <Route path="demo" element={<DemoPanelPage />} />
        <Route
          path="maintenance"
          element={(
            <RequireAuth roles={['approver']}>
              <MaintenancePage />
            </RequireAuth>
          )}
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
