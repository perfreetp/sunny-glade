import { usePortal, usePortalStore } from '../../../packages/shared/src/store';
import { useScopedTheme, ThemePicker } from '../../../packages/shared/src/theme';
import { REMOTE_REGISTRY } from '../../../packages/shared/src/constants';
import PurchasePage from './PurchasePage';
import './styles.css';

const SCOPE = 'purchase';
const DEFAULT_ACCENT = REMOTE_REGISTRY.find((r) => r.key === SCOPE)!.defaultAccent;

export default function RemoteApp({ standalone = false }: { standalone?: boolean }) {
  const portal = usePortal();
  const state = usePortalStore();
  const theme = useScopedTheme(SCOPE, DEFAULT_ACCENT);
  const school = state.schools.find((s) => s.id === state.schoolId);

  return (
    <div className="rp-root" style={theme.style} data-scope={SCOPE}>
      <div className="rp-topbar">
        <div className="rp-topbar-left">
          <span className="rp-logo-mark" aria-hidden>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2h9l5 5v15H6z" /><path d="M14 2v6h6" /><path d="M9 13h6M9 17h6" /></svg>
          </span>
          <div className="rp-title-block">
            <h1>采购单 <span className="rp-subtitle">批次明细汇总 · 总务提交 · 装备中心审核 · 退回必填原因 · 全程留痕</span></h1>
          </div>
        </div>
        <div className="rp-topbar-right">
          {standalone && <span className="rp-standalone-tag">独立运行模式（装备中心）</span>}
          <label className="rp-school-switch">
            <span>当前学校</span>
            <select value={state.schoolId} onChange={(e) => { void portal.selectSchool(e.target.value); }}>
              {state.schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <ThemePicker scope={SCOPE} value={theme.color} onChange={theme.setColor} />
        </div>
      </div>
      <div className="rp-contextline">
        <span className="rp-ctx-school">🏫 {school?.name || '—'}</span>
        <span className="rp-ctx-batch">📦 {state.batch?.name || '当前批次加载中…'}</span>
        <span className="rp-ctx-user">操作人：{state.user?.name}（{state.user?.roleLabel}）</span>
      </div>
      <PurchasePage />
      <footer className="rp-footer">采购单远程容器 · MF name=<code>purchase</code> · 独立构建于 :5313 · 审核操作经 mock 服务记录操作人与时间</footer>
    </div>
  );
}
