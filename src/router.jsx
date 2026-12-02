/** 极简哈希路由（hash 变化不触发网络请求，天然适配离线/PWA） */
import { useEffect, useState, useCallback } from 'react';

export function navigate(to) {
  if (location.hash === `#${to}`) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    location.hash = to;
  }
  window.scrollTo({ top: 0 });
}

export function useHashRoute() {
  const [hash, setHash] = useState(location.hash || '#/');
  useEffect(() => {
    const fn = () => setHash(location.hash || '#/');
    window.addEventListener('hashchange', fn);
    return () => window.removeEventListener('hashchange', fn);
  }, []);
  const path = hash.replace(/^#/, '') || '/';
  return { path, hash };
}

/** 解析路由：/、/project/:id、/quadrat/:id、/record/:id、/conflict/:id、/sync、/templates */
export function parseRoute(path) {
  const clean = path.split('?')[0].replace(/\/+$/, '') || '/';
  const seg = clean.split('/').filter(Boolean);
  if (seg.length === 0) return { name: 'projects' };
  const [head, id] = seg;
  switch (head) {
    case 'project': return { name: 'project', id };
    case 'quadrat': return { name: 'quadrat', id };
    case 'record': return { name: 'record', id };
    case 'conflict': return { name: 'conflict', id };
    case 'sync': return { name: 'sync' };
    case 'templates': return { name: 'templates' };
    default: return { name: 'notfound' };
  }
}
