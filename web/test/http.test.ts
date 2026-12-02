import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import {
  getStats, getMeta, listAids, updateDemoConfig, expireToken, updateAid, clearCache,
} from '../src/api/endpoints';
import { useRequestLogStore } from '../src/store/requestLogStore';
import { useAuthStore } from '../src/store/authStore';
import { destroySession } from '../src/api/session';
import { resetFetchCounts, getFetchCount } from './setup';

// 日志按 id 升序（真实发生顺序），store 本身是最新在前
const chronological = () =>
  [...useRequestLogStore.getState().logs].sort((a, b) => a.id - b.id);

beforeAll(async () => {
  await useAuthStore.getState().signIn('buyer', '123456');
});

beforeEach(() => {
  resetFetchCounts();
  clearCache('测试间清理缓存');
  useRequestLogStore.getState().clear();
});

describe('请求层：401 刷新 FIFO 排队与顺序重放', () => {
  it('三个并发请求在令牌过期时只触发一次 refresh，并按原 seq 顺序重放', async () => {
    // 拉长刷新延迟，确保三个 401 都在刷新完成前登记到 FIFO 队列，顺序可确定性验证
    await updateDemoConfig({ latencyMs: { refresh: 1500 } });
    await expireToken(); // 服务端令当前用户已签发的 access token 立即失效
    resetFetchCounts();
    useRequestLogStore.getState().clear();

    // 同一微任务内按固定顺序并发：统计、基础数据、列表
    const tasks = [
      ['stats', () => getStats()],
      ['meta', () => getMeta()],
      ['aids', () => listAids({})],
    ] as const;
    const results = await Promise.all(tasks.map(([, fn]) => fn()));
    expect(results.every(Boolean)).toBe(true);

    // 所有并发 401 共享同一次刷新
    expect(getFetchCount('POST /auth/refresh')).toBe(1);
    // 每个业务请求 = 首次 401 + 刷新后重放 1 次
    expect(getFetchCount('GET /api/stats/overview')).toBe(2);
    expect(getFetchCount('GET /api/meta')).toBe(2);
    expect(getFetchCount('GET /api/aids')).toBe(2);

    const ordered = chronological();
    const queued = ordered.filter((l) => l.phase === 'queued-refresh');
    const replayed = ordered.filter((l) => l.phase === 'replayed');
    expect(queued.length).toBeGreaterThanOrEqual(3);
    expect(replayed).toHaveLength(3);

    // 重放顺序必须与发起 seq 顺序一致（升序）
    const replaySeqs = replayed.map((l) => l.seq);
    expect(replaySeqs).toEqual([...replaySeqs].sort((a, b) => a - b));

    // 重放对应的 URL 顺序就是发起顺序：stats → meta → aids
    const seqToUrl = new Map(ordered.filter((l) => l.phase === 'start').map((l) => [l.seq, l.url]));
    const replayUrls = replaySeqs.map((seq) => seqToUrl.get(seq));
    expect(replayUrls[0]).toContain('/api/stats/overview');
    expect(replayUrls[1]).toContain('/api/meta');
    expect(replayUrls[2]).toContain('/api/aids');

    await updateDemoConfig({ latencyMs: { refresh: 400 } });
  });
});

describe('请求层：写请求单飞去重', () => {
  it('完全相同的并发提交只发出一次网络请求，两个调用拿到同一结果', async () => {
    const body = { jitterMs: 77 };
    const [a, b] = await Promise.all([updateDemoConfig(body), updateDemoConfig({ ...body })]);
    expect(getFetchCount('PUT /api/demo/config')).toBe(1);
    expect(a).toEqual(b);
    expect(useRequestLogStore.getState().logs.some((l) => l.phase === 'dedupe-hit')).toBe(true);

    // 串行的再次提交（上一个已 settle）应当正常发出第二次
    await updateDemoConfig({ jitterMs: 80 });
    expect(getFetchCount('PUT /api/demo/config')).toBe(2);
  });
});

describe('请求层：基础数据缓存与维护后失效', () => {
  it('重复 GET 命中缓存不发请求；维护导致 epoch 变化后缓存整体失效', async () => {
    await getMeta();
    await getMeta();
    await getMeta();
    expect(getFetchCount('GET /api/meta')).toBe(1);
    expect(useRequestLogStore.getState().logs.filter((l) => l.phase === 'cache-hit')).toHaveLength(2);

    // 主管维护教具预算 → 服务端推进 X-Cache-Version（维护接口仅 approver 可用）
    await useAuthStore.getState().signIn('boss', '123456');
    const aids = await listAids({ subjectId: 1 });
    const target = aids.items[0];
    await updateAid(target.id, { budgetPrice: target.budget_price + 1 });
    await useAuthStore.getState().signIn('buyer', '123456');

    await getMeta(); // 响应头 epoch 变化 → 清缓存并重新请求
    expect(getFetchCount('GET /api/meta')).toBe(2);
    await getMeta(); // 新缓存再次命中
    expect(getFetchCount('GET /api/meta')).toBe(2);
    expect(chronological().some((l) => l.detail.includes('旧缓存全部失效'))).toBe(true);
  });
});

describe('请求层：刷新令牌失效 → 强制登出', () => {
  it('本地没有 refresh token 时，401 重试直接抛出 AUTH_REQUIRED 并清空持久化会话', async () => {
    await useAuthStore.getState().signIn('buyer', '123456');
    await expireToken();
    destroySession(); // 模拟另一页签退出/会话被清
    await expect(getStats()).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    expect(localStorage.getItem('tap.session')).toBeNull();

    // 恢复登录态，避免影响后续手工演示
    await useAuthStore.getState().signIn('buyer', '123456');
  });
});

describe('跨页签联动（BroadcastChannel + storage 双通道）', () => {
  it('另一个页签实例发出 logout 时，本页 authStore 立即清空登录态', async () => {
    const unsub = useAuthStore.getState().init();
    expect(useAuthStore.getState().user).not.toBeNull();

    const otherTab = new BroadcastChannel('tap-auth-channel');
    otherTab.postMessage({ type: 'logout', reason: '另一页签退出' });
    await new Promise((r) => setTimeout(r, 30));

    expect(useAuthStore.getState().user).toBeNull();

    // storage 事件兜底：模拟无 BroadcastChannel 环境下另一页签清掉存储
    await useAuthStore.getState().signIn('buyer', '123456');
    window.dispatchEvent(new StorageEvent('storage', { key: 'tap.session', newValue: null }));
    await new Promise((r) => setTimeout(r, 30));
    expect(useAuthStore.getState().user).toBeNull();

    unsub();
    await useAuthStore.getState().signIn('buyer', '123456');
  });
});
