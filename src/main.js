import { mount } from 'svelte';
import paper from 'paper';
import './app.css';
import App from './App.svelte';
import { docStore } from './lib/docStore.js';

// 暴露到 window 便于调试与自动化测试
if (typeof window !== 'undefined') {
  window.paper = paper;
  window.__docStore = docStore;
}

const app = mount(App, { target: document.getElementById('app') });
export default app;
