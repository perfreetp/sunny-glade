import { usePortal, usePortalStore } from '../../../packages/shared/src/store';
import { useScopedTheme, ThemePicker } from '../../../packages/shared/src/theme';
import { REMOTE_REGISTRY } from '../../../packages/shared/src/constants';
import SelectionPage from './SelectionPage';
import './styles.css';

const SCOPE = 'selection';
const DEFAULT_ACCENT = REMOTE_REGISTRY.find((r) => r.key === SCOPE)!.defaultAccent;

export default function RemoteApp({ standalone = false }: { standalone?: boolean }) {
  const portal = usePortal();
  const state = usePortalStore();
  const theme = useScopedTheme(SCOPE, DEFAULT_ACCENT);
  const school = state.schools.find((s) => s.id === state.schoolId);

  return (
    <div className="rsel-root" style={theme.style} data-scope={SCOPE}>
      <div className="rsel-topbar">
        <div className="rsel-topbar-left">
          <span className="rsel-logo-mark" aria-hidden>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.2-3.2" /><path d="M8.5 11h5M11 8.5v5" /></svg>
          </span>
          <div className="rsel-title-block">
            <h1>选型比价 <span className="rsel-subtitle">同一规格 · 多家供应商比价 · 加入批次占预算</span></h1>
          </div>
        </div>
        <div className="rsel-topbar-right">
          {standalone && <span className="rsel-standalone-tag">独立运行模式</span>}
          <label className="rsel-school-switch">
            <span>当前学校</span>
            <select
              value={state.schoolId}
              onChange={(e) => { void portal.selectSchool(e.target.value); }}
              title="切换学校，门户与其他子系统共享上下文联动刷新"
            >
              {state.schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <ThemePicker scope={SCOPE} value={theme.color} onChange={theme.setColor} />
        </div>
      </div>

      <div className="rsel-contextline">
        <span className="rsel-ctx-school">🏫 {school?.name || '—'}</span>
        <span className="rsel-ctx-batch" title={state.batch?.name}>📦 {state.batch?.name || '当前批次加载中…'}</span>
        <span className="rsel-ctx-user">操作人：{state.user?.name}（{state.user?.roleLabel}）</span>
      </div>

      <SelectionPage />

      <footer className="rsel-footer">
        选型比价远程容器 · MF name=<code>selection</code> · 独立构建于 :5311 · 主题变量仅作用于本容器
      </footer>
    </div>
  );
}
