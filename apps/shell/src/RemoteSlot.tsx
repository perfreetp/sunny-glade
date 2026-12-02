import { useEffect, useRef, useState } from 'react';
import { getRemote } from '../../../packages/shared/src/constants';
import type { PortalStore } from '../../../packages/shared/src/store';
import type { RemoteModule } from '../../../packages/shared/src/types';
import { loadSubsystem } from './mf-loader';

type Phase = 'loading' | 'ready' | 'error';

/**
 * 远程容器插槽：
 * - 按路由按需加载对应 MF 远程；
 * - 加载失败（远程服务未启动 / 入口异常 / 超时）显示可重试降级页，并通过 PortalLogger 打日志（控制台 + mock 服务端）；
 * - 成功后调用远程的 mount(container, { portal })，离开路由时 unmount。
 *
 * 注意：远程会在 host 内部自建一层挂载 div 与独立 React root，
 * 避免门户 React 与远程 React 共同管理同一个 DOM 节点。
 */
export default function RemoteSlot({ remoteKey, portal }: { remoteKey: string; portal: PortalStore }) {
  const desc = getRemote(remoteKey);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const modRef = useRef<RemoteModule | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [showDetail, setShowDetail] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    setErrorMsg('');
    setShowDetail(false);
    portal.logger.info(`按需加载远程容器「${desc.title}」`, { key: remoteKey, entry: desc.entry, attempt: attempt + 1 });
    loadSubsystem(remoteKey)
      .then(async (mod) => {
        if (cancelled || !hostRef.current) return;
        modRef.current = mod;
        const mountHost = document.createElement('div');
        mountHost.className = `remote-mount-root remote-mount-${remoteKey}`;
        hostRef.current.appendChild(mountHost);
        await mod.mount(mountHost, { portal });
        if (cancelled) {
          try { mod.unmount?.(mountHost); } catch { /* noop */ }
          mountHost.remove();
          return;
        }
        setPhase('ready');
        portal.logger.info(`远程容器「${desc.title}」挂载成功`, { key: remoteKey });
      })
      .catch((err: any) => {
        if (cancelled) return;
        const message = err?.message || String(err);
        setErrorMsg(message);
        setPhase('error');
        portal.logger.error(`远程容器加载失败：${desc.title}`, {
          key: remoteKey, entry: desc.entry, attempt: attempt + 1,
          message, stack: err?.stack ? String(err.stack).slice(0, 800) : undefined,
        });
      });

    return () => {
      cancelled = true;
      const host = hostRef.current;
      const mod = modRef.current;
      // host 内的 mountHost 由远程 unmount 清理；这里兜底移除
      if (host) {
        const mountHost = host.querySelector<HTMLElement>('.remote-mount-root');
        if (mod && mountHost) {
          try { mod.unmount?.(mountHost); } catch (e) { portal.logger.warn('远程容器卸载异常', String(e)); }
        }
        host.querySelectorAll('.remote-mount-root').forEach((n) => n.remove());
      }
      modRef.current = null;
    };
    // attempt 变化（点击重试）会重新执行加载
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteKey, attempt]);

  return (
    <div className={`remote-slot remote-slot-${remoteKey}`}>
      <div ref={hostRef} className="remote-host" />

      {phase === 'loading' && (
        <div className="remote-state remote-loading">
          <div className="remote-spinner" aria-hidden />
          <div className="remote-state-title">正在加载「{desc.title}」子系统…</div>
          <div className="remote-state-desc">Module Federation 远程容器 {desc.entry}</div>
        </div>
      )}

      {phase === 'error' && (
        <div className="remote-state remote-fallback" role="alert">
          <div className="remote-fallback-icon" aria-hidden>
            <svg viewBox="0 0 48 48" width="52" height="52">
              <circle cx="24" cy="24" r="22" fill="#fef2f2" stroke="#fecaca" strokeWidth="2" />
              <path d="M24 13v14" stroke="#dc2626" strokeWidth="3.4" strokeLinecap="round" />
              <circle cx="24" cy="34.5" r="2.2" fill="#dc2626" />
            </svg>
          </div>
          <div className="remote-state-title">「{desc.title}」远程容器加载失败</div>
          <div className="remote-state-desc">
            子系统服务（端口 {desc.port}）可能未启动或网络异常。门户其余功能与统一登录态不受影响。
          </div>
          <div className="remote-error-box">
            <code>{errorMsg}</code>
          </div>
          <div className="remote-fallback-actions">
            <button type="button" className="btn btn-primary" onClick={() => setAttempt((a) => a + 1)}>
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" /></svg>
              重新加载
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setShowDetail((v) => !v)}>
              {showDetail ? '收起诊断' : '诊断信息'}
            </button>
            <a className="btn btn-ghost" href={desc.entry} target="_blank" rel="noreferrer">直接打开远程入口</a>
          </div>
          {showDetail && (
            <div className="remote-diagnostic">
              <div>容器标识：{desc.mfName} · 暴露模块：{desc.expose}</div>
              <div>入口地址：{desc.entry}</div>
              <div>失败已写入客户端日志并上报模拟接口服务（/api/client-logs），可在 mock 服务控制台查看 [client-log][error] 记录。</div>
              <div className="remote-diagnostic-hint">本地开发请确认已执行 <code>npm run dev</code>（会同时启动 mock、shell 与三个远程）。</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
