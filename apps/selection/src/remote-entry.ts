// MF 远程容器入口：向门户暴露 mount/unmount 容器协议
import { createRoot, type Root } from 'react-dom/client';
import React from 'react';
import { PortalContext, type PortalStore } from '../../../packages/shared/src/store';
import type { PortalMountProps, RemoteModule } from '../../../packages/shared/src/types';
import RemoteApp from './RemoteApp';

const roots = new WeakMap<HTMLElement, { root: Root; mountEl: HTMLElement }>();

export const mount: RemoteModule['mount'] = (container: HTMLElement, props: PortalMountProps) => {
  const mountEl = document.createElement('div');
  mountEl.className = 'rsel-mount';
  container.appendChild(mountEl);
  const root = createRoot(mountEl);
  roots.set(container, { root, mountEl });
  const portal = props.portal as PortalStore;
  root.render(
    React.createElement(PortalContext.Provider, { value: portal }, React.createElement(RemoteApp)),
  );
};

export const unmount: RemoteModule['unmount'] = (container: HTMLElement) => {
  const rec = roots.get(container);
  if (rec) {
    rec.root.unmount();
    rec.mountEl.remove();
    roots.delete(container);
  }
};

const remoteModule: RemoteModule = { mount, unmount };
export default remoteModule;
