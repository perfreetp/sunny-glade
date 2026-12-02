// 搭建器是纯客户端交互工具（依赖 localStorage / 指针拖拽），关闭 SSR 避免 hydration 不一致
export const ssr = false;
export const prerender = false;
