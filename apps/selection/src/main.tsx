// 独立运行模式（直接访问 http://127.0.0.1:5174 时使用；被门户加载时走 remote-entry.ts）
import React from 'react';
import { createRoot } from 'react-dom/client';
import { PortalStore, PortalContext } from '../../../packages/shared/src/index';
import RemoteApp from './RemoteApp';

const portal = new PortalStore({ scope: 'selection-standalone' });
// 独立开发时自动以教务处账号登录（可在页面内切换学校）
portal.login('jwc', '123456').catch((e) => portal.logger.error('独立模式自动登录失败', String(e)));

createRoot(document.getElementById('root')!).render(
  React.createElement(PortalContext.Provider, { value: portal }, React.createElement(RemoteApp, { standalone: true })),
);
