import { createRoot } from 'react-dom/client';
import { Workbox } from 'workbox-window';
import App from './App.jsx';
import { AppProvider } from './store.jsx';
import { Toaster } from './components/ui.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <AppProvider>
    <App />
    <Toaster />
  </AppProvider>,
);

/* 注册 Workbox Service Worker（仅生产构建；vite-plugin-pwa injectManifest 产出 /sw.js） */
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const wb = new Workbox('/sw.js');
  let refreshing = false;
  wb.addEventListener('controlling', () => {
    if (!refreshing) {
      refreshing = true;
      window.location.reload();
    }
  });
  wb.addEventListener('waiting', () => {
    // 有新版本等待激活：通知新 SW 跳过等待，随后 controlling 会触发刷新
    wb.messageSkipWaiting();
  });
  wb.register().catch((e) => console.warn('SW 注册失败（不影响离线数据功能）：', e));
}
