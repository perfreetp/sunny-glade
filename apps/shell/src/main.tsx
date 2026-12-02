import React from 'react';
import { createRoot } from 'react-dom/client';
import { PortalStore, PortalContext } from '../../../packages/shared/src/index';
import Shell from './Shell';
import './styles.css';

// 全门户唯一的 PortalStore：统一登录态 / 当前学校 / 当前批次 / 预算余额
const portal = new PortalStore({ scope: 'shell' });

createRoot(document.getElementById('shell-root')!).render(
  <React.StrictMode>
    <PortalContext.Provider value={portal}>
      <Shell portal={portal} />
    </PortalContext.Provider>
  </React.StrictMode>,
);

// 打开门户先拉统一登录态与当前采购批次
void portal.boot();
