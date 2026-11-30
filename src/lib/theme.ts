// Persisted light/dark mode. Light mode is the first-visit default.
import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';
const KEY = 'fintelis-theme';
const listeners = new Set<() => void>();

const read = (): Theme => {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch { return 'light'; }
};

let current: Theme = read();

const apply = (theme: Theme) => {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.classList.toggle('light', theme === 'light');
  document.documentElement.style.colorScheme = theme;
};

apply(current);

export function setTheme(theme: Theme) {
  current = theme;
  try { localStorage.setItem(KEY, theme); } catch { /* Session-only fallback. */ }
  apply(theme);
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => current, () => 'light' as Theme);
  return { theme, setTheme, toggle: () => setTheme(current === 'light' ? 'dark' : 'light') };
}
