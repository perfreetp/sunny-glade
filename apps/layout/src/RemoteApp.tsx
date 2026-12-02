import { usePortal, usePortalStore } from '../../../packages/shared/src/store';
import { useScopedTheme, ThemePicker } from '../../../packages/shared/src/theme';
import { REMOTE_REGISTRY } from '../../../packages/shared/src/constants';
import LayoutPage from './LayoutPage';
import './styles.css';

const SCOPE = 'layout';
const DEFAULT_ACCENT = REMOTE_REGISTRY.find((r) => r.key === SCOPE)!.defaultAccent;

export default function RemoteApp({ standalone = false }: { standalone?: boolean }) {
  const portal = usePortal();
  const state = usePortalStore();
  const theme = useScopedTheme(SCOPE, DEFAULT_ACCENT);
  const school = state.schools.find((s) => s.id === state.schoolId);

  return (
    <div className="rlay-root" style={theme.style} data-scope={SCOPE}>
      <div className="rlay-topbar">
        <div className="rlay-topbar-left">
          <span className="rlay-logo-mark" aria-hidden>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M9 21V9" /><path d="M13 13h5v5h-5z" /></svg>
          </span>
          <div className="rlay-title-block">
            <h1>教室布局 <span className="rlay-subtitle">拖拽已选教具入平面 · 自动核算容纳数与通道宽度 · 不合规标红</span></h1>
          </div>
        </div>
        <div className="rlay-topbar-right">
          {standalone && <span className="rlay-standalone-tag">独立运行模式</span>}
          <label className="rlay-school-switch">
            <span>当前学校</span>
            <select value={state.schoolId} onChange={(e) => { void portal.selectSchool(e.target.value); }}>
              {state.schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <ThemePicker scope={SCOPE} value={theme.color} onChange={theme.setColor} />
        </div>
      </div>
      <div className="rlay-contextline">
        <span className="rlay-ctx-school">🏫 {school?.name || '—'}</span>
        <span className="rlay-ctx-batch">📦 {state.batch?.name || '当前批次加载中…'}</span>
        <span className="rlay-ctx-user">操作人：{state.user?.name}（{state.user?.roleLabel}）</span>
      </div>
      <LayoutPage />
      <footer className="rlay-footer">教室布局远程容器 · MF name=<code>layout</code> · 独立构建于 :5312 · 几何单位 mm，网格 100mm</footer>
    </div>
  );
}
