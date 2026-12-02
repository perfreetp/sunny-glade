// Module Federation 宿主加载器：通过 @module-federation/runtime 按需加载三个远程容器。
// 远程容器由各子系统自己的 Vite + @module-federation/vite 构建为 remoteEntry.js，
// 暴露 ./RemoteEntry（mount/unmount 容器协议）。
import { init, loadRemote } from '@module-federation/runtime';
import { getRemote } from '../../../packages/shared/src/constants';
import type { RemoteModule } from '../../../packages/shared/src/types';

const LOAD_TIMEOUT_MS = 20000;
let runtimeStarted = false;

function ensureRuntime() {
  if (runtimeStarted) return;
  init({
    name: 'edu_portal_shell',
    remotes: ['selection', 'layout', 'purchase'].map((key) => {
      const r = getRemote(key);
      return { name: r.mfName, type: 'module' as const, entry: r.entry };
    }),
  });
  runtimeStarted = true;
}

function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer)) as Promise<T>;
}

/**
 * 加载并校验远程容器模块。失败时抛出带可读信息的错误，
 * 由 RemoteSlot 捕获、打日志并展示可重试降级页。
 */
export async function loadSubsystem(key: string): Promise<RemoteModule> {
  ensureRuntime();
  const desc = getRemote(key);
  const specifier = `${desc.mfName}/RemoteEntry`;
  const mod = await withTimeout(
    loadRemote<any>(specifier),
    LOAD_TIMEOUT_MS,
    `远程容器「${desc.title}」加载超时（${LOAD_TIMEOUT_MS / 1000} 秒），请检查 ${desc.port} 端口的子系统服务是否启动`,
  );
  const exposed: RemoteModule | undefined = mod?.default ?? mod;
  if (!exposed || typeof exposed.mount !== 'function') {
    throw new Error(`远程容器「${desc.title}」的入口 ${desc.expose} 未导出 mount 容器协议`);
  }
  return exposed;
}
