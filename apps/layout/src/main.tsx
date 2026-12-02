// 独立运行模式（直接访问 http://127.0.0.1:5175）
import React from 'react';
import { createRoot } from 'react-dom/client';
import { PortalStore, PortalContext } from '../../../packages/shared/src/index';
import RemoteApp from './RemoteApp';

const portal = new PortalStore({ scope: 'layout-standalone' });
portal.login('jwc', '123456').catch((e) => portal.logger.error('独立模式自动登录失败', String(e)));

createRoot(document.getElementById('root')!).render(
  React.createElement(PortalContext.Provider, { value: portal }, React.createElement(RemoteApp, { standalone: true })),
);
