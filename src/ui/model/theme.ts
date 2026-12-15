import type { KeyValueStore } from '../store/saved';

export type Theme = 'light' | 'dark';

export const THEME_KEY = 'qwikqwik.theme';

/** The theme to use: the saved choice if there is one, else the system setting. */
export function resolveTheme(stored: string | null, systemPrefersDark: boolean): Theme {
  if (stored === 'light' || stored === 'dark') return stored;
  return systemPrefersDark ? 'dark' : 'light';
}

export function loadTheme(storage: KeyValueStore | undefined, systemPrefersDark: boolean): Theme {
  let stored: string | null = null;
  try {
    stored = storage?.getItem(THEME_KEY) ?? null;
  } catch {
    // Storage can be blocked by the browser: fall back to the system setting.
  }
  return resolveTheme(stored, systemPrefersDark);
}

export function saveTheme(storage: KeyValueStore | undefined, theme: Theme): void {
  try {
    storage?.setItem(THEME_KEY, theme);
  } catch {
    // The choice then only lasts until the page is closed.
  }
}
