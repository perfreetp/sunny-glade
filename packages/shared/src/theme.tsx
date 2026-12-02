// 子系统级主题隔离：主题色以 CSS 自定义属性形式注入「该远程根节点」的 inline style，
// 变量名统一为 --edu-accent 等但作用域仅限当前远程的 DOM 子树；
// 三个远程各自拥有独立的主题色状态与 localStorage 键，改一个不会污染另外两个或门户外壳。
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

export interface ThemeColor {
  key: string;
  label: string;
  primary: string;
}

export const THEME_PRESETS: ThemeColor[] = [
  { key: 'blue', label: '教辅蓝', primary: '#2563eb' },
  { key: 'teal', label: '青松绿', primary: '#0d9488' },
  { key: 'indigo', label: '靛青', primary: '#4f46e5' },
  { key: 'violet', label: '紫罗兰', primary: '#7c3aed' },
  { key: 'emerald', label: '翠绿', primary: '#059669' },
  { key: 'orange', label: '橙棕', primary: '#ea580c' },
  { key: 'rose', label: '玫红', primary: '#e11d48' },
  { key: 'slate', label: '岩灰蓝', primary: '#334155' },
];

function hexToRgb(hex: string): [number, number, number] {
  const m = hex.replace('#', '');
  const v = m.length === 3 ? m.split('').map((c) => c + c).join('') : m;
  const n = parseInt(v, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(hex: string, target: [number, number, number], ratio: number): string {
  const [r, g, b] = hexToRgb(hex);
  const m = (a: number, t: number) => Math.round(a + (t - a) * ratio);
  return `rgb(${m(r, target[0])}, ${m(g, target[1])}, ${m(b, target[2])})`;
}

export function themeVars(primary: string): CSSProperties {
  return {
    ['--edu-accent' as any]: primary,
    ['--edu-accent-strong' as any]: mix(primary, [15, 23, 42], 0.22),
    ['--edu-accent-soft' as any]: mix(primary, [255, 255, 255], 0.88),
    ['--edu-accent-softer' as any]: mix(primary, [255, 255, 255], 0.94),
    ['--edu-accent-contrast' as any]: '#ffffff',
    ['--edu-accent-ring' as any]: mix(primary, [255, 255, 255], 0.45),
  } as CSSProperties;
}

function storageKey(scope: string) {
  return `edu-theme-${scope}`;
}

export function useScopedTheme(scope: string, defaultPrimary: string) {
  const [color, setColor] = useState<ThemeColor>(() => {
    try {
      const saved = localStorage.getItem(storageKey(scope));
      if (saved) {
        const parsed = JSON.parse(saved) as ThemeColor;
        if (parsed?.primary) return parsed;
      }
    } catch { /* ignore */ }
    return THEME_PRESETS.find((c) => c.primary === defaultPrimary) || { key: 'default', label: '默认', primary: defaultPrimary };
  });

  useEffect(() => {
    try { localStorage.setItem(storageKey(scope), JSON.stringify(color)); } catch { /* ignore */ }
  }, [scope, color]);

  const style = themeVars(color.primary);
  return { color, setColor, style };
}

export function ThemePicker({ scope, value, onChange }: {
  scope: string;
  value: ThemeColor;
  onChange: (c: ThemeColor) => void;
}) {
  return (
    <div className="theme-picker" title={`${scope} 子系统主题色（仅作用于本子系统）`}>
      <span className="theme-picker-label">主题</span>
      <div className="theme-swatches">
        {THEME_PRESETS.map((c) => (
          <button
            key={c.key}
            type="button"
            className={`theme-swatch${value.key === c.key || value.primary === c.primary ? ' active' : ''}`}
            style={{ background: c.primary }}
            title={c.label}
            aria-label={`切换主题色：${c.label}`}
            onClick={() => onChange(c)}
          />
        ))}
      </div>
    </div>
  );
}

/** 可选：把主题变量包裹到任意内容外（当前各 RemoteApp 直接在根节点使用 useScopedTheme） */
export function ScopedTheme({ scope, defaultPrimary, children }: {
  scope: string;
  defaultPrimary: string;
  children: (theme: ReturnType<typeof useScopedTheme>) => ReactNode;
}) {
  const theme = useScopedTheme(scope, defaultPrimary);
  return <div style={theme.style}>{children(theme)}</div>;
}
